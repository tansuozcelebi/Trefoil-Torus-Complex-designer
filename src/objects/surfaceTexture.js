import * as THREE from 'three';

// Image textures (JPG/PNG) on objects, and the material settings saved with
// every object: reflection, refraction and UV mapping.
//
// The projection is done in the shader, so it works on every shape - also those
// without UV coordinates (implicit surfaces) - and has no seams to weld.
export const UV_MODES = ['UV', 'Box', 'Sphere', 'Cylinder', 'Planar'];

export const SURFACE_DEFAULTS = {
  reflection: 1.0,       // strength of the studio reflections
  transmission: 0.0,     // 0 = solid, 1 = clear glass
  thickness: 1.0,        // refraction depth
  uvMode: 'Box', uvRepeatU: 1, uvRepeatV: 1, uvOffsetU: 0, uvOffsetV: 0, uvRotation: 0,
  mapTint: false         // multiply the image with the material colour
};

export function surfaceParamsFrom(src){
  const out = {};
  for (const k of Object.keys(SURFACE_DEFAULTS)) out[k] = src && src[k] !== undefined ? src[k] : SURFACE_DEFAULTS[k];
  return out;
}

// Image space transform: rotate and scale about the image centre, then shift.
export function uvMatrix(P, target = new THREE.Matrix3()){
  const a = (P.uvRotation || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const u = P.uvRepeatU, v = P.uvRepeatV;
  return target.set(
    u * c, u * s, 0.5 - 0.5 * u * (c + s) + P.uvOffsetU,
    -v * s, v * c, 0.5 - 0.5 * v * (c - s) + P.uvOffsetV,
    0, 0, 1
  );
}

const MAX_SIDE = 2048;
export const isSupportedImage = (file) => !!file && /^image\/(jpeg|png)$/.test(file.type);

// Decode a local JPG/PNG into a texture. The file never leaves the browser.
export async function loadImageTexture(file, anisotropy = 1){
  if (!isSupportedImage(file)) throw new Error('unsupported');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = anisotropy;
    return tex;
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Uniforms for one object's mapping (kept so sliders update without recompiling).
export function mappingUniforms(){
  return { tcMode: { value: 1 }, tcUv: { value: new THREE.Matrix3() }, tcCenter: { value: new THREE.Vector3() }, tcSize: { value: new THREE.Vector3(1, 1, 1) } };
}
export function updateMapping(u, P, geometry){
  const hasUv = !!geometry?.attributes?.uv;
  const mode = P.uvMode === 'UV' && !hasUv ? 'Box' : P.uvMode;
  u.tcMode.value = Math.max(0, UV_MODES.indexOf(mode));
  uvMatrix(P, u.tcUv.value);
  if (geometry){
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    geometry.boundingBox.getCenter(u.tcCenter.value);
    geometry.boundingBox.getSize(u.tcSize.value).max(new THREE.Vector3(1e-3, 1e-3, 1e-3));
  }
}

// Patch a standard/physical material's shader so its map uses the projection.
export function applyMapping(shader, uniforms){
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vTcPos;\nvarying vec3 vTcNormal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTcPos = position;\nvTcNormal = normal;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform int tcMode; uniform mat3 tcUv; uniform vec3 tcCenter, tcSize;
      varying vec3 vTcPos; varying vec3 vTcNormal;`)
    .replace('#include <map_fragment>', /* glsl */`
      #ifdef USE_MAP
      {
        vec3 q = vTcPos - tcCenter;
        float span = max( tcSize.x, max( tcSize.y, tcSize.z ) );
        vec4 tcColor;
        if ( tcMode == 1 ) {
          // Three projections blended by the direction the surface faces.
          vec3 w = pow( abs( normalize( vTcNormal ) ), vec3( 6.0 ) );
          w /= w.x + w.y + w.z;
          vec3 s = q / span + 0.5, f = sign( vTcNormal );
          vec2 a = ( tcUv * vec3( f.x < 0.0 ? s.z : 1.0 - s.z, s.y, 1.0 ) ).xy;
          vec2 b = ( tcUv * vec3( s.x, f.y < 0.0 ? s.z : 1.0 - s.z, 1.0 ) ).xy;
          vec2 c = ( tcUv * vec3( f.z < 0.0 ? 1.0 - s.x : s.x, s.y, 1.0 ) ).xy;
          tcColor = texture2D( map, a ) * w.x + texture2D( map, b ) * w.y + texture2D( map, c ) * w.z;
        } else {
          vec2 st = vMapUv;
          if ( tcMode == 2 ) st = vec2( atan( q.x, q.z ) / PI2 + 0.5, asin( clamp( normalize( q + 1e-6 ).y, -1.0, 1.0 ) ) / PI + 0.5 );
          else if ( tcMode == 3 ) st = vec2( atan( q.x, q.z ) / PI2 + 0.5, q.y / tcSize.y + 0.5 );
          else if ( tcMode == 4 ) st = q.xy / span + 0.5;
          // The angle jumps from 1 to 0 at the back: take derivatives from the
          // copy whose jump lies on the other side, or a seam line would show.
          vec2 alt = vec2( fract( st.x + 0.5 ) - 0.5, st.y );
          vec2 dx = dFdx( st ), dy = dFdy( st ), ax = dFdx( alt ), ay = dFdy( alt );
          if ( abs( ax.x ) + abs( ay.x ) < abs( dx.x ) + abs( dy.x ) ) { dx = ax; dy = ay; }
          mat2 m = mat2( tcUv );
          tcColor = textureGrad( map, ( tcUv * vec3( st, 1.0 ) ).xy, m * dx, m * dy );
        }
        diffuseColor *= tcColor;
      }
      #endif`);
}
