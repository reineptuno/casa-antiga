// Modelação por campos de distância: formas suaves fundidas entre si,
// convertidas em malha com "surface nets".
import * as THREE from 'three';

export const len = Math.hypot;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const ellipsoid = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  x -= cx; y -= cy; z -= cz;
  const k0 = len(x / rx, y / ry, z / rz), k1 = len(x / rx / rx, y / ry / ry, z / rz / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
export const capsule = (x, y, z, a, b, ra, rb = ra) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const h = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return len(px - bx * h, py - by * h, pz - bz * h) - lerp(ra, rb, h);
};
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
export const smax = (a, b, k) => -smin(-a, -b, k);

export function sdfMesh(f, lo, hi, step, colour) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / step) + 1);
  const S = [1, n[0], n[0] * n[1]], V = new Float32Array(n[0] * n[1] * n[2]);
  let q = 0;
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++)
    V[q++] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const id = new Int32Array(V.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const o = i + j * S[1] + k * S[2];
    let c = 0, sx = 0, sy = 0, sz = 0;
    for (let a = 0; a < 3; a++) for (let e = 0; e < 4; e++) {
      const p = [0, 0, 0]; p[(a + 1) % 3] = e & 1; p[(a + 2) % 3] = e >> 1;
      const w = o + p[0] + p[1] * S[1] + p[2] * S[2], v0 = V[w], v1 = V[w + S[a]];
      if (v0 < 0 === v1 < 0) continue;
      p[a] = v0 / (v0 - v1); sx += p[0]; sy += p[1]; sz += p[2]; c++;
    }
    if (c) { id[o] = pos.length / 3; pos.push(lo[0] + (i + sx / c) * step, lo[1] + (j + sy / c) * step, lo[2] + (k + sz / c) * step); }
  }
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const o = i + j * S[1] + k * S[2];
    for (let a = 0; a < 3; a++) {
      const v0 = V[o], v1 = V[o + S[a]];
      if (v0 < 0 === v1 < 0) continue;
      const u = S[(a + 1) % 3], v = S[(a + 2) % 3], A = id[o - u - v], B = id[o - v], C = id[o], D = id[o - u];
      v0 < 0 ? idx.push(A, B, C, A, C, D) : idx.push(A, C, B, A, D, C);
    }
  }
  const nor = new Float32Array(pos.length), col = colour && new Float32Array(pos.length), h = step * .4;
  const grad = (x, y, z) => { const g = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)], l = len(...g) || 1; return g.map(v => v / l); };
  for (let i = 0; i < pos.length; i += 3) {
    let g = grad(pos[i], pos[i + 1], pos[i + 2]); const d = clamp(f(pos[i], pos[i + 1], pos[i + 2]), -step, step);
    for (let a = 0; a < 3; a++) pos[i + a] -= g[a] * d;
    g = grad(pos[i], pos[i + 1], pos[i + 2]); nor.set(g, i);
    if (col) col.set(colour(pos[i], pos[i + 1], pos[i + 2]).toArray(), i);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

// Tubo com raio variável; passar `geo` reescreve um tubo existente (braços animados).
export function tube(points, radius, seg = 12, rad = 8, geo) {
  const curve = new THREE.CatmullRomCurve3(points), fr = curve.computeFrenetFrames(seg);
  const N = (seg + 1) * (rad + 1), fresh = !geo;
  if (fresh) {
    geo = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2]]) geo.setAttribute(k, new THREE.BufferAttribute(new Float32Array(N * s), s));
    const idx = [];
    for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) { const a = i * (rad + 1) + j, b = a + rad + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    geo.setIndex(idx);
  }
  const P = geo.attributes.position, M = geo.attributes.normal, T = geo.attributes.uv, p = new THREE.Vector3();
  for (let i = 0, q = 0; i <= seg; i++) {
    const t = i / seg, r = typeof radius === 'number' ? radius : radius(t); curve.getPointAt(t, p);
    for (let j = 0; j <= rad; j++, q++) {
      const a = j / rad * Math.PI * 2, c = -Math.cos(a), s = Math.sin(a), A = fr.normals[i], B = fr.binormals[i];
      const x = c * A.x + s * B.x, y = c * A.y + s * B.y, z = c * A.z + s * B.z;
      M.setXYZ(q, x, y, z); P.setXYZ(q, p.x + x * r, p.y + y * r, p.z + z * r); if (fresh) T.setXY(q, j / rad, t);
    }
  }
  P.needsUpdate = M.needsUpdate = true;
  return geo;
}

export function rng(seed) { return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
