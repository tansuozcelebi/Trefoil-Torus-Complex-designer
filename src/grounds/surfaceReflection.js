import * as THREE from 'three';

// Reflections on curved grounds (funnel, mathematical surface).
//
// A planar mirror can't follow a curved floor, so the ground's own material
// traces the reflected view ray instead. The objects are captured (colour and
// depth) from six directions into one atlas; each ground pixel marches its
// reflected ray through the view that faces the ray best, then the runner-up
// if the first shows nothing there. Rays that miss the objects' bounding sphere
// skip the march, so only the part of the ground that can show a reflection
// costs anything.
const TILE = 512;          // resolution of one view
const COLS = 3, ROWS = 2;
const STEPS = 48;          // march steps across the bounding sphere
const EVERY = 2;           // refresh the capture every n-th frame
const PAD = 1.02;          // margin around the bounding sphere in a view

// Where the views look from, relative to the objects. Reflected rays climb from
// the ground, so: one from straight below, five around, slightly below level.
export const VIEW_DIRS = [new THREE.Vector3(0, -1, 0)];
for (let i = 0; i < 5; i++){
  const a = (i / 5) * Math.PI * 2, el = -20 * Math.PI / 180;
  VIEW_DIRS.push(new THREE.Vector3(Math.cos(el) * Math.sin(a), Math.sin(el), Math.cos(el) * Math.cos(a)));
}
const VIEWS = VIEW_DIRS.length;

const PARS = /* glsl */`
uniform sampler2D srColor;
uniform sampler2D srDepth;
uniform mat4 srViews[ ${VIEWS} ];   // world -> view's 0..1 box
uniform vec3 srDirs[ ${VIEWS} ];
uniform vec4 srSphere;   // xyz centre, w radius (0 = nothing to reflect)
uniform vec3 srSky;
uniform float srOpacity;
varying vec3 vSrPos;
vec2 srUv( int view, vec2 p ) {
  return ( clamp( p, 0.001, 0.999 ) + vec2( float( view % ${COLS} ), float( view / ${COLS} ) ) ) / vec2( ${COLS}.0, ${ROWS}.0 );
}
// > 0 when the point lies behind the surface captured in this view.
float srBehind( int view, vec3 p ) {
  vec3 q = ( srViews[ view ] * vec4( p, 1.0 ) ).xyz;
  float z = texture2D( srDepth, srUv( view, q.xy ) ).r;
  return z >= 1.0 ? - 1e3 : ( q.z - z ) * 2.0 * ${PAD} * srSphere.w;
}
vec4 srMarch( int view, vec3 ro, vec3 rd, float t0, float t1 ) {
  float dt = ( t1 - t0 ) / float( ${STEPS} );
  float thick = max( dt * 2.0, 0.5 );
  float t = t0;
  for ( int i = 0; i < ${STEPS}; i ++ ) {
    t += dt;
    float d = srBehind( view, ro + rd * t );
    if ( d > 0.0 && d < thick ) {
      float lo = t - dt, hi = t;
      for ( int k = 0; k < 5; k ++ ) {
        float m = 0.5 * ( lo + hi );
        if ( srBehind( view, ro + rd * m ) > 0.0 ) hi = m; else lo = m;
      }
      // Slipped in behind a silhouette edge rather than through the surface.
      if ( srBehind( view, ro + rd * hi ) > 0.05 + dt * 0.25 ) continue;
      vec2 uv = srUv( view, ( srViews[ view ] * vec4( ro + rd * hi, 1.0 ) ).xy );
      return vec4( texture2D( srColor, uv ).rgb, 1.0 );
    }
  }
  return vec4( 0.0 );
}
vec4 srTrace( vec3 ro, vec3 rd ) {
  vec3 oc = ro - srSphere.xyz;
  float b = dot( oc, rd );
  float h = b * b - dot( oc, oc ) + srSphere.w * srSphere.w;
  if ( srSphere.w <= 0.0 || h <= 0.0 ) return vec4( 0.0 );
  h = sqrt( h );
  if ( h - b <= 0.0 ) return vec4( 0.0 );
  int first = 0, second = 0;
  float d1 = - 2.0, d2 = - 2.0;
  for ( int i = 0; i < ${VIEWS}; i ++ ) {
    float d = - dot( rd, srDirs[ i ] );
    if ( d > d1 ) { d2 = d1; second = first; d1 = d; first = i; }
    else if ( d > d2 ) { d2 = d; second = i; }
  }
  float t0 = max( - b - h, 0.0 ), t1 = h - b;
  vec4 hit = srMarch( first, ro, rd, t0, t1 );
  return hit.a > 0.0 ? hit : srMarch( second, ro, rd, t0, t1 );
}
`;

const APPLY = /* glsl */`
if ( srOpacity > 0.0 ) {
  vec3 srN = inverseTransformDirection( normal, viewMatrix );
  vec3 srR = reflect( normalize( vSrPos - cameraPosition ), srN );
  vec4 srHit = srTrace( vSrPos + srN * 0.02, srR );
  // Empty space reflects too (weakly), which reads as a polished surface.
  outgoingLight = mix( outgoingLight, mix( srSky, srHit.rgb, srHit.a ), srOpacity * mix( 0.35, 1.0, srHit.a ) );
}
#include <opaque_fragment>
`;

export function createSurfaceReflection(renderer, scene){
  const w = TILE * COLS, h = TILE * ROWS;
  const target = new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType)
  });
  target.scissorTest = true;
  const uniforms = {
    srColor: { value: target.texture },
    srDepth: { value: target.depthTexture },
    srViews: { value: VIEW_DIRS.map(() => new THREE.Matrix4()) },
    srDirs: { value: VIEW_DIRS },
    srSphere: { value: new THREE.Vector4() },
    srSky: { value: new THREE.Color(0) },
    srOpacity: { value: 0 }
  };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const toUnit = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  const box = new THREE.Box3(), sphere = new THREE.Sphere();
  let tick = 0;

  // Make a ground material reflective. Call before it is first rendered.
  function attach(material){
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSrPos;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvSrPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PARS)
        .replace('#include <opaque_fragment>', APPLY);
    };
    material.customProgramCacheKey = () => 'surface-reflection';
  }

  function setOpacity(v){ uniforms.srOpacity.value = v; tick = 0; }

  // Capture the objects (and nothing else: no ground, gizmo or helpers).
  function update(meshes){
    if (uniforms.srOpacity.value <= 0 || tick++ % EVERY !== 0) return;
    box.makeEmpty();
    for (const m of meshes) if (m.visible) box.expandByObject(m);
    if (box.isEmpty()){ uniforms.srSphere.value.w = 0; return; }
    box.getBoundingSphere(sphere);
    const { center, radius } = sphere, half = radius * PAD;
    uniforms.srSphere.value.set(center.x, center.y, center.z, radius);
    if (scene.background && scene.background.isColor) uniforms.srSky.value.copy(scene.background);
    cam.left = cam.bottom = -half; cam.right = cam.top = half;
    cam.near = 0; cam.far = 2 * half;
    cam.updateProjectionMatrix();

    const keep = new Set(meshes);
    const hidden = scene.children.filter(c => c.visible && !c.isLight && !keep.has(c));
    const shadowAuto = renderer.shadowMap.autoUpdate, previous = renderer.getRenderTarget();
    try {
      hidden.forEach(c => { c.visible = false; });
      renderer.shadowMap.autoUpdate = false;
      VIEW_DIRS.forEach((dir, i) => {
        cam.up.set(0, i === 0 ? 0 : 1, i === 0 ? 1 : 0);
        cam.position.copy(center).addScaledVector(dir, half);
        cam.lookAt(center);
        cam.updateMatrixWorld();
        uniforms.srViews.value[i].copy(toUnit).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
        const x = (i % COLS) * TILE, y = Math.floor(i / COLS) * TILE;
        target.viewport.set(x, y, TILE, TILE);
        target.scissor.set(x, y, TILE, TILE);
        renderer.setRenderTarget(target);
        renderer.render(scene, cam);
      });
    } finally {
      renderer.setRenderTarget(previous);
      renderer.shadowMap.autoUpdate = shadowAuto;
      hidden.forEach(c => { c.visible = true; });
    }
  }

  return { attach, setOpacity, update };
}
