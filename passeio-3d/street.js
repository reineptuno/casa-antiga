// A rua: céu, casas de madeira, postes, fios, passeios, canteiros e carro.
// Câmara na origem; o eixo da rua é -z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, lerp, tube } from './sdf.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), rand = rng(21), R = (a, b) => a + (b - a) * rand();
export const SUN = V(.006, .178, -1).normalize();
const sunGL = `vec3(${SUN.toArray().map(v => v.toFixed(4)).join()})`;

// Neblina dourada na direção do sol, rosada para os lados.
THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vFogP; varying vec3 vFogS;\n#endif';
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG\nvFogP=mvPosition.xyz; vFogS=(viewMatrix*vec4(${sunGL},0.)).xyz;\n#endif`;
THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nuniform vec3 fogColor; varying vec3 vFogP; varying vec3 vFogS; uniform float fogDensity;\n#endif';
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
{ float d=length(vFogP), s=max(dot(vFogP/d,normalize(vFogS)),0.);
  float f=1.-exp(-pow(max(d-9.,0.)*fogDensity*(1.+.8*pow(s,40.)),1.25));
  vec3 c=mix(fogColor,vec3(.88,.40,.22),pow(s,12.)); c+=vec3(.22,.16,.07)*pow(s,90.);
  gl_FragColor.rgb=mix(gl_FragColor.rgb,c,f*.97); }
#endif`;

export function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d;
    float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
    vec3 L(vec3 c){return pow(c,vec3(2.2));}
    void main(){ vec3 v=normalize(d); float y=v.y, s=max(dot(v,${sunGL}),0.);
      vec3 c=mix(L(vec3(1.,.74,.53)),L(vec3(.99,.67,.52)),smoothstep(.1,.24,y));
      c=mix(c,L(vec3(.93,.58,.52)),smoothstep(.2,.38,y)); c=mix(c,L(vec3(.74,.49,.52)),smoothstep(.4,.95,y));
      float away=smoothstep(.95,-.4,s*2.-1.); c=mix(c,L(vec3(.74,.52,.56)),away*.65);
      vec2 q=v.xz/(max(y,0.)+.22); float k=fbm(q*vec2(1.1,2.2)+3.), k2=fbm(q*vec2(2.6,5.)+k*1.6);
      float cl=smoothstep(.42,.78,k*.6+k2*.45)*smoothstep(.12,.34,y);
      c=mix(c,mix(L(vec3(1.,.62,.52)),L(vec3(.72,.47,.52)),smoothstep(.4,.7,k2)),cl*.6);
      c+=vec3(1.,.36,.12)*pow(s,40.)*.14+vec3(1.,.55,.25)*pow(s,500.)*.28+vec3(1.,.85,.55)*smoothstep(.99990,.99997,s)*2.;
      if(y<0.) c=mix(c,L(vec3(.42,.28,.30)),smoothstep(0.,-.12,y));
      gl_FragColor=vec4(c,1.); }`
  });
  const s = new THREE.Mesh(new THREE.SphereGeometry(400, 48, 32), m); s.frustumCulled = false; return s;
}

export function makeStreet(scene) {
  const col = new THREE.Color(), buckets = {};
  const add = (name, g, c, vary = 0) => {
    if (g.index) g = g.toNonIndexed(); g.deleteAttribute('uv'); col.set(c); if (vary) col.offsetHSL(0, 0, R(-vary, vary));
    const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) col.toArray(a, i);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); (buckets[name] ??= []).push(g);
  };
  const box = (n, x, y, z, w, h, d, c, v) => add(n, new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, v);

  /* ---------- casas ---------- */
  function house(s, z0, z1, h, wall, o = {}) {
    const X0 = s * (o.x ?? (s < 0 ? 4.7 : 3.95)), D = 7, len = z0 - z1, zc = (z0 + z1) / 2, trim = o.trim ?? '#a88e86', bx = (x, y, z, w, hh, d, c, v) => box('trim', X0 - s * x, y, z, w, hh, d, c, v);
    box('wall', X0 + s * D / 2, h / 2, zc, D, h, len - .06, wall);
    bx(.12, h - .1, zc, .75, .2, len + .3, trim); bx(.05, h - .4, zc, .4, .42, len + .1, trim); bx(.02, h - .85, zc, .16, .12, len, trim);
    for (let z = z1 + .3; z < z0; z += .8) bx(.18, h - .42, z, .35, .32, .14, trim);  // cachorros da cornija
    for (const z of [z0 - .1, z1 + .1]) bx(.02, h / 2, z, .12, h, .22, trim);
    const cols = Math.max(2, Math.round(len / 2.7)), rows = Math.floor((h - 3.4) / 2.9), fr = o.frame ?? trim;
    for (let r = 0; r < rows; r++) for (let i = 0; i < cols; i++) {
      const z = z1 + (i + .5) * len / cols, y = 4.75 + r * 2.9;
      bx(.03, y, z, .12, 1.95, 1.2, fr); box('glass', X0 - s * .06, y, z, .12, 1.65, .92, rand() < .12 ? '#d9925a' : '#3b3544', .03);
      bx(.1, y, z, .1, .07, .95, fr); bx(.1, y, z, .1, 1.7, .06, fr); bx(.16, y - 1.03, z, .42, .13, 1.45, fr); bx(.12, y + 1.05, z, .32, .14, 1.4, fr);
      if (o.shutter) for (const k of [-1, 1]) { bx(.1, y, z + k * .88, .1, 1.85, .5, o.shutter, .02); for (let q = -4; q < 5; q++) bx(.16, y + q * .19, z + k * .88, .05, .05, .42, o.shutter, .04); }
      if (o.boxes && (i + r) % 2) { bx(.38, y - 1.15, z, .5, .3, 1.3, '#6a4438'); bush(X0 - s * .4, y - .92, z, .55, ['#5f6f3a', '#d98a5a', '#c65e6e'], 9, .14); }
    }
    for (let i = 0; i < cols; i++) {                                                 // rés do chão
      const z = z1 + (i + .5) * len / cols;
      if (i % 3 === 1) { bx(.03, 1.45, z, .16, 2.7, 1.35, fr); bx(.08, 1.35, z, .14, 2.45, 1.05, o.door ?? '#4d2f30'); bx(.35, .1, z, .8, .2, 1.6, '#8a7674'); }
      else { bx(.03, 1.7, z, .14, 1.9, 1.75, fr); box('glass', X0 - s * .07, 1.7, z, .14, 1.62, 1.45, '#443a44', .03); bx(.1, 1.7, z, .12, 1.65, .07, fr); }
    }
    bx(.1, 3.1, zc, .5, .2, len, trim);
    if (o.awning) { const g = new THREE.BoxGeometry(1.5, .08, len * .8).rotateZ(-s * -.38).translate(X0 - s * .75, 2.95, zc); add('trim', g, o.awning); }
    if (o.bay) for (let i = 0; i < cols; i += 2) {                                    // janela saliente
      const z = z1 + (i + .5) * len / cols, hh = h - 4.2; box('wall', X0 - s * .45, 3.5 + hh / 2, z, .9, hh, 1.9, wall); bx(.5, 3.4, z, 1.15, .22, 2.1, trim); bx(.5, 3.55 + hh, z, 1.2, .25, 2.2, trim);
      for (let r = 0; r < rows; r++) { bx(.92, 4.75 + r * 2.9, z, .1, 1.95, 1.3, fr); box('glass', X0 - s * .97, 4.75 + r * 2.9, z, .1, 1.7, 1.05, '#3d3644', .03); }
    }
    if (o.chimney) box('wall', X0 + s * 2.5, h + .7, zc, .9, 1.6, .9, '#8a4a40');
  }
  const blobs = [];
  function bush(x, y, z, r, cs, n, s) { for (let i = 0; i < n; i++) blobs.push([x + R(-r, r), y + R(-.35, .6) * r, z + R(-r, r), R(.6, 1.25) * s, cs[rand() * cs.length | 0]]); }

  house(-1, 7, -7, 11.5, '#8d5f56', { trim: '#8f7a74', awning: '#7a4038' });
  house(-1, -7, -14.5, 10.4, '#a8a08c', { trim: '#83746c', shutter: '#4a5a58' });
  house(-1, -14.5, -21.6, 12.6, '#75616a', { trim: '#9d8a8c' });
  house(-1, -21.6, -28.7, 10.4, '#b23f38', { trim: '#7b3f3a', frame: '#4d4650', chimney: 1 });
  house(-1, -28.7, -38.6, 11.1, '#b5b89f', { trim: '#8b6a58', bay: 1 });
  house(-1, -38.6, -50, 9.4, '#c08e70', { trim: '#8b5a4c' });
  house(-1, -50, -63, 11.4, '#a55f56', { trim: '#80504a', bay: 1 });
  house(-1, -63, -80, 10, '#c9a58c'); house(-1, -80, -100, 13.5, '#b78678');
  house(1, 7, -6, 10.6, '#b58a62', { trim: '#8b6a58', shutter: '#6b4438' });
  house(1, -6, -15, 11.6, '#9c5148', { trim: '#c0a598', bay: 1 });
  house(1, -15, -23.6, 9.6, '#8fa096', { trim: '#b8a698', awning: '#9a5a44' });
  house(1, -23.6, -37.5, 14.2, '#cdb6ba', { trim: '#8c6d66', frame: '#5f7a68', shutter: '#2f6a50', boxes: 1, door: '#2f5a48' });
  house(1, -37.5, -48, 10.6, '#bf5a42', { trim: '#8b4a40', chimney: 1 });
  house(1, -48, -61, 9.2, '#c99a80', { bay: 1 }); house(1, -61, -76, 11, '#b56a5a'); house(1, -76, -98, 8.6, '#c79a86');
  for (const [x, z, w, h] of [[-9, -120, 9, 26], [-5, -150, 5, 14], [10, -130, 8, 17], [15, -150, 12, 24], [-17, -140, 12, 20]]) box('wall', x, h / 2, z, w, h, 6, '#c9957e');

  /* ---------- chão ---------- */
  const cv = (S, f) => { const c = document.createElement('canvas'); c.width = c.height = S; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t; };
  const cracks = []; for (let i = 0; i < 9; i++) { let x = R(0, 1), y = R(0, 1), a = R(0, 6.3); const p = [[x, y]]; for (let k = 0; k < 26; k++) { a += R(-.55, .55); x += Math.cos(a) * .022; y += Math.sin(a) * .013; p.push([x, y]); } cracks.push(p); }
  const asphalt = bump => cv(1024, g => {
    g.fillStyle = bump ? '#888' : '#9a8285'; g.fillRect(0, 0, 1024, 1024);
    if (!bump) for (let i = 0; i < 90; i++) { const x = R(0, 1024), y = R(0, 1024), r = R(50, 190), k = g.createRadialGradient(x, y, 0, x, y, r), c = rand() < .5 ? '60,42,52' : '190,155,140'; k.addColorStop(0, `rgba(${c},.16)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; for (const [u, v] of [[0, 0], [1024, 0], [-1024, 0], [0, 1024], [0, -1024]]) { g.save(); g.translate(u, v); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore(); } }
    for (let i = 0; i < 42000; i++) { const v = R(0, 255) | 0; g.fillStyle = `rgba(${v},${v},${v},${bump ? .5 : .13})`; const s = R(1, 3.6); g.fillRect(R(0, 1024), R(0, 1024), s, s); }
    g.lineCap = 'round'; for (const p of cracks) for (const [w, c] of bump ? [[4, '#333'], [2, '#000']] : [[5, 'rgba(60,38,45,.35)'], [2, 'rgba(35,20,28,.85)']]) { g.strokeStyle = c; g.lineWidth = w; for (const ox of [0, -1024]) for (const oy of [0, -1024]) { g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * 1024 + ox, y * 1024 + oy)); g.stroke(); } }
  });
  const map = asphalt(false), bmp = asphalt(true); map.colorSpace = THREE.SRGBColorSpace; for (const t of [map, bmp]) t.repeat.set(1.5, 26);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 118).rotateX(-Math.PI / 2).translate(-.35, 0, -49), new THREE.MeshStandardMaterial({ map, bumpMap: bmp, bumpScale: 1.6, roughness: .8 }));
  road.receiveShadow = true; scene.add(road);
  for (const [s, a, b] of [[-1, 3.4, 4.8], [1, 2.75, 4.05]]) for (let z = 9; z > -100; z -= 1.5) {
    box('trim', s * (a + .12), .08, z - .75, .24, .2, 1.46, '#8f8894', .035);
    box('trim', s * ((a + b) / 2 + .12), .06, z - .75, b - a - .02, .2, 1.47, '#a28d8c', .025);
  }

  /* ---------- postes e fios ---------- */
  const wood = '#6b4a45', wires = [], cyl = (x, y0, y1, z, r0, r1, c) => add('trim', new THREE.CylinderGeometry(r1, r0, y1 - y0, 12).translate(x, (y0 + y1) / 2, z), c, .015);
  const wire = (a, b, sag, r = .016) => { const m = a.clone().lerp(b, .5); m.y -= sag; const q = [a, a.clone().lerp(b, .25).setY(lerp(a.y, b.y, .25) - sag * .75), m, a.clone().lerp(b, .75).setY(lerp(a.y, b.y, .75) - sag * .75), b]; wires.push(tube(q, r, 20, 4)); };
  const LP = [[-3.75, -3], [-3.72, -14.6], [-3.68, -20.9], [-3.7, -38], [-3.7, -58], [-3.7, -80]], tops = [];
  for (const [x, z] of LP) {
    cyl(x, 0, 11, z, .16, .11, wood); box('trim', x + .1, 9.75, z, 2.5, .15, .15, wood); box('trim', x, 8.95, z, 1.5, .1, .1, wood);
    for (const k of [-1.05, -.6, .6, 1.05]) cyl(x + .1 + k, 9.8, 10.02, z, .05, .04, '#b9a79c');
    tops.push([x, z]);
  }
  cyl(-3.35, 6.6, 7.6, -20.7, .24, .24, '#77605f');                                   // transformador
  for (let i = 0; i < tops.length - 1; i++) for (const k of [-1.05, -.6, .6, 1.05]) wire(V(tops[i][0] + .1 + k, 10, tops[i][1]), V(tops[i + 1][0] + .1 + k, 10, tops[i + 1][1]), .5);
  for (const [z, h] of [[-9, 9], [-33, 9.6], [-57, 9.6], [-85, 9.6]]) {
    cyl(3.12, 0, h, z, .15, .09, '#75564f'); box('trim', 2.85, h - .3, z, 1.5, .12, .12, '#75564f');
    add('trim', tube([V(3.12, 6.1, z), V(2.7, 6.65, z), V(2.0, 6.85, z)], .06, 10, 6), '#75564f');
    add('lamp', new THREE.SphereGeometry(1, 16, 12).scale(.5, .17, .26).translate(1.72, 6.82, z), '#a58478');
  }
  const cross = (i, dx, y0, x1, y1, z1, sag, r) => wire(V(LP[i][0] + dx, y0, LP[i][1]), V(x1, y1, z1), sag, r);
  cross(2, 1.1, 9.8, 4.1, 11.4, -27, 1.1, .022); cross(2, .7, 9.8, 4.1, 9.7, -25, .55, .022); cross(2, .1, 8.9, 4.1, 12.8, -31, .8, .02);
  cross(3, 1, 9.9, 4.1, 12.6, -28, 1.3, .022); cross(3, .5, 9.9, 3.1, 9.4, -33, .7, .022); cross(3, .2, 8.9, 4.1, 10.8, -36, 1.2, .022);
  cross(4, .8, 9.8, 3.1, 9.4, -33, 1.1, .026); cross(4, .2, 9, 3.1, 9.4, -57, .8, .026); cross(5, .2, 9, 3.1, 9.4, -57, 1.4, .03);
  cross(1, .8, 9.8, 4.1, 9.2, -19, .5, .018); wire(V(3.1, 9.3, -9), V(3.1, 9.3, -33), .8); wire(V(3.1, 9.3, -33), V(3.1, 9.3, -57), .8);
  cross(2, .3, 9.7, -4.7, 7.6, -30, .5, .018); cross(2, .5, 9.7, -4.7, 6.8, -36, .5, .018);

  /* ---------- canteiros ---------- */
  const planter = (x, z, w, c, cs, r = .55) => { box('trim', x, .55, z, w, .8, 1.5, c, .02); box('trim', x, .97, z, w + .1, .08, 1.6, c, .03); bush(x, 1.2, z, r, ['#4f6233', '#5c6f3b', '#6d7a45'], 70, .15); bush(x, 1.55, z, r, cs, 80, .1); };
  const cream = ['#e8d6bd', '#f3e6cf', '#cdbf9c'], pink = ['#d9688a', '#e59ab0', '#c4506e'];
  planter(-4.1, -18.4, .7, '#3c6a42', cream, .5); planter(-4.1, -22, .7, '#3f6d40', cream, .5); planter(-4.0, -25, .9, '#8c3f30', ['#7b6f8c', '#a489a8']); planter(-4, -30, .9, '#3c6a42', cream); planter(-4.0, -9.4, .8, '#8c4a38', pink);
  planter(3.4, -20.4, .8, '#5b5560', pink); planter(3.4, -24.2, .8, '#4c6a44', cream); planter(3.4, -28.5, .8, '#4f6b45', ['#8a9a58', '#a8ac68']); planter(3.4, -12, .8, '#6d4a40', cream); planter(3.35, -39, .8, '#4f6b45', cream);
  box('trim', -4.0, .7, -13.2, .8, 1.2, .8, '#4d5868');                                // caixa da rua
  const inst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: .9 }), blobs.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion();
  blobs.forEach(([x, y, z, r, c], i) => { inst.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(new THREE.Euler(R(0, 3), R(0, 3), 0)), V(r, r * .85, r))); inst.setColorAt(i, col.set(c)); }); scene.add(inst);

  /* ---------- carro ---------- */
  const rb = (w, h, d, r, x, y, z, c, n = 'lamp') => add(n, new RoundedBoxGeometry(w, h, d, 3, r).translate(x, y, z), c), cz = -37;
  rb(1.65, .62, 3.4, .2, .55, .72, cz, '#8d3f3a'); rb(1.4, .62, 1.8, .24, .55, 1.2, cz - .1, '#7c3834'); rb(1.16, .36, .1, .04, .55, 1.24, cz + .8, '#d9a184'); rb(1.7, .16, .16, .06, .55, .5, cz + 1.7, '#a98a84');
  for (const k of [-.62, .62]) { rb(.28, .16, .1, .04, .55 + k, .82, cz + 1.68, '#ff5a3a'); add('trim', new THREE.CylinderGeometry(.33, .33, .24, 18).rotateZ(Math.PI / 2).translate(.55 + k * 1.1, .33, cz + 1.05), '#2b2024'); }

  const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), wall = std({ roughness: .85 });
  wall.onBeforeCompile = s => {                                                      // tábuas horizontais e desgaste
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wp; float hh(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}
      float nn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hh(i),hh(i+vec2(1,0)),f.x),mix(hh(i+vec2(0,1)),hh(i+1.),f.x),f.y);}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float b=wp.y*4.2, id=floor(b), w=fract(b); diffuseColor.rgb*=mix(.55,1.,smoothstep(0.,.16,w))*(.9+.2*hh(vec2(id,3.)));
        diffuseColor.rgb*=.78+.4*nn(vec2((wp.z+wp.x)*.7,wp.y*.35))*nn(vec2((wp.z+wp.x)*6.,wp.y*.8))+.12; }`);
  };
  const mats = { wall, trim: std({ roughness: .75 }), glass: std({ roughness: .5, envMapIntensity: .4 }), lamp: std({ roughness: .35 }) };
  for (const k in buckets) { const m = new THREE.Mesh(mergeGeometries(buckets[k]), mats[k]); m.receiveShadow = true; scene.add(m); }
  scene.add(new THREE.Mesh(mergeGeometries(wires), new THREE.MeshStandardMaterial({ color: '#4d3238', roughness: .8 })));

  /* ---------- poeira ao sol ---------- */
  const N = 130, p = new Float32Array(N * 3), dust = new THREE.BufferGeometry(); for (let i = 0; i < N; i++) p.set([R(-3.5, 3.5), R(.2, 4.5), R(-20, -4)], i * 3);
  dust.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const dm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, s: { value: 1 } },
    vertexShader: 'uniform float t,s; varying float a; void main(){ vec3 p=position; float k=p.x*7.+p.z*3.; p+=vec3(sin(t*.21+k)*.3,sin(t*.16+k*1.7)*.3,cos(t*.18+k)*.3); vec4 m=modelViewMatrix*vec4(p,1.); a=.5+.5*sin(t*.8+k*5.); gl_Position=projectionMatrix*m; gl_PointSize=s*.022/-m.z; }',
    fragmentShader: 'varying float a; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(1.,.6,.3,1.)*smoothstep(1.,.1,d)*a*.32; }' });
  const pts = new THREE.Points(dust, dm); pts.frustumCulled = false; scene.add(pts);
  return dm.uniforms;
}
