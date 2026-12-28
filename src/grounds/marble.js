import * as THREE from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

// Marble ("Mermer"): the dark polished showroom floor of 3dp.krea.tr - large
// slabs with thin joints, pools of spotlight and a slightly blurred reflection -
// with marble veins running through the stone. The floor fades into the backdrop.
const SIZE = 80;

const FRAGMENT = /* glsl */`
uniform sampler2D tDiffuse;
uniform float reflection;
varying vec4 vUv;
varying vec2 ground;
varying vec3 world;
#include <common>

float hash( vec2 p ) {
  vec3 q = fract( vec3( p.xyx ) * 0.1031 );
  q += dot( q, q.yzx + 33.33 );
  return fract( ( q.x + q.y ) * q.z );
}
float vnoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1 ) ), f.x ), f.y );
}
float fbm( vec2 p ) {
  float v = 0.0, a = 0.5;
  for ( int i = 0; i < 5; i ++ ) { v += a * vnoise( p ); p = mat2( 0.8, -0.6, 0.6, 0.8 ) * p * 2.03 + 11.7; a *= 0.5; }
  return v;
}
// Thin bright lines where a warped noise field crosses its middle value.
float vein( vec2 p, float width ) {
  vec2 w = vec2( fbm( p * 0.7 ), fbm( p * 0.7 + 5.2 ) );
  float d = abs( fbm( p + 2.4 * w ) - 0.5 );
  return 1.0 - smoothstep( 0.0, width + fwidth( d ), d );
}

void main() {
  const float SLAB = 3.4;
  vec2 cell = floor( ground / SLAB + 0.5 );
  // Every slab is cut from another part of the stone.
  vec2 p = ground + ( vec2( hash( cell ), hash( cell + 7.3 ) ) - 0.5 ) * 40.0;

  float cloud = fbm( p * 0.55 );
  float veins = vein( p * 0.32, 0.018 ) * ( 0.35 + 0.65 * cloud ) + 0.35 * vein( p * 0.9 + 3.0, 0.012 );
  float dist = length( cameraPosition - world );
  float grain = mix( vnoise( ground * 42.0 ) * 0.6 + vnoise( ground * 17.0 ) * 0.4, 0.5, smoothstep( 8.0, 30.0, dist ) );
  vec3 stone = vec3( 0.040, 0.044, 0.051 ) * ( 0.45 + 1.0 * cloud + 0.35 * grain ) + vec3( 0.17, 0.175, 0.185 ) * veins * 0.55;

  float fw = max( fwidth( ground.x ), fwidth( ground.y ) );
  vec2 toJoint = SLAB * 0.5 - abs( ground - cell * SLAB );
  float joint = 1.0 - smoothstep( 0.018, 0.018 + max( fw, 0.012 ), min( toJoint.x, toJoint.y ) );
  stone *= 1.0 - 0.7 * joint;

  // Four overhead spots around the centre.
  float pools = exp( - 0.085 * pow( length( abs( ground ) - vec2( 5.2, 4.2 ) ), 2.0 ) ) + 0.55 * exp( - 0.02 * dot( ground, ground ) );
  stone *= 0.55 + 1.9 * pools;

  // Slightly blurred mirror: two rings of taps, a bit wider on rougher stone.
  vec2 uv = vUv.xy / vUv.w;
  vec2 px = vec2( 1.0 / 1.6, 1.0 ) * ( 0.0026 + 0.0022 * cloud );
  vec3 mirror = texture2D( tDiffuse, uv ).rgb * 2.0;
  for ( int i = 0; i < 12; i ++ ) {
    float a = float( i ) * 2.39996;
    mirror += texture2D( tDiffuse, uv + px * sqrt( ( float( i ) + 0.5 ) / 12.0 ) * 1.6 * vec2( cos( a ), sin( a ) ) ).rgb;
  }
  mirror /= 14.0;
  float facing = clamp( normalize( cameraPosition - world ).y, 0.0, 1.0 );
  float amount = reflection * mix( 0.45, 1.0, pow( 1.0 - facing, 2.0 ) ) * ( 1.0 - 0.8 * joint );

  gl_FragColor = vec4( stone + mirror * amount, 1.0 - smoothstep( 14.0, 36.0, length( ground ) ) );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Dark showroom backdrop with three soft light shafts from above.
function backdrop(){
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 640;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(512, 330, 0, 512, 330, 640);
  g.addColorStop(0, '#3d4147'); g.addColorStop(0.55, '#22252a'); g.addColorStop(1, '#101215');
  ctx.fillStyle = g; ctx.fillRect(0, 0, c.width, c.height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.filter = 'blur(26px)';
  for (const [x, spread, alpha] of [[250, -170, 0.16], [512, 0, 0.12], [774, 170, 0.16]]){
    const s = ctx.createLinearGradient(0, 0, 0, 430);
    s.addColorStop(0, `rgba(226,238,255,${alpha})`); s.addColorStop(1, 'rgba(226,238,255,0)');
    ctx.fillStyle = s;
    ctx.beginPath();
    ctx.moveTo(x - 28, -40); ctx.lineTo(x + 28, -40); ctx.lineTo(x - spread + 130, 430); ctx.lineTo(x - spread - 130, 430);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMarble(groundY){
  const base = Reflector.ReflectorShader;
  const mesh = new Reflector(new THREE.PlaneGeometry(SIZE, SIZE), {
    clipBias: 0.001,
    textureWidth: window.innerWidth < 800 ? 640 : 1024,
    textureHeight: window.innerWidth < 800 ? 640 : 768,
    shader: {
      name: 'MarbleFloor',
      uniforms: { ...base.uniforms, reflection: { value: 0.4 } },
      vertexShader: /* glsl */`
        uniform mat4 textureMatrix;
        varying vec4 vUv; varying vec2 ground; varying vec3 world;
        void main() {
          vUv = textureMatrix * vec4( position, 1.0 );
          world = ( modelMatrix * vec4( position, 1.0 ) ).xyz;
          ground = world.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }`,
      fragmentShader: FRAGMENT
    }
  });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = groundY;
  mesh.material.transparent = true;
  mesh.renderOrder = -10;
  const background = backdrop();
  return {
    mesh, background,
    setReflection: (v) => { mesh.material.uniforms.reflection.value = v; },
    dispose: () => { mesh.geometry.dispose(); mesh.dispose(); background.dispose(); }
  };
}
