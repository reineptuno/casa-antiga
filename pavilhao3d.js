/* ============================================================
   pavilhao3d.js — pavilhão de andaimes ao anoitecer, em three.js
   1 unidade = 1 metro. A esquina do pavilhão (+X,+Z) aponta à câmara:
   a face Z=+6 vê-se à esquerda, a face X=+6 à direita.
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls, Reflector, EffectComposer, RenderPass, UnrealBloomPass, OutputPass } from 'three-addons';

const $ = id => document.getElementById(id);
iniciar().catch(err => {
  console.warn('Cena 3D indisponível:', err);
  $('aviso').hidden = false;
  $('aviso').textContent = 'Este browser não conseguiu abrir a cena 3D (WebGL).';
});

async function iniciar() {
  const canvas = $('cena');
  const calmo = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 45, 170);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 600);
  const rnd = semente(47);

  /* ── Materiais e ajudantes ───────────────────────────────── */
  const mat = (color, roughness = 0.8, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const luz = (color, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(i) });
  const M = {
    tubo: mat(0x17181c, 0.45, 0.6), preto: mat(0x0c0c0e, 0.55), escuro: mat(0x26262a, 0.7),
    branco: mat(0xe9e4da), parede: mat(0xcfc6b8), laje: mat(0xb9b6b0), betao: mat(0x8e8d8c, 0.9),
    madeira: mat(0x9a7350), lampada: luz(0xffd9a0, 4), neon: luz(0xf4f8ff, 1.9),
    vidro: new THREE.MeshStandardMaterial({ color: 0xa9c4d8, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.3, depthWrite: false }),
  };
  const CUBO = new THREE.BoxGeometry(1, 1, 1);
  function malha(geo, m, pai = scene) {
    const o = new THREE.Mesh(geo, m);
    o.castShadow = o.receiveShadow = !m.isMeshBasicMaterial && !m.transparent;
    pai.add(o);
    return o;
  }
  // Caixa definida pelos limites em X, Y e Z
  function caixa(x0, x1, y0, y1, z0, z1, m, pai) {
    const o = malha(CUBO, m, pai);
    o.scale.set(x1 - x0, y1 - y0, z1 - z0);
    o.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return o;
  }

  // Todos os tubos do mesmo raio são desenhados de uma só vez
  const tubos = new Map();
  const tubo = (a, b, r = 0.05) => {
    if (!tubos.has(r)) tubos.set(r, []);
    tubos.get(r).push([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
  };
  function montarTubos() {
    const o = new THREE.Object3D(), cima = new THREE.Vector3(0, 1, 0);
    for (const [r, lista] of tubos) {
      const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(r, r, 1, 8), M.tubo, lista.length);
      lista.forEach(([a, b], i) => {
        o.position.lerpVectors(a, b, 0.5);
        o.scale.set(1, a.distanceTo(b), 1);
        o.quaternion.setFromUnitVectors(cima, b.clone().sub(a).normalize());
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.castShadow = true;
      scene.add(im);
    }
  }

  /* ── Andaimes ────────────────────────────────────────────── */
  const L = 6, BASE = 0.35, V = 3;
  const NIVEIS = [3.55, 6.2, 8.7, 11.2], TOPO = NIVEIS.at(-1);
  const linha = [-6, -3, 0, 3, 6];
  const juntas = [];
  for (const x of linha) for (const z of linha) {
    const borda = Math.abs(x) === L || Math.abs(z) === L;
    if (borda) {
      tubo([x, BASE, z], [x, TOPO + 0.15, z], x === L && z === L ? 0.085 : 0.06);
      for (let y = BASE + 0.5; y <= TOPO; y += 1) juntas.push([x, y, z]);
    }
    for (const y of NIVEIS) {
      const interior = y === TOPO;
      if (x < L && (Math.abs(z) === L || interior)) tubo([x, y, z], [x + V, y, z]);
      if (z < L && (Math.abs(x) === L || interior)) tubo([x, y, z], [x, y, z + V]);
    }
  }
  // Contraventamentos nas faces e na cobertura
  for (const s of [-1, 1]) {
    for (const [i, a] of [-6, -3, 0, 3].entries()) {
      const d = i % 2 ? [NIVEIS[2], TOPO] : [TOPO, NIVEIS[2]];
      tubo([a, d[0], s * L], [a + V, d[1], s * L], 0.04);
      tubo([s * L, d[1], a], [s * L, d[0], a + V], 0.04);
    }
    tubo([-6, NIVEIS[2], s * L], [-3, NIVEIS[0], s * L], 0.04);
    tubo([s * L, NIVEIS[2], -6], [s * L, NIVEIS[0], -3], 0.04);
    tubo([s * L, NIVEIS[0], -3], [s * L, BASE, -6], 0.04);
  }
  tubo([-6, TOPO, 0], [0, TOPO, 6], 0.04); tubo([0, TOPO, -6], [6, TOPO, 0], 0.04);
  tubo([3, TOPO, 6], [6, NIVEIS[1], 3], 0.04); tubo([0, TOPO, 0], [3, NIVEIS[1], -6], 0.04);
  // Guarda-corpos
  for (const y of [1.35, 0.85]) { tubo([3, y, 6], [6, y, 6], 0.035); tubo([6, y, 6], [6, y, 3], 0.035); }
  for (const y of [4.2, 4.7, 7.0, 7.5]) for (const a of [-6, -3]) tubo([6, y, a], [6, y, a + V], 0.035);
  {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 10), M.tubo, juntas.length);
    const m = new THREE.Matrix4();
    juntas.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(...p)));
    scene.add(im);
  }

  /* ── Edifício ────────────────────────────────────────────── */
  caixa(-6.5, 6.5, 0, BASE, -6.5, 6.5, M.laje);
  const P1 = 3.8, P2 = 6.9;                                   // cota dos dois pisos
  caixa(-1.6, 5.6, 3.3, P1, -5.5, 5.6, M.laje);
  caixa(-1.6, 5.6, 6.5, P2, -5.5, 5.6, M.laje);
  // rés-do-chão
  caixa(-1.6, -1.45, BASE, 3.3, -5.5, 5.0, M.branco);
  caixa(-1.6, 5.4, BASE, 3.3, -5.5, -5.35, M.branco);
  caixa(-0.3, 3.0, BASE, 3.0, 1.1, 1.25, M.branco);
  caixa(3.0, 3.15, BASE, 3.0, -2.6, 1.25, M.branco);
  // primeiro andar
  caixa(-1.6, -1.45, P1, 6.5, -5.5, 5.4, M.parede);
  caixa(-1.6, 5.4, P1, 6.5, -5.5, -5.35, M.parede);
  caixa(1.2, 1.35, P1, 6.5, -5.4, 0.5, M.parede);
  for (const [x, z] of [[5.3, 5.3], [-1.3, 5.3], [5.3, -5.2]]) caixa(x - 0.14, x + 0.14, BASE, 6.5, z - 0.14, z + 0.14, M.preto);
  caixa(-1.5, 5.4, P1, 6.5, 5.44, 5.47, M.vidro);
  caixa(5.44, 5.47, P1, 6.5, -5.4, 5.4, M.vidro);

  // Escadas: exterior à esquerda e interior para o terraço
  function escada(x0, x1, y0, y1, z0, z1) {
    const n = 16;
    for (let i = 0; i < n; i++) {
      const x = x0 + (x1 - x0) * i / n, w = (x1 - x0) / n, y = y0 + (y1 - y0) * (i + 1) / n;
      caixa(Math.min(x, x + w), Math.max(x, x + w), y - 0.07, y, z0, z1, M.escuro);
    }
    for (const z of [z0, z1]) {
      tubo([x0, y0, z], [x1, y1, z], 0.075);
      tubo([x0, y0 + 1, z], [x1, y1 + 1, z], 0.03);
      for (let i = 0; i <= 5; i++) {
        const x = x0 + (x1 - x0) * i / 5, y = y0 + (y1 - y0) * i / 5;
        tubo([x, y, z], [x, y + 1, z], 0.02);
      }
    }
  }
  escada(-5.7, -1.6, BASE, P1, 3.7, 5.1);
  // Hastes que seguram o letreiro
  for (const [x, z] of [[-6, 9.2], [-3, 8.1], [0, 7.0]]) for (const y of [3.55, 5.2]) tubo([x, y, 6], [x, y, z], 0.04);
  escada(-1.0, 2.6, P1, P2, 2.6, 3.7);

  // Guarda do terraço
  for (const h of [0.35, 0.7, 1.05]) {
    tubo([-1.5, P2 + h, 5.5], [5.5, P2 + h, 5.5], 0.02);
    tubo([5.5, P2 + h, 5.5], [5.5, P2 + h, -5.4], 0.02);
  }
  for (let i = 0; i <= 7; i++) {
    tubo([-1.5 + i, P2, 5.5], [-1.5 + i, P2 + 1.05, 5.5], 0.02);
    tubo([5.5, P2, 5.5 - i * 1.55], [5.5, P2 + 1.05, 5.5 - i * 1.55], 0.02);
  }

  /* ── Loja ────────────────────────────────────────────────── */
  const camisola = (() => {
    const s = new THREE.Shape([[-0.1, 0.36], [-0.24, 0.33], [-0.42, 0.1], [-0.3, 0.02], [-0.23, 0.1], [-0.24, -0.38], [0.24, -0.38],
      [0.23, 0.1], [0.3, 0.02], [0.42, 0.1], [0.24, 0.33], [0.1, 0.36], [0, 0.3]].map(p => new THREE.Vector2(...p)));
    return new THREE.ExtrudeGeometry(s, { depth: 0.05, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
  })();
  const tecido = mat(0xf4f2ee, 0.95);
  const pendurar = (x, y, z, ry = 0) => {
    const o = malha(camisola, tecido);
    o.position.set(x, y, z);
    o.rotation.y = ry;
  };
  tubo([-0.1, 2.75, 1.42], [2.8, 2.75, 1.42], 0.02);
  for (let i = 0; i < 4; i++) pendurar(0.3 + i * 0.72, 2.3, 1.38);
  for (let i = 0; i < 4; i++) pendurar(3.25, 2.3, 0.7 - i * 0.8, Math.PI / 2);
  for (let i = 0; i < 6; i++) pendurar(-1.38, P1 + 1.7, 4.6 - i * 0.8, Math.PI / 2);
  // Balcões, caixas empilhadas e plintos
  caixa(0.2, 2.2, BASE, BASE + 0.95, 2.9, 3.5, M.branco);
  caixa(3.9, 4.7, BASE, BASE + 0.8, 3.2, 4.0, M.branco);
  caixa(4.0, 4.6, BASE + 0.8, BASE + 1.0, 3.3, 3.9, M.vidro);
  for (let i = 0; i < 26; i++) {
    const c = i % 13, a = 0.28 + rnd() * 0.12, n = 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const [x, z] = i < 13 ? [-0.2 + c * 0.24, 1.75] : [3.6, 0.8 - c * 0.42];
      caixa(x - 0.11, x + 0.11, BASE + k * a, BASE + (k + 0.95) * a, z - 0.2, z + 0.2, k % 2 ? M.branco : M.parede);
    }
  }
  for (const z of [-3.6, -1.6]) caixa(4.2, 5.0, BASE, BASE + 0.9, z - 0.4, z + 0.4, M.branco);
  // Mesas e cadeiras
  function mesa(x, y, z) {
    caixa(x - 0.4, x + 0.4, y + 0.72, y + 0.76, z - 0.4, z + 0.4, M.preto);
    tubo([x, y, z], [x, y + 0.72, z], 0.03);
    for (const s of [-1, 1]) {
      caixa(x + s * 0.8 - 0.22, x + s * 0.8 + 0.22, y + 0.42, y + 0.47, z - 0.22, z + 0.22, M.madeira);
      caixa(x + s * 1.0 - 0.03, x + s * 1.0 + 0.03, y + 0.47, y + 0.95, z - 0.22, z + 0.22, M.madeira);
      for (const p of [-1, 1]) tubo([x + s * 0.8 + p * 0.18, y, z], [x + s * 0.8 + p * 0.18, y + 0.42, z], 0.018);
    }
  }
  mesa(1.0, P2, 4.4); mesa(4.0, P2, 2.6); mesa(3.6, P2, -1.2); mesa(3.8, P1, -2.6);

  // Lâmpadas penduradas e focos
  const bolas = [];
  for (const [y, n] of [[3.05, 5], [6.2, 5]])
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) bolas.push([-0.7 + i * 1.4, y, 4.9 - j * 2.3]);
  for (let i = 0; i < 6; i++) bolas.push([-1 + i * 1.3, 8.45, 5.9], [5.9, 8.45, 5 - i * 1.9]);
  {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 8), M.lampada, bolas.length);
    const m = new THREE.Matrix4();
    bolas.forEach((p, i) => im.setMatrixAt(i, m.makeTranslation(...p)));
    scene.add(im);
  }
  [[1.6, 2.6, 4.2, 8], [4.6, 2.6, 1.6, 7], [4.5, 2.6, -3.2, 8], [2.0, 5.7, 4.6, 6], [4.2, 5.7, -0.5, 7], [3, 9.2, 3, 9]]
    .forEach(([x, y, z, i]) => {
      const l = new THREE.PointLight(0xffc888, i, 11, 1.7);
      l.position.set(x, y, z);
      scene.add(l);
    });

  /* ── Pessoas ─────────────────────────────────────────────── */
  const G = {
    tronco: new THREE.CapsuleGeometry(0.17, 0.32, 4, 12), cabeca: new THREE.SphereGeometry(0.11, 16, 12),
    cabelo: new THREE.SphereGeometry(0.122, 16, 10, 0, 7, 0, 1.75),
    perna: new THREE.CapsuleGeometry(0.075, 0.68, 4, 8).translate(0, -0.4, 0),
    braco: new THREE.CapsuleGeometry(0.048, 0.48, 4, 8).translate(0, -0.27, 0),
  };
  const roupa = [0xf1efea, 0xf1efea, 0x1b1c20, 0x3d5570, 0xd8c9ae].map(c => mat(c, 0.95));
  const calcas = [0x17181b, 0x2b3140, 0x5a4a3a].map(c => mat(c, 0.95));
  const peles = [0xe0ac86, 0xb87f58, 0x7b4e33].map(c => mat(c, 0.7));
  const cabelos = [0x17110e, 0x3a2416, 0x6b4a2a].map(c => mat(c, 0.9));
  const um = l => l[Math.floor(rnd() * l.length)];
  function pessoa(x, y, z, ry) {
    const p = new THREE.Group(), pele = um(peles), cal = um(calcas);
    const por = (g, m, px, py) => { const o = malha(g, m, p); o.position.set(px, py, 0); return o; };
    por(G.tronco, um(roupa), 0, 1.17).scale.set(1.1, 1, 0.7);
    por(G.cabeca, pele, 0, 1.63).scale.y = 1.15;
    por(G.cabelo, um(cabelos), 0, 1.65).rotation.x = -0.35;
    const pernas = [por(G.perna, cal, -0.09, 0.88), por(G.perna, cal, 0.095, 0.88)];
    const bracos = [por(G.braco, pele, -0.215, 1.4), por(G.braco, pele, 0.215, 1.4)];
    bracos.forEach((b, i) => { b.rotation.z = i ? 0.07 : -0.07; b.rotation.x = -rnd() * 0.7; });
    p.position.set(x, y, z);
    p.rotation.y = ry;
    p.scale.setScalar(0.94 + rnd() * 0.12);
    scene.add(p);
    return { p, pernas, bracos, f: rnd() * 6 };
  }
  const parados = [
    [0.7, BASE, 4.3, 3.0], [2.7, BASE, 3.2, -1.6], [4.0, BASE, 4.9, 2.6], [5.0, BASE, 2.4, -0.4], [4.4, BASE, 1.2, 0.6], [4.6, BASE, -0.4, 2],
    [4.9, BASE, -4.4, 0.5], [2.4, P1, 4.7, 0.6], [3.2, P1, 4.6, -0.8], [4.8, P1, 2.6, 1.6], [4.9, P1, 1.7, 1.2], [4.7, P1, -0.6, 2.4], [5.0, P1, -3.8, 1.4],
    [4.9, P2, 4.9, 0.8], [2.2, P2, 4.7, -1.2], [4.8, P2, 0.8, 1.9],
  ].map(a => pessoa(...a));
  const caminhantes = [[9.4, 0.25, 0], [9.9, 0.25, 0.06], [12.5, -0.2, 2.6], [14, 0.17, 4.1]]
    .map(([r, v, a]) => ({ ...pessoa(0, 0, 0, 0), r, v, a }));

  /* ── Abelha de luzes (desenho original) ──────────────────── */
  const abelha = new THREE.Group();
  abelha.position.set(7.1, 0.45, -1.7);
  abelha.rotation.y = 1.08;
  scene.add(abelha);
  // [x, y, meio-eixo x, meio-eixo y, inclinação, profundidade]
  const ASAS = [[-1.85, 4.15, 0.95, 1.5, 0.62, -0.25], [1.85, 4.15, 0.95, 1.5, -0.62, -0.25],
    [-1.55, 2.2, 0.72, 1.05, -0.75, -0.2], [1.55, 2.2, 0.72, 1.05, 0.75, -0.2]];
  const CORPO = [0, 2.45, 1.08, 1.85, 0, 0], CABECA = [0, 5.2, 1.28, 1.12, 0, 0.06];
  const paineis = [];
  function almofada([x, y, a, b, ang, z], textura, forca) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.z = ang;
    abelha.add(g);
    const s = new THREE.Shape().absellipse(0, 0, a, b, 0, Math.PI * 2);
    malha(new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 4, curveSegments: 40 }), M.preto, g);
    const m = new THREE.MeshBasicMaterial({ map: textura });
    const face = malha(new THREE.CircleGeometry(1, 72), m, g);
    face.scale.set(a - 0.08, b - 0.08, 1);
    face.position.z = 0.29;
    paineis.push({ m, forca, f: paineis.length });
    return g;
  }
  const texAsa = painelLuzes('#cfc9bb', ['#ffffff', '#fff6df', '#f2ecdc'], rnd);
  const asas = ASAS.map(a => almofada(a, texAsa, 1.5));
  const AMARELOS = ['#ffc928', '#ffb400', '#ffdf66', '#ee9c00'];
  almofada(CORPO, painelLuzes('#c07a00', AMARELOS, rnd, (g, n) => {
    g.fillStyle = '#0b0a08';
    for (const y of [0.02, 0.35, 0.67]) {                   // riscas ligeiramente curvas
      g.beginPath();
      g.moveTo(0, y * n); g.quadraticCurveTo(n / 2, (y + 0.07) * n, n, y * n);
      g.lineTo(n, (y + 0.15) * n); g.quadraticCurveTo(n / 2, (y + 0.22) * n, 0, (y + 0.15) * n);
      g.fill();
    }
  }), 1.6);
  almofada(CABECA, painelLuzes('#c07a00', AMARELOS, rnd, (g, n) => {
    g.fillStyle = '#ff8f6b';                                // faces rosadas
    for (const x of [0.2, 0.8]) { g.beginPath(); g.ellipse(x * n, 0.6 * n, 0.075 * n, 0.06 * n, 0, 0, 7); g.fill(); }
    g.strokeStyle = '#0b0a08';
    g.lineCap = 'round';
    g.lineWidth = 0.045 * n;                                // olhos fechados e sorriso
    for (const x of [0.32, 0.68]) { g.beginPath(); g.arc(x * n, 0.49 * n, 0.085 * n, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    g.beginPath(); g.arc(0.5 * n, 0.6 * n, 0.12 * n, 0.35, Math.PI - 0.35); g.stroke();
  }), 1.6);
  const ferrao = malha(new THREE.ConeGeometry(0.2, 0.55, 20), M.preto, abelha);
  ferrao.position.set(0, 0.35, 0.1);
  ferrao.rotation.x = Math.PI;
  for (const s of [-1, 1]) {
    const c = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 0.45, 6.1, 0.15), new THREE.Vector3(s * 0.5, 6.9, 0.15), new THREE.Vector3(s * 1.0, 7.25, 0.15));
    malha(new THREE.TubeGeometry(c, 20, 0.09, 10), M.preto, abelha);
    almofada([s * 1.05, 7.35, 0.3, 0.3, 0, 0], texAsa, 1.9);
  }
  // Suportes que prendem a abelha ao andaime e ao chão
  for (const y of [2.2, 5.2]) tubo([7.0, y, -1.7], [6, y, -2.6], 0.045);
  const brilho = new THREE.PointLight(0xffc24a, 60, 22, 1.8);
  brilho.position.set(9.6, 2.6, -0.4);
  scene.add(brilho);

  // A mesma abelha em contorno de néon, junto à esquina
  const neon = new THREE.Group();
  neon.position.set(5.75, 1.0, 2.5);
  neon.rotation.y = Math.PI / 2 - 0.15;
  neon.scale.setScalar(0.82);
  scene.add(neon);
  for (const [x, y, a, b, ang] of [...ASAS, CORPO, CABECA]) {
    const c = new THREE.EllipseCurve(0, 0, a, b, 0, Math.PI * 2, false, ang).getPoints(72).map(p => new THREE.Vector3(p.x + x, p.y + y, 0));
    // absarc roda em torno da origem local, por isso o centro soma-se no fim
    malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.slice(0, -1), true), 96, 0.026, 6, true), M.neon, neon);
  }

  /* ── Letreiro editável ───────────────────────────────────── */
  await Promise.race([document.fonts.load('200px "Titan One"'), new Promise(r => setTimeout(r, 4000))]).catch(() => {});
  const letreiro = new THREE.Group();
  letreiro.position.set(-1.4, 4.2, 7.8);
  letreiro.rotation.order = 'YXZ';
  letreiro.rotation.y = 0.36;                               // ligeiramente virado para a esquina
  letreiro.rotation.z = 0.05;
  scene.add(letreiro);
  const placa = malha(new THREE.PlaneGeometry(1.9, 0.95), new THREE.MeshBasicMaterial({ side: THREE.FrontSide }));
  placa.position.set(6.13, 12.0, -5.0);
  placa.rotation.y = Math.PI / 2;
  caixa(5.96, 6.1, 11.45, 12.55, -6.0, -4.0, M.preto);
  tubo([6, TOPO, -6], [6, 12.4, -6], 0.05);

  function escrever(texto) {
    letreiro.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map.dispose(); o.material.dispose(); } });
    letreiro.clear();
    placa.material.map?.dispose();
    placa.material.map = texturaPlaca(texto);
    placa.material.needsUpdate = true;
    if (!texto) return;
    const linhas = texto.split(/\s+/);
    const meio = linhas.length > 2 ? Math.ceil(linhas.length / 2) : 1;
    const dados = linhas.length > 1 ? [linhas.slice(0, meio).join(' '), linhas.slice(meio).join(' ')] : linhas;
    const medida = medirLetras(dados);
    const esc = Math.min(8.8 / medida.w, 4.6 / medida.h);
    const geo = new THREE.PlaneGeometry(medida.w * esc, medida.h * esc);
    const fatia = (grossura, cor, z, forca = 1) => {
      const m = new THREE.MeshBasicMaterial({ map: desenharLetras(medida, grossura, cor), alphaTest: 0.5, side: THREE.DoubleSide });
      m.color.setScalar(forca);
      const o = new THREE.Mesh(geo, m);
      o.position.z = z;
      letreiro.add(o);
      return m;
    };
    fatia(38, '#ffffff', 0, 1.9);                           // contorno de luz por trás
    // Fatias empilhadas: dão volume a qualquer letra, com a borda arredondada
    const corpo = fatia(24, '#08080a', 0.03);
    for (let i = 1; i < 10; i++) {
      const o = new THREE.Mesh(geo, corpo);
      o.position.z = 0.03 + i * 0.024;
      letreiro.add(o);
    }
    fatia(22, '#ffffff', 0.27, 1.15);                        // fio de luz à volta de cada letra
    fatia(13, '#0b0b0e', 0.285);
  }

  /* ── Recinto à volta ─────────────────────────────────────── */
  caixa(-24, -8, 0, 2.9, -8, -3, M.betao);
  caixa(-14, -7.2, 0, 2.6, 0.5, 1.0, M.laje);
  caixa(-24, -8, 2.9, 3.2, -8.2, -2.8, mat(0x8a3350));
  const amarelo = mat(0xb08a22);
  caixa(8, 40, 0, 3.2, -19, -18, amarelo);
  caixa(8, 40, 3.2, 3.6, -19.2, -17.8, mat(0x9b3154));
  for (const [x0, x1, y0, y1] of [[-0.6, 1.2, BASE - 0.35, 0.18], [-4.4, -2.0, 0, 0.18]]) caixa(x0 - 3, x1 - 3, y0, y1, 6.9, 7.5, M.preto);
  // Palco distante com focos laranja
  const focos = [];
  function trelica(x0, x1, y, z) {
    for (const d of [0, 0.7]) { tubo([x0, y + d, z], [x1, y + d, z], 0.06); }
    for (let x = x0; x < x1 - 0.01; x += 1) tubo([x, y, z], [x + 1, y + 0.7, z], 0.035);
    for (const x of [x0, x1]) for (const d of [0, 0.6]) tubo([x + d, 0, z], [x + d, y + 0.7, z], 0.06);
  }
  trelica(-34, -22, 7.6, 2); trelica(-34, -22, 7.6, -5); trelica(20, 27, 9, -34);
  for (let i = 0; i < 9; i++) focos.push([-33.4 + i * 1.35, 7.4, 2.2], [-33.4 + i * 1.35, 7.4, -4.8]);
  const mFoco = luz(0xff7a2a, 6), gFoco = new THREE.SphereGeometry(0.24, 12, 8);
  for (const p of focos) malha(gFoco, mFoco).position.set(...p);
  const laranja = new THREE.PointLight(0xff6a22, 160, 26, 1.7);
  laranja.position.set(-24, 5.5, 6);
  scene.add(laranja);
  montarTubos();

  /* ── Chão molhado: betão iluminado + reflexo desfocado ───── */
  const chao = malha(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: texturaBetao(rnd), roughness: 0.75 }));
  chao.rotation.x = -Math.PI / 2;
  chao.castShadow = false;
  const reflexo = new Reflector(new THREE.PlaneGeometry(90, 90), {
    textureWidth: 1024, textureHeight: 1024, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'ChaoMolhado',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `
        uniform mat4 textureMatrix; varying vec4 vP; varying vec3 vM;
        void main(){ vP = textureMatrix * vec4(position,1.); vM = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `
        uniform sampler2D tDiffuse; varying vec4 vP; varying vec3 vM;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float r(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){
          vec2 uv = vP.xy/vP.w;
          float mancha = r(vM.xz*.35)*.6 + r(vM.xz*1.3)*.4;
          uv.x += (r(vM.xz*4.)-.5)*.0025;
          float raio = mix(.012,.05,mancha);
          vec3 c = vec3(0.); float t = 0.;
          for(int i=0;i<14;i++){                         // desfoque sobretudo vertical, como no chão real
            float k = (float(i)+h(gl_FragCoord.xy))/14.-.5, p = 1.-abs(k)*1.6;
            c += min(texture2D(tDiffuse, uv+vec2(k*raio*.18,k*raio*2.)).rgb, vec3(3.))*p; t += p;
          }
          vec3 v = normalize(cameraPosition-vM);
          float fres = .1 + .6*pow(1.-max(v.y,0.),4.);
          float longe = 1.-smoothstep(22.,44.,length(vM.xz));
          gl_FragColor = vec4(c/t*fres*mix(1.,.45,mancha)*longe, 1.);
        }`,
    },
  });
  reflexo.material.transparent = true;
  reflexo.material.blending = THREE.AdditiveBlending;
  reflexo.material.depthWrite = false;
  reflexo.rotation.x = -Math.PI / 2;
  reflexo.position.y = 0.012;
  scene.add(reflexo);

  /* ── Céu e luz do dia ────────────────────────────────────── */
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { alto: { value: new THREE.Color() }, meio: { value: new THREE.Color() }, baixo: { value: new THREE.Color() }, noite: { value: 0 } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform vec3 alto, meio, baixo; uniform float noite; varying vec3 d;
      float h(vec3 p){ return fract(sin(dot(p,vec3(12.98,78.23,37.71)))*43758.5453); }
      void main(){
        vec3 n = normalize(d); float y = max(n.y,0.);
        float sol = .5+.5*dot(normalize(n.xz+1e-5), normalize(vec2(-1.,-.25)));
        vec3 c = mix(mix(meio,baixo,.35+.65*sol*sol), meio, smoothstep(0.,.17,y));
        c = mix(c, alto, smoothstep(.08,.62,y));
        vec3 q = n*190.; float e = h(floor(q));
        c += step(.9985,e)*smoothstep(.45,.0,length(fract(q)-.5))*noite*smoothstep(.1,.4,y)*1.2;
        gl_FragColor = vec4(c,1.);
      }`,
  }));
  ceu.renderOrder = -1;
  scene.add(ceu);
  const abobada = new THREE.HemisphereLight(0xffffff, 0x6a6058, 1);
  const sol = new THREE.DirectionalLight(0xffc7a0, 1);
  sol.position.set(-16, 13, 12);
  sol.castShadow = true;
  sol.shadow.mapSize.set(2048, 2048);
  sol.shadow.normalBias = 0.05;
  Object.assign(sol.shadow.camera, { left: -15, right: 15, top: 15, bottom: -12, near: 1, far: 50 });
  scene.add(abobada, sol);

  // 0 = pôr-do-sol, 1 = noite cerrada
  const CORES = { alto: ['#2f72bd', '#050a1c'], meio: ['#a9bfdc', '#101a38'], baixo: ['#f0a789', '#2c2440'] };
  const c1 = new THREE.Color(), c2 = new THREE.Color();
  function anoitecer(t) {
    for (const k in CORES) ceu.material.uniforms[k].value.copy(c1.set(CORES[k][0])).lerp(c2.set(CORES[k][1]), t);
    ceu.material.uniforms.noite.value = t;
    scene.fog.color.copy(ceu.material.uniforms.meio.value).lerp(ceu.material.uniforms.baixo.value, 0.5);
    abobada.color.copy(ceu.material.uniforms.meio.value).lerp(c1.set('#ffffff'), 0.25);
    abobada.intensity = THREE.MathUtils.lerp(1.5, 0.4, t);
    sol.intensity = THREE.MathUtils.lerp(1.5, 0.04, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(0.88, 1.02, t);
  }

  /* ── Câmara, controlos e pós-produção ────────────────────── */
  const ctrl = new OrbitControls(camera, canvas);
  Object.assign(ctrl, { enableDamping: true, dampingFactor: 0.12, enablePan: false, minDistance: 11, maxDistance: 38, minPolarAngle: 0.7, maxPolarAngle: 1.62, rotateSpeed: 0.6 });
  const INICIO = new THREE.Vector3(18.6, 2.0, 18.6);
  function repor() {
    ctrl.target.set(0.2, 5.0, -0.2);
    camera.position.copy(INICIO);
    ctrl.update();
  }
  repor();
  canvas.addEventListener('keydown', e => {
    const d = { ArrowLeft: -0.12, ArrowRight: 0.12 }[e.key];
    if (!d) return;
    e.preventDefault();
    camera.position.sub(ctrl.target).applyAxisAngle(camera.up, d).add(ctrl.target);
  });

  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.24, 0.45, 1.0);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let maxDpr = 1.75;
  function ajustar() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // Em ecrãs estreitos abre-se a lente, para caber o pavilhão todo
    const graus = THREE.MathUtils.radToDeg(2 * Math.atan(0.45 / camera.aspect));
    camera.fov = THREE.MathUtils.clamp(graus, 45, 82);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', ajustar);
  ajustar();

  /* ── Painel (as escolhas ficam guardadas neste browser) ──── */
  const guardado = (() => { try { return JSON.parse(localStorage.getItem('pavilhao')) || {}; } catch { return {}; } })();
  if (typeof guardado.texto === 'string') $('texto').value = guardado.texto;
  if (guardado.hora != null) $('hora').value = guardado.hora;
  const guardar = () => { try { localStorage.setItem('pavilhao', JSON.stringify({ texto: $('texto').value, hora: $('hora').value })); } catch { /* sem armazenamento */ } };
  let espera;
  $('texto').addEventListener('input', () => {
    clearTimeout(espera);
    espera = setTimeout(() => { escrever($('texto').value.trim()); guardar(); }, 180);
  });
  $('hora').addEventListener('input', () => { anoitecer(+$('hora').value); guardar(); });
  $('repor').addEventListener('click', repor);
  $('controlos').addEventListener('submit', e => e.preventDefault());
  escrever($('texto').value.trim());
  anoitecer(+$('hora').value);

  /* ── Animação ────────────────────────────────────────────── */
  let primeiro = true, passado = 0, antes = 0, media = 16;
  renderer.setAnimationLoop(agora => {
    if (!calmo.matches) passado += Math.min((agora - antes) / 1000, 0.1);
    // Se o aparelho não acompanhar, baixa-se a resolução por degraus
    if (antes && agora - antes < 500) media += (agora - antes - media) * 0.03;
    if (media > 30 && maxDpr > 0.8) { maxDpr = Math.min(maxDpr, devicePixelRatio || 1) * 0.8; media = 16; ajustar(); }
    antes = agora;
    const t = passado;
    for (const { m, forca, f } of paineis) m.color.setScalar(forca * (1 + Math.sin(t * 2.1 + f * 1.3) * 0.05));
    asas.forEach((g, i) => { g.rotation.y = (i % 2 ? -1 : 1) * Math.sin(t * 1.6 + (i > 1 ? 0.6 : 0)) * 0.07; });
    for (const { p, f } of parados) p.rotation.z = Math.sin(t * 0.9 + f) * 0.012;
    for (const c of caminhantes) {
      const a = c.a + t * c.v * 0.4, passo = Math.sin(t * 5.5 + c.f) * 0.42;
      c.p.position.set(Math.cos(a) * c.r, 0, Math.sin(a) * c.r);
      c.p.rotation.y = -a + (c.v > 0 ? 0 : Math.PI);
      c.pernas[0].rotation.x = passo; c.pernas[1].rotation.x = -passo;
      c.bracos[0].rotation.x = -passo * 0.7; c.bracos[1].rotation.x = passo * 0.7;
    }
    ctrl.update();
    camera.position.y = Math.max(camera.position.y, 0.6);
    composer.render();
    if (primeiro) {
      primeiro = false;
      $('aviso').hidden = true;
      $('aviso').style.display = 'none';
      $('controlos').hidden = false;
    }
  });
}

/* ============================================================
   Texturas desenhadas em canvas
   ============================================================ */
function semente(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function tela(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
function textura(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Painel coberto de fiadas de luzinhas, com um desenho opcional por cima
function painelLuzes(fundo, cores, rnd, desenho) {
  const n = 768, [c, g] = tela(n, n);
  g.fillStyle = fundo;
  g.fillRect(0, 0, n, n);
  g.lineCap = 'round';
  for (let y = 6; y < n; y += 9) for (let x = rnd() * 12; x < n; x += 9 + rnd() * 9) {
    g.strokeStyle = cores[Math.floor(rnd() * cores.length)];
    g.lineWidth = 3 + rnd() * 4;
    g.beginPath(); g.moveTo(x, y + rnd() * 5); g.lineTo(x + 3 + rnd() * 9, y + rnd() * 7); g.stroke();
  }
  desenho?.(g, n);
  return textura(c);
}

const FONTE = '200px "Titan One", "Arial Black", sans-serif';
function medirLetras(linhas) {
  const [, g] = tela(4, 4);
  g.font = FONTE;
  g.letterSpacing = '34px';
  const larg = linhas.map(l => g.measureText(l).width);
  // cada linha: texto e avanço horizontal, a segunda descaída para a direita
  const desvio = linhas.length > 1 ? 110 : 0;
  return { linhas, desvio, w: Math.max(larg[0], (larg[1] || 0) + desvio) + 130, h: linhas.length * 205 + 110 };
}
function desenharLetras({ linhas, desvio, w, h }, grossura, cor) {
  const k = Math.min(1.25, 2048 / w), [c, g] = tela(Math.ceil(w * k), Math.ceil(h * k));
  g.setTransform(k, 0, -0.14 * k, k, h * 0.14 * k * 0.8, 0);  // letra inclinada
  g.font = FONTE;
  g.letterSpacing = '34px';
  g.lineJoin = 'round';
  g.lineWidth = grossura;
  g.strokeStyle = g.fillStyle = cor;
  linhas.forEach((l, i) => {
    const x = 50 + i * desvio, y = 200 + i * 205;
    g.strokeText(l, x, y);
    g.fillText(l, x, y);
  });
  return textura(c);
}
function texturaPlaca(texto) {
  const [c, g] = tela(512, 256);
  g.fillStyle = '#0c0c0e';
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '500 92px Inter, sans-serif';
  g.fillText(texto, 256, 132, 440);
  return textura(c);
}
function texturaBetao(rnd) {
  const n = 1024, [c, g] = tela(n, n);
  g.fillStyle = '#8b8987';
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 500; i++) {
    const x = rnd() * n, y = rnd() * n, r = 20 + rnd() * 110, e = rnd() < 0.5 ? '40,38,40' : '190,186,180';
    for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) {
      if (x + dx < -r || x + dx > n + r || y + dy < -r || y + dy > n + r) continue;
      const f = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      f.addColorStop(0, `rgba(${e},.09)`); f.addColorStop(1, `rgba(${e},0)`);
      g.fillStyle = f;
      g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  g.strokeStyle = 'rgba(40,38,38,.35)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, n, n);                                  // juntas de dilatação
  const t = textura(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(50, 50);
  return t;
}
