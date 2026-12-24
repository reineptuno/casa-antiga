/* ============================================================
   CASA ANTIGA — relogio3d.js
   Relógio de pêndulo em three.js, modelado por código.
   Medidas: 1 unidade ≈ 25 cm. A frente do relógio aponta para +Z.
   ============================================================ */
import * as THREE from 'three';

const stage = document.getElementById('relogioStage');
if (stage) iniciar().catch(err => console.warn('Relógio 3D indisponível:', err));

async function iniciar() {
  const canvas   = stage.querySelector('canvas');
  const elHora   = document.getElementById('relogioHora');
  const elLua    = document.getElementById('relogioLua');
  const btnPorta = document.getElementById('relogioPorta');
  const btnZoom  = document.getElementById('relogioZoom');
  const btnSom   = document.getElementById('relogioSom');
  const calmo    = matchMedia('(prefers-reduced-motion: reduce)');

  // Se não houver WebGL isto lança erro e a fotografia fica visível
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.5, 80);

  /* ── Luz ─────────────────────────────────────────────────── */
  scene.environment = criarAmbiente(renderer);
  scene.environmentIntensity = 0.75;

  const janela = new THREE.DirectionalLight(0xffecd0, 3.2);
  janela.position.set(-5, 14, 10);
  janela.target.position.set(0, 4, 0);
  janela.castShadow = true;
  janela.shadow.mapSize.set(2048, 2048);
  janela.shadow.bias = -0.0004;
  janela.shadow.normalBias = 0.025;
  Object.assign(janela.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 34 });
  scene.add(janela, janela.target);

  /* ── Materiais ───────────────────────────────────────────── */
  await Promise.allSettled([
    document.fonts.load('500 80px "Cormorant Garamond"'),
    document.fonts.load('italic 400 60px "Cormorant Garamond"'),
  ]);

  const veio = texturaMadeira();
  const M = {
    madeira: new THREE.MeshPhysicalMaterial({
      map: veio, color: 0xb59a8e, bumpMap: veio, bumpScale: 0.35, roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.28,
    }),
    talha:  new THREE.MeshStandardMaterial({ color: 0x5a2616, roughness: 0.42 }),
    fundo:  new THREE.MeshStandardMaterial({ map: veio, color: 0x9a8078, roughness: 0.75 }),
    latao:  new THREE.MeshStandardMaterial({ color: 0xd0a04a, metalness: 1, roughness: 0.27 }),
    lataoEscuro: new THREE.MeshStandardMaterial({ color: 0x9a7030, metalness: 1, roughness: 0.48 }),
    aco:    new THREE.MeshStandardMaterial({ color: 0x14141c, metalness: 0.7, roughness: 0.35 }),
    vidro:  new THREE.MeshPhysicalMaterial({
      color: 0xffffff, transparent: true, opacity: 0.09, roughness: 0.03, depthWrite: false, side: THREE.DoubleSide,
    }),
  };

  /* ── Montagem ────────────────────────────────────────────── */
  const relogio = new THREE.Group();
  scene.add(relogio);

  function peca(geo, mat, pai = relogio, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = mat !== M.vidro;
    m.receiveShadow = mat !== M.vidro;
    pai.add(m);
    return m;
  }
  // Paralelepípedo de madeira dado pelos seus limites
  function tabua(x0, x1, y0, y1, z0, z1, mat = M.madeira, pai = relogio) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return peca(uvMundo(g), mat, pai);
  }

  const HW = 1.5, HD = 0.9;             // meia largura e meia profundidade da caixa
  const DIAL_Y = 5.43, ARCO_Y = 6.21;   // centros do mostrador e do arco lunar

  // Base: pés e molduras
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const g = new THREE.BoxGeometry(0.62, 0.17, 0.5);
    peca(uvMundo(g, true), M.madeira, relogio, sx * 1.52, 0.085, sz * 0.94);
  }
  peca(moldura([
    [0.36, 0.16], [0.36, 0.5], [0.32, 0.54], [0.3, 0.56], [0.3, 0.62],
    ...curva(0.3, 0.62, 0.12, 0.86, 10, 'concava'),
    [0.12, 0.9], [0.15, 0.93], [0.15, 0.98], [0.1, 1.03], [0, 1.03],
  ]), M.madeira);

  // Caixa: costas, chão, tecto e painéis laterais
  tabua(-HW, HW, 1.0, 7.2, -HD, -HD + 0.1, M.fundo);
  tabua(-HW, HW, 1.0, 1.12, -HD, 0.76);
  tabua(-HW, HW, 7.08, 7.2, -HD, 0.88);
  tabua(-1.4, 1.4, 4.42, 7.1, 0.46, 0.52, M.fundo); // painel atrás do mostrador

  for (const s of [-1, 1]) {
    const lado = new THREE.Shape();
    rect(lado, -HD, 1.0, 0.78, 7.2);
    lado.holes.push(rect(new THREE.Path(), -0.58, 1.5, 0.46, 4.35));
    lado.holes.push(rect(new THREE.Path(), -0.58, 4.75, 0.46, 6.85));
    const g = new THREE.ExtrudeGeometry(lado, { depth: 0.1, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
    g.rotateY(-Math.PI / 2);                      // (x,y,z) → (-z,y,x)
    g.translate(s > 0 ? HW - 0.02 : -HW + 0.12, 0, 0);
    peca(uvMundo(g), M.madeira);
    // vidro em baixo, almofada entalhada em cima
    const v = peca(new THREE.PlaneGeometry(1.04, 2.85), M.vidro, relogio, s * (HW - 0.07), 2.925, -0.06);
    v.rotation.y = s * Math.PI / 2;
    tabua(s * (HW - 0.07) - 0.02, s * (HW - 0.07) + 0.02, 4.7, 6.9, -0.6, 0.48);
    const florao = new THREE.Group();
    florao.position.set(s * (HW - 0.045), 5.8, -0.06);
    florao.rotation.y = s * Math.PI / 2;
    relogio.add(florao);
    folhas(florao, 0, 0.12, 7, 0.62, Math.PI / 2, 2.2);
    folhas(florao, 0, -0.12, 7, 0.62, -Math.PI / 2, 2.2);
    folhas(florao, 0, 0, 10, 0.2, 0, Math.PI * 1.8, 0.05);
  }

  // Ilhargas da frente com colunas caneladas
  for (const s of [-1, 1]) {
    tabua(s > 0 ? 1.1 : -HW, s > 0 ? HW : -1.1, 1.0, 7.2, 0.62, 0.76);
    tabua(s > 0 ? 1.14 : -HW, s > 0 ? HW : -1.14, 1.0, 1.42, 0.7, 0.98);
    tabua(s > 0 ? 1.14 : -HW, s > 0 ? HW : -1.14, 6.42, 7.2, 0.7, 0.98);
    const col = new THREE.Group();
    col.position.set(s * 1.32, 0, 0.84);
    relogio.add(col);
    const fuste = peca(uvMundo(canelado(0.125, 3.75, 12)), M.madeira, col, 0, 2.45, 0);
    fuste.rotation.y = 0.13;
    const torno = [[0.16, 1.42], [0.17, 1.5], [0.13, 1.56], [0.12, 1.62], [0.15, 1.72], [0.17, 1.95], [0.15, 2.18],
      [0.115, 2.3], [0.16, 2.35], [0.16, 2.41], [0.12, 2.46], [0.12, 2.5]];
    peca(torneado(torno), M.madeira, col);
    peca(torneado([[0.12, 6.12], [0.16, 6.17], [0.16, 6.22], [0.125, 6.26], [0.14, 6.34], [0.18, 6.42]]), M.madeira, col);
    for (const [y, r] of [[1.21, 0.13], [6.62, 0.12], [6.95, 0.12]]) {
      const g = new THREE.Group();
      g.position.set(s * 1.32, y, 0.985);
      relogio.add(g);
      folhas(g, 0, 0, 8, r, 0, Math.PI * 1.75, 0.045);
    }
  }

  // Cornija e remate em pagode
  peca(moldura([
    [0.02, 7.16], [0.05, 7.16], [0.05, 7.24], [0.09, 7.27], [0.09, 7.31],
    ...curva(0.09, 7.31, 0.32, 7.5, 10, 'convexa'),
    [0.36, 7.5], [0.36, 7.6], [0.33, 7.63], [0.02, 7.66],
  ]), M.madeira);
  const pagode = [[0.06, 7.62], [0.06, 7.72], ...curva(0.04, 7.74, -0.42, 8.24, 14, 'concava')];
  peca(moldura(pagode), M.madeira);
  peca(moldura([[-0.42, 8.22], [-0.34, 8.26], [-0.34, 8.33], [-0.38, 8.37], [-0.45, 8.39]]), M.madeira);
  const perfil = pagode.slice(2);
  const nervura = (f) => {
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(perfil.map(f)), 14, 0.034, 6);
    peca(g, M.talha);
  };
  for (let i = 0; i <= 24; i++) {
    const t = -0.98 + i * 1.96 / 24;
    nervura(([o, y]) => new THREE.Vector3(t * (HW + o), y, HD + o));
  }
  for (const s of [-1, 1]) for (let i = 0; i <= 14; i++) {
    const t = -0.97 + i * 1.94 / 14;
    nervura(([o, y]) => new THREE.Vector3(s * (HW + o), y, t * (HD + o)));
  }

  /* ── Porta (dobradiças à direita) ────────────────────────── */
  const porta = new THREE.Group();
  porta.position.set(1.1, 0, 0.78);
  relogio.add(porta);
  {
    const f = new THREE.Shape();
    rect(f, -1.08, 1.06, 1.08, 7.06);
    f.holes.push(rect(new THREE.Path(), -0.78, 1.42, 0.78, 4.35));
    const h = new THREE.Path();
    h.moveTo(-0.78, 4.65); h.lineTo(0.78, 4.65); h.lineTo(0.78, ARCO_Y); h.lineTo(0.64, ARCO_Y);
    h.absarc(0, ARCO_Y, 0.64, 0, Math.PI, false);
    h.lineTo(-0.78, ARCO_Y); h.closePath();
    f.holes.push(h);
    const g = new THREE.ExtrudeGeometry(f, { depth: 0.1, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 40 });
    g.translate(-1.1, 0, 0.02);
    peca(uvMundo(g), M.madeira, porta);

    const arco = peca(new THREE.TorusGeometry(0.72, 0.035, 10, 48, Math.PI), M.madeira, porta, -1.1, ARCO_Y, 0.15);
    arco.scale.z = 0.8;
    for (const s of [-1, 1]) {
      const g2 = new THREE.Group();
      g2.position.set(-1.1 + s * 0.96, 6.94, 0.15);
      porta.add(g2);
      folhas(g2, 0, 0, 6, 0.4, s > 0 ? -2.36 : -0.78, 1.5, 0.07);
    }
    peca(new THREE.PlaneGeometry(1.6, 2.97), M.vidro, porta, -1.1, 2.885, 0.05);
    peca(new THREE.PlaneGeometry(1.6, 2.25), M.vidro, porta, -1.1, 5.76, 0.05);

    // Espelho da fechadura, puxador e dobradiças
    const esp = peca(new THREE.SphereGeometry(0.06, 20, 14), M.latao, porta, -2.03, 4.25, 0.15);
    esp.scale.set(1, 2.1, 0.3);
    peca(new THREE.SphereGeometry(0.045, 20, 14), M.latao, porta, -2.03, 4.25, 0.21);
    for (const y of [1.9, 4.5, 6.6]) peca(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 12), M.latao, porta, 0, y, 0.13);
  }

  /* ── Mostrador ───────────────────────────────────────────── */
  const chapa = new THREE.Shape();
  rect(chapa, -0.86, 4.58, 0.86, ARCO_Y);
  peca(new THREE.ExtrudeGeometry(chapa, { depth: 0.02, bevelEnabled: false }), M.lataoEscuro, relogio, 0, 0, 0.58);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(sx * 0.75, DIAL_Y + sy * 0.75, 0.6);
    relogio.add(g);
    folhas(g, 0, 0, 7, 0.27, Math.atan2(-sy, -sx), 1.5, 0.035, M.latao);
  }
  const face = peca(new THREE.CircleGeometry(0.735, 96),
    new THREE.MeshStandardMaterial({ map: texturaMostrador(), roughness: 0.55 }), relogio, 0, DIAL_Y, 0.612);
  face.castShadow = false;
  peca(new THREE.TorusGeometry(0.74, 0.016, 10, 96), M.latao, relogio, 0, DIAL_Y, 0.612);

  // Disco lunar: duas luas opostas, uma volta a cada duas lunações
  const lua = peca(new THREE.CircleGeometry(0.58, 72),
    new THREE.MeshStandardMaterial({ map: texturaLua(), roughness: 0.6 }), relogio, 0, ARCO_Y, 0.565);
  peca(new THREE.RingGeometry(0.545, 0.76, 72, 1, 0, Math.PI), M.latao, relogio, 0, ARCO_Y, 0.6);
  for (const s of [-1, 1]) {
    const h = peca(new THREE.CircleGeometry(0.215, 40, 0, Math.PI), M.latao, relogio, s * 0.33, ARCO_Y, 0.603);
    h.castShadow = false;
  }

  const ponteiroH = ponteiro(0.43, 0.030, 0.062);
  const ponteiroM = ponteiro(0.655, 0.020, 0.040);
  ponteiroH.position.set(0, DIAL_Y, 0.635);
  ponteiroM.position.set(0, DIAL_Y, 0.660);
  relogio.add(ponteiroH, ponteiroM);
  const eixo = peca(new THREE.CylinderGeometry(0.035, 0.04, 0.08, 24), M.latao, relogio, 0, DIAL_Y, 0.655);
  eixo.rotation.x = Math.PI / 2;

  function ponteiro(comp, larg, anel) {
    const s = new THREE.Shape();
    const a = comp * 0.62;
    s.moveTo(-larg, -0.09); s.lineTo(larg, -0.09); s.lineTo(larg * 0.7, a - anel);
    s.quadraticCurveTo(anel * 1.5, a, larg * 0.7, a + anel);
    s.lineTo(0.004, comp); s.lineTo(-0.004, comp); s.lineTo(-larg * 0.7, a + anel);
    s.quadraticCurveTo(-anel * 1.5, a, -larg * 0.7, a - anel);
    s.closePath();
    const furo = new THREE.Path();
    furo.absarc(0, a, anel * 0.42, 0, Math.PI * 2, true);
    s.holes.push(furo);
    return new THREE.Group().add(peca(new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false }), M.aco));
  }

  /* ── Pêndulo, pesos e correntes ──────────────────────────── */
  const pendulo = new THREE.Group();
  pendulo.position.set(0, 5.4, 0.05);
  relogio.add(pendulo);
  for (const x of [-0.08, -0.04, 0, 0.04, 0.08])
    peca(new THREE.CylinderGeometry(0.011, 0.011, 2.1, 8), M.latao, pendulo, x, -1.25, 0);
  for (const y of [-1.35, -1.9, -2.3])
    peca(new THREE.BoxGeometry(0.22, 0.045, 0.04), M.latao, pendulo, 0, y, 0);
  for (const s of [-1, 1]) {
    // lira
    const c = new THREE.CatmullRomCurve3([[0.05, -2.3], [0.17, -2.36], [0.13, -2.5], [0.09, -2.62], [0.17, -2.78], [0.05, -2.92]]
      .map(([x, y]) => new THREE.Vector3(s * x, y, 0)));
    peca(new THREE.TubeGeometry(c, 40, 0.02, 8), M.latao, pendulo);
  }
  peca(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8), M.latao, pendulo, 0, -2.95, 0);
  const disco = peca(new THREE.LatheGeometry([[0, 0.085], [0.12, 0.08], [0.25, 0.06], [0.33, 0.035], [0.35, 0.03], [0.375, 0.012],
    [0.375, -0.012], [0.33, -0.035], [0, -0.07]].map(p => new THREE.Vector2(...p)), 72), M.latao, pendulo, 0, -3.2, 0);
  disco.rotation.x = Math.PI / 2;
  peca(new THREE.SphereGeometry(0.035, 16, 12), M.latao, pendulo, 0, -3.72, 0);

  for (const s of [-1, 1]) {
    const x = s * 0.5, z = 0.2, y = s > 0 ? 3.35 : 3.2;
    peca(torneado([[0, -0.46], [0.1, -0.46], [0.13, -0.43], [0.13, 0.43], [0.1, 0.46], [0.03, 0.49], [0.03, 0.55], [0, 0.55]]), M.latao, relogio, x, y, z);
    peca(new THREE.TorusGeometry(0.05, 0.012, 8, 24), M.latao, relogio, x, y + 0.6, z);
    corrente(x, y + 0.66, 5.0, z);
    corrente(s * 0.3, 1.7 + (s > 0 ? 0.15 : 0), 5.0, z + 0.05);
  }
  function corrente(x, y0, y1, z) {
    const n = Math.floor((y1 - y0) / 0.05);
    const im = new THREE.InstancedMesh(new THREE.TorusGeometry(0.02, 0.0065, 5, 10), M.latao, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      o.position.set(x, y0 + i * 0.05, z);
      o.rotation.set(0, i % 2 ? Math.PI / 2 : 0.2, 0);
      o.scale.set(0.8, 1.5, 0.8);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    relogio.add(im);
  }

  // Chão: apenas sombras, para o relógio assentar no fundo da página
  const chao = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ color: 0x2a1c0c, opacity: 0.3 }));
  chao.rotation.x = -Math.PI / 2;
  chao.receiveShadow = true;
  const contacto = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 4.2),
    new THREE.MeshBasicMaterial({ map: texturaContacto(), transparent: true, depthWrite: false, toneMapped: false }));
  contacto.rotation.x = -Math.PI / 2;
  contacto.position.y = 0.004;
  scene.add(chao);
  relogio.add(contacto);

  /* ── Hora de Lisboa e fase da Lua ────────────────────────── */
  const fmt = new Intl.DateTimeFormat('pt-PT', {
    timeZone: 'Europe/Lisbon', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  function horaLisboa() {
    const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, +x.value]));
    return { h: p.hour, m: p.minute, s: p.second };
  }
  function faseLua() {  // 0 = nova, 0.5 = cheia
    const dias = (Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5;
    return (dias / 29.530588853) % 1;
  }
  const FASES = ['Lua nova', 'Lua crescente', 'Quarto crescente', 'Lua gibosa crescente',
    'Lua cheia', 'Lua gibosa minguante', 'Quarto minguante', 'Lua minguante'];
  let ultimo = '';
  function acertar() {
    const { h, m, s } = horaLisboa();
    ponteiroH.rotation.z = -((h % 12) + m / 60) / 12 * Math.PI * 2;
    ponteiroM.rotation.z = -(m + s / 60) / 60 * Math.PI * 2;
    const txt = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    if (txt === ultimo) return;
    ultimo = txt;
    const f = faseLua();
    lua.rotation.z = Math.PI / 2 - f * Math.PI;   // nasce à esquerda, cheia no topo
    elHora.textContent = txt;
    elLua.textContent = FASES[Math.round(f * 8) % 8];
  }

  /* ── Interacção ──────────────────────────────────────────── */
  const REPOUSO = -0.34, ABERTO = 0.26;
  let alvoRot = REPOUSO, rot = calmo.matches ? REPOUSO : -1.5;
  let alvoPorta = 0, alvoZoom = 0, zoom = 0;
  let arrasto = null;

  canvas.addEventListener('pointerdown', e => {
    if (e.button) return;
    arrasto = { id: e.pointerId, x: e.clientX };
    canvas.setPointerCapture(e.pointerId);
    stage.classList.add('a-rodar');
  });
  canvas.addEventListener('pointermove', e => {
    if (arrasto?.id !== e.pointerId) return;
    alvoRot += (e.clientX - arrasto.x) * 0.009;
    arrasto.x = e.clientX;
  });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(t, () => { arrasto = null; stage.classList.remove('a-rodar'); });
  canvas.addEventListener('keydown', e => {
    const d = { ArrowLeft: -0.25, ArrowRight: 0.25 }[e.key];
    if (d) { alvoRot += d; e.preventDefault(); }
  });

  const deFrente = r => r + Math.round((alvoRot - r) / (Math.PI * 2)) * Math.PI * 2; // volta mais curta
  btnPorta.addEventListener('click', () => {
    alvoPorta = alvoPorta ? 0 : 1.85;
    btnPorta.textContent = alvoPorta ? 'Fechar a porta' : 'Abrir a porta';
    if (!alvoZoom) alvoRot = deFrente(alvoPorta ? ABERTO : REPOUSO);
  });
  btnZoom.addEventListener('click', () => {
    alvoZoom = alvoZoom ? 0 : 1;
    btnZoom.textContent = alvoZoom ? 'Ver o relógio inteiro' : 'Ver o mostrador';
    alvoRot = deFrente(alvoZoom ? -0.12 : alvoPorta ? ABERTO : REPOUSO);
  });

  // Badaladas: um sino sintetizado, tantas pancadas quantas as horas
  let audio = null, fimSom = 0;
  function calar() {
    clearTimeout(fimSom);
    audio?.close();
    audio = null;
    btnSom.textContent = 'Ouvir as horas';
  }
  btnSom.addEventListener('click', () => {
    if (audio) return calar();
    audio = new AudioContext();
    const n = horaLisboa().h % 12 || 12;
    const saida = audio.createGain();
    saida.gain.value = 0.22;
    saida.connect(audio.destination);
    for (let i = 0; i < n; i++) {
      const t = audio.currentTime + 0.1 + i * 2;
      for (const [r, g, d] of [[0.5, 0.5, 4], [1, 1, 3.2], [1.19, 0.45, 2.4], [1.5, 0.3, 1.8], [2, 0.4, 1.4], [2.74, 0.2, 0.8], [4.1, 0.1, 0.35]]) {
        const o = audio.createOscillator(), a = audio.createGain();
        o.frequency.value = 311 * r;
        a.gain.setValueAtTime(0, t);
        a.gain.linearRampToValueAtTime(g * 0.5, t + 0.006);
        a.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(a).connect(saida);
        o.start(t); o.stop(t + d);
      }
    }
    btnSom.textContent = 'Parar';
    fimSom = setTimeout(calar, (n * 2 + 3) * 1000);
  });

  /* ── Ciclo de desenho (só quando está visível) ───────────── */
  const alvoCam = new THREE.Vector3();
  let distTotal = 24, distZoom = 8;
  function ajustar() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const t = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    distTotal = Math.max(9.6 / t, 5.0 / (t * camera.aspect)) + 1;
    distZoom  = Math.max(2.9 / t, 2.5 / (t * camera.aspect)) + 0.8;
  }

  let antes = 0;
  function desenhar(agora) {
    const dt = Math.min((agora - antes) / 1000, 0.1);
    antes = agora;
    const salto = calmo.matches ? 1 : 0;
    const k = v => salto || 1 - Math.exp(-dt * v);
    rot += (alvoRot - rot) * (arrasto ? k(18) : k(3.5));
    zoom += (alvoZoom - zoom) * k(2.6);
    porta.rotation.y += (alvoPorta - porta.rotation.y) * k(2.8);
    relogio.rotation.y = rot;
    // Pêndulo de segundos: um batimento por segundo
    pendulo.rotation.z = calmo.matches ? 0 : Math.sin(agora / 1000 * Math.PI) * 0.075;
    acertar();
    const y = THREE.MathUtils.lerp(4.15, 5.75, zoom);
    // Com a porta aberta a vista chega-se um pouco à direita
    alvoCam.set(0.5 * (porta.rotation.y / 1.85) * (1 - zoom), y, 0);
    camera.position.set(alvoCam.x, y + 0.5 * (1 - zoom), THREE.MathUtils.lerp(distTotal, distZoom, zoom));
    camera.lookAt(alvoCam);
    renderer.render(scene, camera);
    stage.classList.add('pronto');   // só agora se troca a fotografia pelo 3D
  }

  new ResizeObserver(ajustar).observe(stage);
  ajustar();
  document.getElementById('relogioAccoes').hidden = false;
  elHora.parentElement.hidden = false;
  acertar();
  new IntersectionObserver(entradas => {
    // Podem chegar várias entradas juntas; só a última diz o estado actual
    renderer.setAnimationLoop(entradas.at(-1).isIntersecting ? desenhar : null);
  }, { rootMargin: '60px' }).observe(stage);

  /* ── Geometria auxiliar ──────────────────────────────────── */
  // Leque de folhas entalhadas
  function folhas(pai, x, y, n, comp, dir, abertura, prof = 0.06, mat = M.talha) {
    const im = new THREE.InstancedMesh(new THREE.SphereGeometry(0.5, 12, 8), mat, n);
    const o = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) - 0.5 : 0;
      const a = dir + t * abertura;
      const c = abertura > 4 ? comp : comp * (1 - Math.abs(t) * 0.7);
      o.position.set(x + Math.cos(a) * c / 2, y + Math.sin(a) * c / 2, 0);
      o.rotation.set(0, 0, a);
      o.scale.set(c, comp * 0.2, prof);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.castShadow = im.receiveShadow = true;
    pai.add(im);
  }

  // Perfil [saliência, altura] corrido à volta da caixa, com cantos em meia-esquadria
  function moldura(perfil) {
    const pos = [];
    const canto = (o, y) => [[-HW - o, y, HD + o], [HW + o, y, HD + o], [HW + o, y, -HD - o], [-HW - o, y, -HD - o]];
    for (let i = 0; i < perfil.length - 1; i++) {
      const a = canto(...perfil[i]), b = canto(...perfil[i + 1]);
      for (let k = 0; k < 4; k++) {
        const l = (k + 1) % 4;
        pos.push(...a[k], ...a[l], ...b[l], ...a[k], ...b[l], ...b[k]);
      }
    }
    const f = canto(...perfil[0]), t = canto(...perfil.at(-1));
    pos.push(...t[0], ...t[1], ...t[2], ...t[0], ...t[2], ...t[3]);
    pos.push(...f[0], ...f[2], ...f[1], ...f[0], ...f[3], ...f[2]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return uvMundo(g, true);
  }
}

/* ============================================================
   Funções sem estado
   ============================================================ */
function rect(p, x0, y0, x1, y1) {
  p.moveTo(x0, y0); p.lineTo(x1, y0); p.lineTo(x1, y1); p.lineTo(x0, y1); p.closePath();
  return p;
}

// Quarto de elipse entre dois pontos do perfil
function curva(x0, y0, x1, y1, n, tipo) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = i / n * Math.PI / 2;
    const [u, v] = tipo === 'concava' ? [Math.sin(a), 1 - Math.cos(a)] : [1 - Math.cos(a), Math.sin(a)];
    return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * v];
  });
}

function torneado(pontos) {
  return uvMundo(new THREE.LatheGeometry(pontos.map(p => new THREE.Vector2(...p)), 32));
}

function canelado(r, altura, n) {
  const s = new THREE.Shape();
  const passos = n * 8;
  for (let i = 0; i <= passos; i++) {
    const a = i / passos * Math.PI * 2;
    const rr = r - 0.024 * Math.abs(Math.sin(a * n / 2)) ** 0.8;
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: altura, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  return g;
}

// UV à escala real, para o veio ter sempre o mesmo tamanho
function uvMundo(g, deitado = false) {
  const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;                                   // v segue o veio
    if (ay > ax && ay > az) { u = z; v = x; }
    else { const h = ax > az ? z : x; [u, v] = deitado ? [y, h] : [h, y]; }
    uv[i * 2] = u * 0.42 + 0.13;
    uv[i * 2 + 1] = v * 0.16;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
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
// Aleatório com semente: a madeira é igual em todas as visitas
function semente(s) {
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function texturaMadeira() {
  const N = 1024, [c, g] = tela(N, N), rnd = semente(1987);
  g.fillStyle = '#6e341f';
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 1100; i++) {
    const x = rnd() * N, larg = 0.5 + rnd() ** 3 * 9, amp = 4 + rnd() * 10, f = rnd() * 6.28;
    g.strokeStyle = rnd() < 0.6 ? `rgba(40,14,8,${0.04 + rnd() * 0.11})` : `rgba(168,92,56,${0.03 + rnd() * 0.09})`;
    g.lineWidth = larg;
    for (const dx of [-N, 0, N]) {              // repete sem costuras
      g.beginPath();
      for (let y = 0; y <= N; y += 32) g.lineTo(x + dx + Math.sin(y / N * Math.PI * 2 + f) * amp, y);
      g.stroke();
    }
  }
  g.strokeStyle = 'rgba(25,8,4,.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 1500; i++) {              // poros
    const x = rnd() * N, y = rnd() * N;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 5 + rnd() * 22); g.stroke();
  }
  const t = textura(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function texturaMostrador() {
  const N = 1024, R = N / 2, [c, g] = tela(N, N);
  const f = g.createRadialGradient(R, R, 60, R, R, R);
  f.addColorStop(0, '#f3e8cb'); f.addColorStop(0.75, '#ecdeb9'); f.addColorStop(1, '#d6c08d');
  g.fillStyle = f;
  g.fillRect(0, 0, N, N);
  g.translate(R, R);
  g.strokeStyle = g.fillStyle = '#1d1610';
  g.lineWidth = 3;
  for (const r of [494, 468, 318]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  for (let i = 0; i < 60; i++) {
    g.save();
    g.rotate(i * Math.PI / 30);
    g.lineWidth = i % 5 ? 3 : 9;
    g.beginPath(); g.moveTo(0, -494); g.lineTo(0, -468); g.stroke();
    g.restore();
  }
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.font = '600 124px "Cormorant Garamond", Georgia, serif';
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
    g.save();
    g.rotate(i * Math.PI / 6);
    g.scale(n.length > 3 ? 0.78 : 0.95, 1.18);
    g.lineWidth = 3;
    g.fillText(n, 0, -298);
    g.strokeText(n, 0, -298);
    g.restore();
  });
  g.font = 'italic 600 78px "Cormorant Garamond", Georgia, serif';
  g.fillText('Casa Antiga', 0, -120);
  g.font = '600 50px "Cormorant Garamond", Georgia, serif';
  g.fillText('LISBOA', 0, 190);
  return textura(c);
}

function texturaLua() {
  const N = 1024, R = N / 2, [c, g] = tela(N, N), rnd = semente(29);
  g.fillStyle = '#16244a';
  g.fillRect(0, 0, N, N);
  for (let i = 0; i < 150; i++) {
    g.fillStyle = `rgba(244,226,170,${0.4 + rnd() * 0.6})`;
    g.beginPath(); g.arc(rnd() * N, rnd() * N, 1.5 + rnd() ** 4 * 6, 0, 7); g.fill();
  }
  const raio = 0.33 / 0.58 * R;
  for (const s of [-1, 1]) {
    const y = R + s * raio, l = g.createRadialGradient(R - 50, y - 50, 20, R, y, 165);
    l.addColorStop(0, '#fff2c8'); l.addColorStop(1, '#dcae58');
    g.fillStyle = l;
    g.beginPath(); g.arc(R, y, 165, 0, 7); g.fill();
    g.fillStyle = 'rgba(150,105,45,.28)';
    for (const [dx, dy, r] of [[-60, -30, 38], [30, -70, 26], [55, 25, 44], [-25, 65, 30], [-5, 5, 18]]) {
      g.beginPath(); g.arc(R + dx, y + dy, r, 0, 7); g.fill();
    }
  }
  return textura(c);
}

function texturaContacto() {
  const [c, g] = tela(256, 256);
  g.filter = 'blur(18px)';
  g.fillStyle = 'rgba(30,18,6,.6)';
  g.fillRect(48, 52, 160, 152);
  return textura(c);
}

// Sala com janelas altas à esquerda, para dar reflexos ao latão e ao verniz
function criarAmbiente(renderer) {
  const sala = new THREE.Scene();
  sala.background = new THREE.Color(0x8d7a60);
  const painel = (w, h, x, y, z, cor, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(cor).multiplyScalar(i), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    sala.add(m);
  };
  for (const z of [-5, 0, 5]) painel(2.8, 9, -10, 3, z + 3, 0xfff1dc, 9);
  painel(9, 5, 2, 11, 3, 0xffe6c0, 4);
  painel(2.5, 8, 10, 1, 6, 0xffd9a8, 3);
  painel(30, 30, 0, -8, 0, 0x3a2a1a, 1);
  painel(9, 12, 5, 0, 14, 0x2c2118, 1);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(sala, 0.03).texture;
  pmrem.dispose();
  return env;
}
