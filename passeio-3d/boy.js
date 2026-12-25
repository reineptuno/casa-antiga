// O menino. As medidas estão em píxeis da imagem original (405 px = 1 unidade):
// x = px - 545, y = 1520 - py, z na direção da câmara. Olha para +x.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ellipsoid, capsule, smin, smax, sdfMesh, tube, rng, clamp, lerp, smooth, len } from './sdf.js';

const V = (x, y, z = 0) => new THREE.Vector3(x, y, z), C = c => new THREE.Color(c), rand = rng(7), R = (a, b) => a + (b - a) * rand();
export const PX = 1 / 405;

// Luz de contorno: o sol atrás do menino acende as arestas (pelo, malha, orelhas).
function rim(mat, colour, power, gain) {
  mat.onBeforeCompile = s => {
    s.uniforms.rimC = { value: C(colour).multiplyScalar(gain) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimC;')
      .replace('#include <opaque_fragment>', `
      { float e=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),${power.toFixed(1)});
        vec3 S=normalize((viewMatrix*vec4(0.05,.32,-1.,0.)).xyz);
        outgoingLight+=rimC*e*smoothstep(-.55,.25,dot(normalize(vNormal),S)); }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'rim' + power;
  return mat;
}

function canvasTex(w, h, draw, rx, ry) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t;
}
const knitDraw = (g, w, h) => {
  g.fillStyle = '#222'; g.fillRect(0, 0, w, h);
  for (const s of [-1, 1]) for (let y = -1; y < 2; y++) {
    g.save(); g.translate(w / 2 + s * w * .23, h / 2 + y * h); g.rotate(s * -.5);
    const r = g.createRadialGradient(0, 0, 1, 0, 0, w * .42); r.addColorStop(0, '#fff'); r.addColorStop(1, '#333');
    g.fillStyle = r; g.beginPath(); g.ellipse(0, 0, w * .19, h * .56, 0, 0, 7); g.fill(); g.restore();
  }
};
const ribDraw = (g, w, h) => { const r = g.createLinearGradient(0, 0, w, 0); r.addColorStop(0, '#000'); r.addColorStop(.5, '#fff'); r.addColorStop(1, '#000'); g.fillStyle = r; g.fillRect(0, 0, w, h); };
const strandDraw = (g, w, h) => { for (let x = 0; x < w; x++) { const v = 60 + 195 * rand() | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h); } };

export function makeBoy() {
  const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner); inner.scale.setScalar(PX);
  const body = new THREE.Group(); inner.add(body);
  const put = (geo, mat, parent = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };

  const skin = rim(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .5, sheen: .2, sheenRoughness: .5, sheenColor: C('#ff9d78') }), '#ffa070', 3.4, 1.5);
  const skinPlain = rim(new THREE.MeshPhysicalMaterial({ color: '#e8b7a4', roughness: .5 }), '#ffa070', 3.4, 1.5);
  const wool = (rx, ry, draw = knitDraw, col = '#3b6473') => { const t = canvasTex(32, 32, draw, rx, ry); return rim(new THREE.MeshPhysicalMaterial({ color: col, roughness: .95, bumpMap: t, bumpScale: 3, sheen: .7, sheenRoughness: .6, sheenColor: C('#6d9ab0') }), '#ffbf90', 3.6, 2.2); };
  const hairMat = rim(new THREE.MeshPhysicalMaterial({ color: '#35211f', roughness: .5, bumpMap: canvasTex(64, 4, strandDraw, 1, 1), bumpScale: 2, sheen: .5, sheenRoughness: .4, sheenColor: C('#7c4a44') }), '#ff9a68', 3.2, .8);
  const flat = (c, r = .7, k = .6) => rim(new THREE.MeshStandardMaterial({ color: c, roughness: r }), '#ffb27c', 3, k);

  /* ---------- cabeça ---------- */
  const neck = new THREE.Group(); neck.position.set(27, 455, 0); body.add(neck);
  const head = new THREE.Group(); head.position.set(-27, 125, 0); neck.add(head);
  const headF = (x, y, z) => {
    const az = Math.abs(z);
    let d = smin(ellipsoid(x, y, z, 4, -12, 0, 113, 97, 100), ellipsoid(x, y, z, -45, 12, 0, 98, 94, 97), 40);
    d = smin(d, ellipsoid(x, y, Math.sqrt(z * z + 500), 58, -28, 38, 48, 46, 46), 40);                   // bochechas
    d = smin(d, capsule(x, y, z, [22, -85, 0], [28, -150, 0], 19, 17), 38);          // pescoço
    d = smin(d, ellipsoid(x, y, z, 97, 50, 0, 27, 24, 24), 16);                      // nariz
    let ear = ellipsoid(x, y, az, -76, -30, 98, 37, 39, 19);
    ear = smax(ear, -ellipsoid(x, y, az, -70, -27, 121, 25, 27, 17), 8);
    return smin(d, ear, 10);
  };
  const cSkin = C('#e8b7a4'), cPink = C('#e8705f'), cBlush = C('#e2917f'), tmp = new THREE.Color();
  const headCol = (x, y, z) => tmp.copy(cSkin).lerp(cBlush, .75 * smooth(62, 8, len(x - 40, y + 2, Math.abs(z) - 84)))
    .lerp(cPink, .85 * smooth(38, 14, len(x - 104, y - 52, z))).lerp(cBlush, .55 * smooth(45, 12, len(x + 70, y + 28, Math.abs(z) - 104)));
  put(sdfMesh(headF, [-165, -165, -130], [140, 125, 130], 4, headCol), skin, head);
  const onHead = (az, el, off = 0) => {                                              // ponto da pele numa direção
    const d = V(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)); let t = 40;
    for (let i = 0; i < 60; i++) t -= headF(4 + d.x * t, -12 + d.y * t, d.z * t) * .8;
    return d.multiplyScalar(t + off).add(V(4, -12));
  };
  const lips = flat('#6d2a2a', .6, .1);
  const smile = []; for (let i = -8; i <= 8; i++) { const a = i / 8; smile.push(onHead(a * .74, -.07 + .25 * a ** 4, .3)); }
  put(tube(smile, t => 3 * Math.sqrt(Math.sin(clamp(t, .03, .97) * Math.PI)) + .4, 40, 8), lips, head);
  const white = new THREE.MeshPhysicalMaterial({ color: '#fff8f2', roughness: .18, clearcoat: 1, emissive: '#6d5a5a', emissiveIntensity: .35 });
  const black = new THREE.MeshPhysicalMaterial({ color: '#0d0808', roughness: .12, clearcoat: 1 });
  const glint = new THREE.MeshBasicMaterial({ color: '#fff' });
  const ball = new THREE.SphereGeometry(1, 40, 28), eyes = [];
  for (const s of [1, -1]) {
    const eye = new THREE.Group(); head.add(eye); eyes.push(eye);
    const p = onHead(s * .98, .84), h = .5, n = V(headF(p.x + h, p.y, p.z) - headF(p.x - h, p.y, p.z), headF(p.x, p.y + h, p.z) - headF(p.x, p.y - h, p.z), headF(p.x, p.y, p.z + h) - headF(p.x, p.y, p.z - h)).normalize();
    const fwd = V(.84, -.5, 0).addScaledVector(n, -V(.84, -.5, 0).dot(n)).normalize(), up = n.clone().cross(fwd);
    eye.position.copy(p).addScaledVector(n, -4); eye.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(fwd, up, n));
    const k = s;                                                                     // eixo y local aponta para o topo da cabeça
    const w = put(ball, white, eye); w.scale.set(35, 29, 15); w.castShadow = false;
    const b = put(ball, black, eye); b.scale.set(18, 15, 4); b.position.set(4, k * 11, 11.6); b.rotation.x = -k * .42; b.castShadow = false;
    const g = put(ball, glint, eye); g.scale.set(4, 3.4, 1.6); g.position.set(10, k * 13, 15.4); g.castShadow = false;
    const lid = []; for (let i = 0; i <= 14; i++) { const a = lerp(-.15, Math.PI + .15, i / 14); lid.push(V(Math.cos(a) * 35, k * Math.sin(a) * 29, 3)); }
    put(tube(lid, t => 1 + 2.4 * Math.sin(t * Math.PI), 30, 8), skinPlain, eye);
    const br = []; for (let i = 0; i <= 5; i++) br.push(onHead(s * lerp(1.42, 1.72, i / 5), 1.16 + .05 * Math.sin(i / 5 * Math.PI) - i * .012, 2));
    put(tube(br, t => 1 + 3.2 * Math.sin(t * Math.PI), 12, 8), hairMat, head);
  }

  /* ---------- cabelo ---------- */
  const locks = [], fuzz = [];
  put(sdfMesh((x, y, z) => {
    const side = smooth(30, 80, Math.abs(z)), line = lerp(-14, lerp(-52, -20, smooth(20, 85, y)), side);
    let d = ellipsoid(x, y, z, -54, 13, 0, 112, 107, 107);
    d = smax(d, x - line, 14);
    d = smax(d, -ellipsoid(x, y, Math.abs(z), -72, -32, 112, 42, 44, 34), 8);
    return smin(d, ellipsoid(x, y, z, -66, 118, 0, 40, 52, 40), 25);
  }, [-180, -120, -125], [10, 190, 125], 5), hairMat, head);
  const lock = (p, d, L, r, curl) => {
    const side = V(R(-1, 1), R(-1, 1), R(-1, 1)).cross(d).normalize(), up = d.clone().cross(side), pts = [], ph = R(0, 6);
    for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push(p.clone().addScaledVector(d, L * t * (1 - .22 * curl * t)).addScaledVector(side, curl * L * .42 * t * t).addScaledVector(up, Math.sin(ph + t * 4) * L * .07 * t)); }
    locks.push(tube(pts, t => r * (.75 + .5 * t) * Math.sqrt(1 - Math.pow(t, 3.4)) + .3, 13, 8));
    return pts;
  };
  const wisps = (pts, n, L, spread) => {
    for (let i = 0; i < n; i++) {
      const k = 1 + rand() * 4 | 0, a = pts[k], d = a.clone().sub(pts[k - 1]).normalize().add(V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(spread)).normalize(), l = L * R(.5, 1.2);
      const o = V(R(-7, 7), R(-7, 7), R(-7, 7)).add(a), e = V(R(-1, 1), R(-.6, 1), R(-1, 1)).multiplyScalar(l * .3);
      fuzz.push(tube([o, o.clone().addScaledVector(d, l * .5).add(e.clone().multiplyScalar(.3)), o.clone().addScaledVector(d, l).add(e)], t => .75 * (1 - t) + .12, 4, 3));
    }
  };
  for (let i = 0; i < 640; i++) {
    const y = 1 - 2 * (i + .5) / 640, r = Math.sqrt(1 - y * y), a = i * 2.39996, n = V(r * Math.cos(a), y, r * Math.sin(a));
    const p = V(-54 + n.x * 104, 13 + n.y * 100, n.z * 100), az = Math.abs(p.z), side = smooth(30, 80, az);
    if (p.x > lerp(-22, lerp(-60, -28, smooth(20, 85, p.y)), side) || p.y < -92 || az > 55 && len(p.x + 74, p.y + 32) < 45) continue;
    const d = n.clone().multiplyScalar(.75).add(V(-.45, p.y < -30 ? -.5 : .25, 0)).add(V(R(-1, 1), R(-1, 1), R(-1, 1)).multiplyScalar(.55)).normalize();
    wisps(lock(p, d, R(42, 64) * (p.x > -75 && side > .5 ? .6 : 1), R(8.5, 12), R(.7, 1.7)), 5, 24, .8);
  }
  for (let i = 0; i < 105; i++) {                                                     // poupa
    const a = i * 2.39996, r = Math.sqrt((i + .5) / 105), q = V(-60 + 42 * r * Math.cos(a), 92 + 10 * (1 - r), 44 * r * Math.sin(a));
    const d = V(-.12 + .42 * r * Math.cos(a), 1, .42 * r * Math.sin(a)).add(V(R(-1, 1), 0, R(-1, 1)).multiplyScalar(.16)).normalize();
    wisps(lock(q, d, R(88, 118) * (1 - .24 * r), R(9, 12), R(.2, .75)), 9, 24, .6);
  }
  locks.forEach(g => g.computeVertexNormals());                                      // pontas arredondadas
  put(mergeGeometries(locks), hairMat, head);
  const fz = put(mergeGeometries(fuzz), hairMat, head); fz.castShadow = fz.receiveShadow = false;

  /* ---------- camisola ---------- */
  const torso = new THREE.Group(); body.add(torso);
  const prof = [[0, 236], [48, 236], [60, 240], [70, 254], [73, 276], [69, 310], [61, 345], [51, 380], [41, 405], [31, 423], [27, 432]];
  const cx = y => lerp(-6, 24, clamp((y - 230) / 200));
  const skew = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { p.setZ(i, p.getZ(i) * .84); p.setX(i, p.getX(i) + cx(p.getY(i))); } g.computeVertexNormals(); return g; };
  const lathe = (pts, n = 72) => skew(new THREE.LatheGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))).getPoints(60).map(p => new THREE.Vector2(Math.max(p.x, .01), p.y)), n));
  put(lathe(prof), wool(56, 34), torso);
  put(lathe([[54, 224], [62, 226], [65, 233], [64, 243], [60, 248]]), wool(64, 1, ribDraw), torso);
  put(lathe([[24, 424], [31, 427], [32, 438], [30, 449], [25, 452], [20, 448]]), wool(30, 1, ribDraw), torso);
  const lint = [];
  for (let i = 0; i < 1050; i++) {
    const t = rand(), y = lerp(245, 430, t), a = R(0, 6.283); let k = 1; while (k < prof.length - 2 && prof[k + 1][1] < y) k++;
    const r = lerp(prof[k][0], prof[k + 1][0], clamp((y - prof[k][1]) / (prof[k + 1][1] - prof[k][1]))), n = V(Math.cos(a), 0, Math.sin(a)), p = V(cx(y) + n.x * r, y, n.z * r * .84), l = R(3, 8);
    const e = p.clone().addScaledVector(n, l).add(V(R(-3, 3), R(-4, 4), R(-3, 3)));
    lint.push(tube([p, p.clone().lerp(e, .5).add(V(0, 1, 0)), e], .28, 2, 3));
  }
  const lm = put(mergeGeometries(lint), new THREE.MeshBasicMaterial({ color: '#c98f74', transparent: true, opacity: .2 }), torso); lm.castShadow = false;

  /* ---------- mãos e braços ---------- */
  const handF = (x, y, z) => {                                                       // +x: dedos, z: palma
    let d = ellipsoid(x, y, z, 21, 0, 0, 24, 21, 12);
    d = smin(d, capsule(x, y, z, [-12, 0, 0], [8, 0, 0], 11, 12), 14);
    [[-16, 58, -24], [-5.5, 66, -8], [5.5, 65, 8], [15, 57, 23]].forEach(([a, l, b]) => { d = smin(d, capsule(x, y, z, [30, a, 0], [l, b, 5], 7.6, 7), 5); });
    return smin(d, capsule(x, y, z, [14, 14, 2], [30, 36, 9], 8.6, 7.4), 8);
  };
  const handG = sdfMesh(handF, [-30, -40, -20], [82, 52, 24], 2.6, (x) => tmp.copy(cSkin).lerp(cBlush, .5 * smooth(40, 70, x)));
  const sleeve = wool(18, 20), cuffM = wool(24, 1, ribDraw), cuffG = new THREE.LatheGeometry([[17, -13], [23, -12], [25, -4], [24, 6], [18, 9]].map(p => new THREE.Vector2(...p)), 32);
  const X = V(1, 0, 0), Y = V(0, 1, 0);
  // [ombro, cotovelo, pulso, direção dos dedos, normal da palma]: braço atrás e braço à frente
  const BACK = [V(10, 386, 22), V(-52, 330, 66), V(-112, 297, 66), V(-.42, -.9, .12), V(.75, -.25, .6)];
  const FRONT = [V(20, 386, 22), V(84, 352, 60), V(122, 404, 54), V(.62, .78, .1), V(-.45, .3, .85)];
  const arms = [1, -1].map(s => {
    const g = new THREE.Group(); g.scale.z = s; body.add(g);
    const pts = [0, 1, 2, 3].map(() => V(0, 0)), rf = t => lerp(27, 22, t) + 3 * Math.sin(t * Math.PI);
    pts.forEach((p, i) => p.set(i * 10, i, 0));
    const geo = tube(pts, rf, 26, 20), m = put(geo, s > 0 ? sleeve : sleeve.clone(), g); m.frustumCulled = false;
    if (s < 0) { rim(m.material, '#ffbf90', 3.6, 2.2); }
    const cap = put(ball, m.material, g); cap.scale.setScalar(27.5);
    const cuff = put(cuffG, cuffM, g), hand = put(handG, skin, g), mat = new THREE.Matrix4();
    return t => {
      const [sh, el, wr, fd, pn] = BACK.map((b, i) => b.clone().lerp(FRONT[i], t));
      const sag = Math.sin(t * Math.PI); el.y -= 26 * sag; wr.y -= 62 * sag; fd.y -= sag * .6;
      const dir = wr.clone().sub(el).normalize();
      pts[0].copy(sh); pts[1].copy(sh).lerp(el, .62).add(V(0, 5, 3)); pts[2].copy(el).lerp(wr, .32); pts[3].copy(wr);
      tube(pts, rf, 26, 20, geo);
      cap.position.copy(sh); cuff.position.copy(wr); cuff.quaternion.setFromUnitVectors(Y, dir);
      fd.normalize(); const y = pn.cross(fd).normalize(), z = fd.clone().cross(y);
      hand.position.copy(wr).addScaledVector(dir, 13); hand.quaternion.setFromRotationMatrix(mat.makeBasis(fd, y, z));
    };
  });

  /* ---------- pernas, meias e ténis ---------- */
  const cloth = wool(50, 60, knitDraw, '#4a4238');
  const pelvis = put(ball, cloth); pelvis.scale.set(57, 36, 47); pelvis.position.set(-6, 226, 0);
  const shortsG = new THREE.LatheGeometry([[0, 14], [28, 12], [37, 0], [39, -30], [41, -66], [40, -72], [35, -72], [30, -60]].map(p => new THREE.Vector2(...p)).reverse(), 40);
  const shinG = new THREE.CylinderGeometry(12, 11, 84, 20).translate(0, -34, 0);
  const sockG = new THREE.LatheGeometry([[15, -20], [17, 10], [17.5, 28], [20, 30], [20, 41], [17, 43], [11, 42]].map(p => new THREE.Vector2(...p)), 32);
  const sockM = wool(20, 1, ribDraw, '#e6d8d0'), rubber = flat('#e9ddd6', .55, .8), canvas = flat('#8c3428', .85, .8), dark = flat('#4c2a28', .7, .2), lace = flat('#f0e2d6', .8, .6);
  const foot2 = (x, z) => { const h = clamp((x - 36) / 72); return len(x - 36 - 72 * h, z) - lerp(33, 38, h); };
  const soleF = (x, y, z) => { const a = foot2(x, z) + 10, b = Math.abs(y - 18) - 8; return Math.min(Math.max(a, b), 0) + len(Math.max(a, 0), Math.max(b, 0)) - 10; };
  const capF = (x, y, z) => smax(ellipsoid(x, y, z, 104, 36, 0, 40, 35, 36), 80 - x - (y - 36) * .35, 5);
  const upF = (x, y, z) => {
    let d = smin(ellipsoid(x, y, z, 58, 40, 0, 52, 36, 32), capsule(x, y, z, [36, 48, 0], [32, 88, 0], 30, 25), 22);
    d = smax(d, y - 94, 4); return smax(d, -capsule(x, y, z, [32, 84, 0], [32, 120, 0], 19), 3);
  };
  const lo = [-6, -4, -44], hi = [152, 104, 44];
  const G = { sole: sdfMesh(soleF, lo, hi, 3.4), cap: sdfMesh(capF, lo, hi, 3.2), up: sdfMesh(upF, lo, hi, 3.2) };
  const line = y => { const p = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; let t = 60; const dx = Math.cos(a), dz = Math.sin(a); for (let k = 0; k < 30; k++) t -= foot2(72 + dx * t, dz * t); p.push(V(72 + dx * t, y, dz * t)); } return tube(p, 1.5, 96, 6); };
  const lacesG = [];
  [[48, 74], [60, 69], [71, 63]].forEach(([x, y], i) => { const p = []; for (let k = -5; k <= 5; k++) { const a = k / 5; p.push(V(x + 5 * a, y + 10 - 20 * a * a, a * 27)); } lacesG.push(tube(p, 3.2, 14, 7)); });
  for (const s of [1, -1]) lacesG.push(tube([V(50, 86, 0), V(56, 98, 14 * s), V(66, 92, 27 * s), V(60, 80, 20 * s), V(50, 84, 2)], 3, 20, 7));
  const laceG = mergeGeometries(lacesG), tongueG = sdfMesh((x, y, z) => smax(ellipsoid(x, y, z, 54, 90, 0, 12, 24, 21), -ellipsoid(x, y, z, 38, 92, 0, 18, 30, 18), 4), [30, 60, -28], [74, 122, 28], 3);

  const legs = [1, -1].map(s => {
    const z = s * 25, thigh = put(shortsG, cloth), shin = put(shinG, skinPlain), sock = put(sockG, sockM), shoe = new THREE.Group(); inner.add(shoe);
    inner.add(thigh, shin, sock);
    put(G.sole, rubber, shoe); put(G.cap, rubber, shoe); put(G.up, canvas, shoe); put(line(27), dark, shoe); put(laceG, lace, shoe); put(tongueG, canvas, shoe);
    return { z, thigh, shin, sock, shoe };
  });

  const HEEL = 60, STRIDE = 300, BALL = 104, ANK = [34, 88], L1 = 67, L2 = 69, DOWN = V(0, -1, 0);
  const footAt = p => {                                                              // p=0 calcanhar pousa, p=.5 ponta do pé larga o chão
    let x, a, lift = 0;
    if (p < .5) { x = HEEL - STRIDE * p * 2; a = p < .1 ? lerp(.4, 0, smooth(0, .1, p)) : -1.0 * smooth(.27, .5, p); }
    else { const t = (p - .5) * 2; x = HEEL - STRIDE + STRIDE * smooth(0, 1, t); a = lerp(-1.0, .4, smooth(.05, .85, t)); lift = 26 * Math.sin(t * Math.PI); }
    const c = Math.cos(a), n = Math.sin(a);
    if (a < 0) return { x: x + BALL * (1 - c), y: lift - BALL * n, a };
    return { x, y: lift, a };
  };

  let phase = 0, dir = 1, walking = false, stopping = false, turn = 0, x0 = 0, blink = 2.5;
  function pose(p, t) {
    const bob = 6 * Math.sin(p * Math.PI * 2) ** 2, br = Math.sin(t * 1.7);
    body.position.y = bob; torso.scale.set(1 + br * .006, 1, 1 + br * .01);
    neck.rotation.z = br * .012 + Math.sin(p * Math.PI * 4) * .03; neck.rotation.y = Math.sin(t * .6) * .03;
    legs.forEach((l, i) => {
      const f = footAt((p + i * .5) % 1), c = Math.cos(f.a), n = Math.sin(f.a), ax = f.x + ANK[0] * c - ANK[1] * n, ay = f.y + ANK[0] * n + ANK[1] * c;
      const hx = i ? lerp(-18, 6, .5 - .5 * Math.cos(p * Math.PI * 2)) : lerp(6, -18, .5 - .5 * Math.cos(p * Math.PI * 2)), hy = 216 + bob;
      const dx = ax - hx, dy = ay - hy, D = clamp(len(dx, dy), 10, L1 + L2 - .5), A = Math.atan2(dy, dx) + Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
      const kx = hx + Math.cos(A) * L1, ky = hy + Math.sin(A) * L1, u = V(kx - hx, ky - hy).normalize(), w = V(ax - kx, ay - ky).normalize();
      l.thigh.position.set(hx, hy, l.z); l.thigh.quaternion.setFromUnitVectors(DOWN, u);
      l.shin.position.set(kx, ky, l.z); l.shin.quaternion.setFromUnitVectors(DOWN, w);
      l.sock.position.set(ax, ay, l.z); l.sock.quaternion.setFromUnitVectors(DOWN, w);
      l.shoe.position.set(f.x, f.y, l.z); l.shoe.rotation.z = f.a;
    });
    const s = .5 - .5 * Math.cos(p * Math.PI * 2);
    arms[0](clamp(s + br * .012)); arms[1](clamp(1 - s + br * .012));
    root.updateMatrixWorld();
  }
  return {
    root, get walking() { return walking && !stopping; },
    toggle() { if (walking && !stopping) stopping = true; else { walking = true; stopping = false; } return !stopping; },
    home() { phase = 0; dir = 1; turn = 0; x0 = 0; walking = stopping = false; },
    update(dt, t) {
      if (walking) {
        const before = phase; phase += dt * .92;
        if (stopping && phase >= 1) { phase = 0; walking = stopping = false; }
        x0 += dir * (walking ? phase - before : 1 - before) * STRIDE * 2 * PX; phase %= 1;
        if (x0 > 1.5) dir = -1; if (x0 < -1.5) dir = 1;
      }
      turn += ((dir > 0 ? 0 : Math.PI) - turn) * (1 - Math.exp(-dt * 5));
      root.rotation.y = -turn;                                                       // vira-se de frente para a câmara
      root.position.x = x0; pose(phase, t);
      blink -= dt; const b = blink < .16 ? Math.abs(blink / .08 - 1) : 1; if (blink < 0) blink = R(2.2, 5.5);
      eyes.forEach(e => e.scale.y = Math.max(.06, b));
    }
  };
}
