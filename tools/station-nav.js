// 역 3D 도면(GLB) → 실제 미터, 동쪽이 +X인 좌표로 맞추고 걸을 수 있는 바닥을 뽑는다
const L = require('./glb.js'), path = require('path');
const D = path.join(__dirname, '../data/drawings');
exports.CELL = 0.15; exports.BIN = 0.1; exports.Y0 = -0.5; exports.NY = 145;
exports.loadStation = (dir, name, psd) => {
  const parts = ['B1F', 'B2F'].flatMap(f => L.load(`${D}/${dir}/files/${name}_${f}.glb`).map(p => ({ ...p, floor: f }))).filter(p => p.mode === 4 && !/TEXT/.test(p.node));
  const cen = n => { let s = [1e9, -1e9, 1e9, -1e9], y = 1e9; for (const p of parts) if (p.node === n) for (let i = 0; i < p.V.length; i += 3) { s = [Math.min(s[0], p.V[i]), Math.max(s[1], p.V[i]), Math.min(s[2], p.V[i + 2]), Math.max(s[3], p.V[i + 2])]; y = Math.min(y, p.V[i + 1]); } return [(s[0] + s[1]) / 2, (s[2] + s[3]) / 2, y]; };
  const a = cen(psd + '_0301'), b = cen(psd + '_0601'), u = Math.hypot(a[0] - b[0], a[1] - b[1]) / 60; // 세 칸 = 60m
  const c = (a[0] - b[0]) / (u * 60), s = (a[1] - b[1]) / (u * 60), y0 = a[2];
  for (const p of parts) for (let i = 0; i < p.V.length; i += 3) {
    const x = p.V[i] - a[0], z = p.V[i + 2] - a[1];
    p.V[i] = (x * c + z * s) / u; p.V[i + 2] = (-x * s + z * c) / u; p.V[i + 1] = (p.V[i + 1] - y0) / u;
  }
  return { parts, unit: u, center: cen };
};
// 삼각형을 촘촘히 찍어 칸마다 무엇이 어느 높이에 있는지 기록
exports.voxel = (parts, box, skip) => {
  const { CELL: C, BIN: B, Y0, NY } = exports, W = Math.ceil((box[1] - box[0]) / C), H = Math.ceil((box[3] - box[2]) / C), V = new Uint8Array(W * H * NY);
  for (const p of parts) { if (skip && skip(p)) continue;
    for (let t = 0; t < p.I.length; t += 3) {
      const q = [0, 1, 2].map(k => p.I[t + k] * 3).map(i => [p.V[i], p.V[i + 1], p.V[i + 2]]);
      const e = q[1].map((v, k) => v - q[0][k]), f = q[2].map((v, k) => v - q[0][k]);
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(...e), Math.hypot(...f), Math.hypot(...e.map((v, k) => v - f[k]))) / 0.08));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const x = Math.floor((q[0][0] + e[0] * i / n + f[0] * j / n - box[0]) / C), z = Math.floor((q[0][2] + e[2] * i / n + f[2] * j / n - box[2]) / C), y = Math.floor((q[0][1] + e[1] * i / n + f[1] * j / n - Y0) / B + 0.3);
        if (x >= 0 && z >= 0 && x < W && z < H && y >= 0 && y < NY) V[(z * W + x) * NY + y] = 1;
      }
    }
  }
  return { V, W, H, box };
};
// 출발점에서 걸어서 갈 수 있는 바닥만 채우기 (한 걸음 높이 차 0.4m까지, 머리 위 1.6m 비어야 함)
exports.flood = (vx, seeds, allow = () => true) => {
  const { CELL: C, BIN: B, Y0, NY } = exports, { V, W, H, box } = vx, R = new Map(), Q = [];
  const ok = (c, y) => { if (!V[c * NY + y] || !allow(box[0] + (c % W + .5) * C, y * B + Y0, box[2] + ((c / W | 0) + .5) * C)) return false; for (let k = y + 5; k < Math.min(NY, y + 17); k++) if (V[c * NY + k]) return false; for (let k = y + 1; k <= y + 4; k++) if (V[c * NY + k]) return false; return true; };
  const put = (c, y) => { let a = R.get(c); if (!a) R.set(c, a = []); if (a.includes(y)) return; a.push(y); Q.push(c, y); };
  for (const [x, y, z] of seeds) { const c = Math.floor((z - box[2]) / C) * W + Math.floor((x - box[0]) / C), b = Math.round((y - Y0) / B); let n = 0; for (let k = b - 4; k <= b + 4; k++) if (ok(c, k)) { put(c, k); n++; } if (!n) console.log('씨앗 바닥 없음', x, y, z); }
  for (let h = 0; h < Q.length; h += 2) { const c = Q[h], y = Q[h + 1], x = c % W;
    for (const [d, bad] of [[1, x === W - 1], [-1, x === 0], [W, false], [-W, false]]) { const m = c + d; if (bad || m < 0 || m >= W * H) continue; for (let k = Math.max(0, y - 4); k <= Math.min(NY - 1, y + 4); k++) if (ok(m, k)) put(m, k); } }
  return R;
};
