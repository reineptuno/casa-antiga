import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeSky, makeStreet, SUN } from './street.js';
import { makeBoy } from './boy.js';

const $ = id => document.getElementById(id), canvas = $('c');
await new Promise(r => setTimeout(r, 30));                                           // deixa pintar a mensagem inicial
const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(new THREE.Color(.55, .22, .17), .0105);

/* ---------- luz ---------- */
const sky = makeSky(); scene.add(sky);
{ const s = new THREE.Scene(); s.add(sky.clone()); const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(s, 0, .1, 500).texture; scene.environmentIntensity = .5; p.dispose(); }
scene.add(new THREE.HemisphereLight('#d8b4bd', '#806070', .9));
const sun = new THREE.DirectionalLight('#ffb27c', 3.6), HOME = new THREE.Vector3(-.26, 0, -6.15);
sun.position.copy(HOME).add(new THREE.Vector3(.1, .34, -1).normalize().multiplyScalar(9)); sun.target.position.copy(HOME);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 4; sun.shadow.normalBias = .012; sun.shadow.bias = -.0004;
Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -3, near: 1, far: 20 }); scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight('#ffdcd2', 1.8); fill.position.set(-2.5, 4, 3); fill.target.position.copy(HOME); scene.add(fill, fill.target);

const dust = makeStreet(scene), boy = makeBoy(), stage = new THREE.Group(); stage.position.copy(HOME); stage.add(boy.root); scene.add(stage);

/* ---------- câmara: enquadramento da imagem original ---------- */
const FOV = 36, camera = new THREE.PerspectiveCamera(FOV, 1, .1, 900), EYE = new THREE.Vector3(0, .95, 0), LOOK = new THREE.Vector3(-.33, 1.79, -6.15);
const ctl = new OrbitControls(camera, canvas);
Object.assign(ctl, { enableDamping: true, dampingFactor: .06, enablePan: false, minDistance: 2.6, maxDistance: 7.6, minAzimuthAngle: -.95, maxAzimuthAngle: 1.0, minPolarAngle: 1.05, maxPolarAngle: 1.78, rotateSpeed: .55 });
let follow = 0;
const frame = () => { follow = 0; camera.position.copy(EYE); ctl.target.copy(LOOK); ctl.update(); }; frame();

/* ---------- pós-produção: profundidade de campo, brilho, gradação ---------- */
class DofPass extends Pass {
  constructor() {
    super(); this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c: { value: this.rt.texture }, d: { value: this.rt.depthTexture }, px: { value: new THREE.Vector2() }, foc: { value: 6 }, max: { value: 8 }, nf: { value: new THREE.Vector2(.1, 900) } },
      vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `varying vec2 u; uniform sampler2D c,d; uniform vec2 px,nf; uniform float foc,max;
      float Z(vec2 p){float z=texture2D(d,p).x; return nf.x*nf.y/(nf.y-z*(nf.y-nf.x));}
      float K(float z){return clamp((abs(1.-foc/z)-.13)*1.25,0.,1.)*max;}
      void main(){ float z=Z(u),k=K(z); vec3 s=min(texture2D(c,u).rgb,vec3(6.)); float w=1.;
        for(int i=1;i<44;i++){ float r=sqrt(float(i)/44.)*max,a=float(i)*2.39996; vec2 p=u+vec2(cos(a),sin(a))*r*px; float zz=Z(p),kk=K(zz);
          if(zz>z) kk=min(kk,k*1.2); float m=smoothstep(r-1.,r+1.,kk); s+=min(texture2D(c,p).rgb,vec3(6.))*m; w+=m; }
        gl_FragColor=vec4(s/w,1.); }` });
    this.q = new FullScreenQuad(this.mat);
  }
  setSize(w, h) { this.rt.setSize(w, h); this.mat.uniforms.px.value.set(1 / w, 1 / h); this.mat.uniforms.max.value = h / 170; }
  render(r, write) { this.mat.uniforms.foc.value = camera.position.distanceTo(stage.localToWorld(new THREE.Vector3(boy.root.position.x, 1.1, 0))); r.setRenderTarget(this.rt); r.render(scene, camera); r.setRenderTarget(this.renderToScreen ? null : write); this.q.render(r); }
}
const composer = new EffectComposer(renderer); composer.addPass(new DofPass());
composer.addPass(new UnrealBloomPass(new THREE.Vector2(256, 256), .26, .8, .78));
composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null }, t: { value: 0 } },
  vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 u; uniform sampler2D tDiffuse; uniform float t;
  void main(){ vec3 c=texture2D(tDiffuse,u).rgb;
    c=mix(c,.62+.38*(1.-exp(-(c-.62)/.38)),step(.62,c));
    c=pow(max(c,0.),vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11));
    c=mix(c,c*c*(3.-2.*c),.28); c+=vec3(.022,.004,.026)*(1.-l); c=mix(vec3(l),c,1.06);
    vec2 v=(u-vec2(.55,.45))*vec2(1.,.95); c*=1.-.4*smoothstep(.25,.95,length(v))*vec3(.85,1.,.92);
    c+=(fract(sin(dot(u*917.+t,vec2(12.98,78.23)))*43758.5)-.5)*.014; gl_FragColor=vec4(c,1.); }` }));

let quality = Math.min(devicePixelRatio || 1, 2);
function resize() {
  const w = innerWidth, h = innerHeight, r = Math.min(quality, Math.sqrt(3.2e6 / (w * h)));
  renderer.setPixelRatio(r); renderer.setSize(w, h, false); composer.setPixelRatio(r); composer.setSize(w, h);
  camera.aspect = w / h;                                                             // ecrãs muito estreitos: abre a lente para caber o menino
  camera.fov = 2 * Math.atan(Math.tan(FOV * Math.PI / 360) * Math.max(1, .5 / camera.aspect)) * 180 / Math.PI;
  camera.updateProjectionMatrix(); dust.s.value = h * r / Math.tan(camera.fov * Math.PI / 360);
}
addEventListener('resize', resize); resize();

/* ---------- interação ---------- */
const btn = $('walk'), label = on => { btn.textContent = on ? 'Parar' : 'Andar'; btn.setAttribute('aria-pressed', on); };
btn.onclick = () => label(boy.toggle());
$('reset').onclick = () => { boy.home(); label(false); frame(); };
const ray = new THREE.Raycaster(); let down;
canvas.addEventListener('pointerdown', e => down = [e.clientX, e.clientY]);
canvas.addEventListener('pointerup', e => {                                          // tocar no menino também o põe a andar
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
  const p = boy.root.getWorldPosition(new THREE.Vector3()); if (ray.ray.intersectsBox(new THREE.Box3(p.clone().add(new THREE.Vector3(-.5, 0, -.3)), p.clone().add(new THREE.Vector3(.5, 1.9, .3))))) label(boy.toggle());
});

let last = performance.now(), slow = 0, frames = 0;
renderer.setAnimationLoop(now => {
  const raw = (now - last) / 1000, dt = Math.min(raw, .05), t = now / 1000; last = now;
  boy.update(dt, t); dust.t.value = t;
  const step = (boy.root.position.x * .8 - follow) * (1 - Math.exp(-dt * 3)); follow += step; camera.position.x += step; ctl.target.x += step;
  const az = ctl.getAzimuthalAngle(), room = az > 0 ? 2.45 - ctl.target.x : ctl.target.x + 3.1;   // a câmara nunca entra nas casas
  ctl.maxDistance = Math.min(7.6, Math.max(ctl.minDistance, room / Math.max(Math.abs(Math.sin(az)), .01))); ctl.update(); sky.position.copy(camera.position);
  composer.render(dt);
  if (++frames === 2) $('msg').classList.add('off');
  if (frames > 20 && raw < .5) { slow = slow * .95 + raw * .05; if (slow > .032 && quality > .8) { quality *= .8; slow = 0; frames = 3; resize(); } } // adapta a resolução ao aparelho
});
window.cena = { scene, camera, boy, ctl, frame };
