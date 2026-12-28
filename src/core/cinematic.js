import * as THREE from 'three';

// Renders the scene into a floating-point (HDR) buffer, applies per-pixel motion
// blur and writes it to the screen (tone mapping follows renderer.toneMapping).
//
// Velocity comes from two sources: objects that moved are drawn into a small
// velocity buffer from their previous and current transforms; everything else is
// reprojected with the previous camera from the depth buffer.
const TAPS = 11;
const MAX_BLUR = 0.045;      // longest streak, as a fraction of the screen
const SHUTTER = 1 / 60;      // exposure time in seconds, whatever the frame rate

// Share of a frame's movement the shutter stays open for.
export function shutterFraction(dt){
  return dt > 0 ? Math.min(1, SHUTTER / dt) * 0.8 : 0;
}

export function createCinematic(renderer, scene){
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const hdr = new THREE.WebGLRenderTarget(size.x, size.y, {
    type: THREE.HalfFloatType, samples: 4,
    depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType)
  });
  const half = () => [Math.max(1, size.x >> 1), Math.max(1, size.y >> 1)];
  const velocity = new THREE.WebGLRenderTarget(...half(), { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

  const velMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { prev: { value: new THREE.Matrix4() }, curr: { value: new THREE.Matrix4() } },
    vertexShader: `uniform mat4 prev, curr; varying vec4 a, b;
      void main(){ a = prev * vec4(position, 1.0); b = curr * vec4(position, 1.0); gl_Position = b; }`,
    fragmentShader: `varying vec4 a, b;
      void main(){ gl_FragColor = vec4((b.xy / b.w - a.xy / a.w) * 0.5, b.w, 1.0); }` // uv velocity, view depth, hit
  });

  const final = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: {
      tColor: { value: hdr.texture }, tDepth: { value: hdr.depthTexture }, tVelocity: { value: velocity.texture },
      reproject: { value: new THREE.Matrix4() }, range: { value: new THREE.Vector2() },
      px: { value: new THREE.Vector2() }, shutter: { value: 0 }, moving: { value: false }
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tColor, tDepth, tVelocity;
      uniform mat4 reproject; uniform vec2 range, px; uniform float shutter; uniform bool moving;
      varying vec2 vUv;
      #include <common>
      float viewDepth( vec2 uv ) {
        float z = texture2D( tDepth, uv ).r;
        return range.x * range.y / ( range.y - z * ( range.y - range.x ) );
      }
      vec2 velocityAt( vec2 uv ) {
        vec4 p = reproject * vec4( vec3( uv, texture2D( tDepth, uv ).r ) * 2.0 - 1.0, 1.0 );
        vec2 v = uv - ( p.xy / p.w * 0.5 + 0.5 );
        if ( moving ) {
          // Look around a little too, so streaks reach past the object's outline.
          float best = 0.0;
          for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) {
            vec2 q = uv + vec2( x, y ) * px * 9.0;
            vec4 o = texture2D( tVelocity, q );
            float len = dot( o.xy, o.xy );
            if ( o.a > 0.5 && o.b < viewDepth( q ) * 1.03 + 0.05 && ( len > best || ( x == 0 && y == 0 ) ) ) { best = len; v = o.xy; }
          }
        }
        return v;
      }
      void main() {
        vec4 c = texture2D( tColor, vUv );
        if ( shutter > 0.0 ) {
          vec2 v = velocityAt( vUv ) * shutter;
          float len = length( v );
          v *= min( 1.0, ${MAX_BLUR} / max( len, 1e-6 ) );
          if ( len > px.y * 0.5 ) {
            float jitter = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
            vec4 sum = vec4( 0.0 );
            for ( int i = 0; i < ${TAPS}; i ++ )
              sum += texture2D( tColor, clamp( vUv + v * ( ( float( i ) + jitter ) / float( ${TAPS - 1} ) - 0.5 ), 0.0, 1.0 ) );
            c = sum / float( ${TAPS} );
          }
        }
        gl_FragColor = c;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const quadScene = new THREE.Scene(), quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), final);
  quad.frustumCulled = false;
  quadScene.add(quad);

  const prevVP = new THREE.Matrix4(), vp = new THREE.Matrix4(), clear = new THREE.Color();
  const prevWorld = new WeakMap();
  let hasPrev = false, lastTime = 0;

  function resize(){
    renderer.getDrawingBufferSize(size);
    hdr.setSize(size.x, size.y);
    velocity.setSize(...half());
  }

  // Draw the objects that moved since the last frame into the velocity buffer.
  function drawVelocity(moved, camera){
    const hidden = scene.children.filter(c => c.visible && !moved.includes(c));
    const bg = scene.background, auto = renderer.autoClear, shadow = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha();
    renderer.getClearColor(clear);
    try {
      hidden.forEach(c => { c.visible = false; });
      moved.forEach(m => { m.visible = false; });
      scene.background = null; scene.overrideMaterial = velMat;
      renderer.shadowMap.autoUpdate = false;
      renderer.setClearColor(0x000000, 0);
      renderer.setRenderTarget(velocity);
      renderer.clear();
      renderer.autoClear = false;
      for (const m of moved){
        m.visible = true;
        velMat.uniforms.prev.value.multiplyMatrices(prevVP, prevWorld.get(m));
        velMat.uniforms.curr.value.multiplyMatrices(vp, m.matrixWorld);
        velMat.uniformsNeedUpdate = true;
        renderer.render(scene, camera);
        m.visible = false;
      }
    } finally {
      hidden.concat(moved).forEach(c => { c.visible = true; });
      scene.background = bg; scene.overrideMaterial = null;
      renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadow;
      renderer.setClearColor(clear, alpha);
    }
  }

  function render(camera, meshes, motionBlur){
    const now = performance.now(), dt = (now - lastTime) / 1000;
    lastTime = now;
    renderer.setRenderTarget(hdr);
    renderer.render(scene, camera);

    vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const u = final.uniforms;
    // A long gap means the blur was off or the tab was hidden: no history.
    const blur = motionBlur && hasPrev && dt < 1;
    u.shutter.value = blur ? shutterFraction(dt) : 0;
    u.moving.value = false;
    if (blur){
      const moved = meshes.filter(m => m.visible && m.parent === scene && prevWorld.has(m) && !prevWorld.get(m).equals(m.matrixWorld));
      if (moved.length){ drawVelocity(moved, camera); u.moving.value = true; }
      else if (prevVP.equals(vp)) u.shutter.value = 0;
      u.reproject.value.copy(vp).invert().premultiply(prevVP);
      u.range.value.set(camera.near, camera.far);
      u.px.value.set(1 / size.x, 1 / size.y);
    }
    renderer.setRenderTarget(null);
    renderer.render(quadScene, quadCam);

    hasPrev = motionBlur;
    prevVP.copy(vp);
    if (motionBlur) for (const m of meshes){
      const p = prevWorld.get(m);
      if (p) p.copy(m.matrixWorld); else prevWorld.set(m, m.matrixWorld.clone());
    }
  }

  return { render, resize };
}
