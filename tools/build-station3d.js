// 역 도면을 게임용 한 파일(sillim/<역>.bin, gzip)로 굽는다: 색 입힌 모델 + 걸을 수 있는 바닥. 쓰는 법: node tools/build-station3d.js sillim|samseong
const N = require('./station-nav.js'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const ID = process.argv[2] || 'sillim', inBox = (b, x, z, m = 0) => x > b[0] - m && x < b[1] + m && z > b[2] - m && z < b[3] + m;
// 비스듬한 계단: 가운데 선 A-B에서 옆으로 w 안쪽인가
const band = (ax, az, bx, bz, w) => (x, z) => { const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, t = (x - ax) * ux + (z - az) * uz; return t > -.4 && t < L + .3 && Math.abs((x - ax) * uz - (z - az) * ux) < w; };
const ST = { sillim: { dir: 'sillim_3D', name: 'Sillim', box: [-175, 55, -45, 45], seeds: [[10, 0, -1.8]], top: 4.54, flat: ['4.55', '5.33', '0.00'],
    allow: (x, y, z, up) => y < 7.2 || up.some(b => inBox(b, x, z)) }, // 지붕 위로 새지 않게, 7.2m보다 높은 곳은 출구 계단 자리만
  samseong: { dir: 'samseong_3D', name: 'Samsung', box: [-130, 60, -62, 42], seeds: [[10, 0, -1.8], [14, 5.7, -8], [14, 4.8, -20], [15, 5.7, 12]], top: 5.7, step: .42, flat: ['5.70', '4.80', '0.00', '7.55'], cut: x => x < -75,
    allow: (() => { const e8 = band(20.6, -41.2, 29.6, -32.8, 2.05); return (x, y, z, up, dn) => y < 2.4 || (y < 5.5 ? dn.some(b => inBox(b, x, z, .2)) || (x > 11 && z < -12) : y < 7.4 || (x > 11.8 && x < 20.8 && z < -30 && z > -46.5 && y < 7.8) || (z > 26 && z < 42 && x > 11.7 && x < 18.4 && y < 7.8) || e8(x, z)); })() } }[ID];
const st = N.loadStation(ST.dir, ST.name, 'psd_04'), box = ST.box, C = N.CELL;
const vx = N.voxel(st.parts, box), { W, H } = vx, NC = W * H;
const boxes = re => { const o = {}; for (const p of st.parts) if (re.test(p.node)) { const b = o[p.node + p.mat] ??= [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i < p.V.length; i += 3) { b[0] = Math.min(b[0], p.V[i]); b[1] = Math.max(b[1], p.V[i]); b[2] = Math.min(b[2], p.V[i + 2]); b[3] = Math.max(b[3], p.V[i + 2]); } } return Object.values(o); };
const SB = boxes(/^str/), DB = boxes(/^stl/), R = N.flood(vx, ST.seeds, (x, y, z) => ST.allow(x, y, z, SB, DB));
// 1) 바닥: 칸마다 아래층, 위층 두 높이까지(cm), 없으면 -999
const lo = new Int16Array(NC).fill(-999), hi = new Int16Array(NC).fill(-999); let multi = 0;
for (const [c, a] of R) { const s = [...a].sort((p, q) => p - q), g = []; for (const y of s) if (!g.length || y - g[g.length - 1] > 12) g.push(y); else g[g.length - 1] = y;
  const cm = g.map(y => Math.round((y * N.BIN + N.Y0) * 100)); if (cm.length > 2) multi++;
  if (cm.length === 1) (cm[0] < 230 ? lo : hi)[c] = cm[0]; else { lo[c] = cm[0]; hi[c] = cm[cm.length - 1]; } }
// 4번 출구 에스컬레이터 발판은 끊긴 데 없이 이어 준다 (아래 5.33m, 위 11.8m)
if (ID === 'sillim') for (let x = -84.6; x < -70.9; x += C / 2) for (const [a, b] of [[9.05, 10.05], [10.45, 11.5]]) for (let z = a; z <= b; z += C / 2) { const c = Math.floor((z - box[2]) / C) * W + Math.floor((x - box[0]) / C), u = Math.max(0, Math.min(1, (-72.1 - x) / 10.4)); hi[c] = Math.round(533 + u * 647); if (lo[c] > 230) lo[c] = -999; }
console.log('칸', W, H, '갈 수 있는 칸', R.size, '3겹 이상', multi);
// 2) 갈 수 있는 곳 근처(5m)만 그림에 남기기
const G = 34, gw = Math.ceil(W / G) + 2, near = new Set(); for (const c of R.keys()) { const x = Math.floor((c % W) / G), z = Math.floor(c / W / G); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) near.add((z + j + 1) * gw + x + i + 1); }
const doorX = d => 40 - d * 5; // d=0이 1-1
const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const AD = [[214, 86, 72], [66, 120, 190], [240, 190, 70], [90, 165, 140], [235, 235, 230], [150, 100, 165], [60, 70, 95]];
// 색과 무늬 종류: 0 민무늬, 1 바닥 타일, 2 벽 타일, 3 점자블록, 4 유리, 5 왼쪽 문, 6 오른쪽 문(유리는 +2)
function paint(p, n, y, yr) {
  const m = p.mat, nd = p.node, up = Math.abs(n[1]) > 0.9, top = p.floor === 'B1F' ? ST.top : 0;
  if (/^Glas/.test(m)) return [150, 185, 195, 4];
  if (/^fl_00|^Sumele_Dress/.test(m)) return [238, 186, 40, 3];
  if (/^psd/.test(nd)) { if (/^E3/.test(m)) return [0, 168, 77, 0]; if (/^D3/.test(m)) return [225, 50, 70, 0]; if (/^map2|^\*/.test(m)) return [245, 245, 240, 0]; if (/^war/.test(m)) return [250, 205, 60, 0]; return /^Y9/.test(m) ? [92, 98, 104, 0] : [176, 182, 187, 0]; }
  if (/^cel/.test(nd)) return [222, 224, 222, 2];
  if (/^stl|^str/.test(nd)) { if (/Rubber/.test(m)) return [34, 34, 36, 0]; if (/escalator/.test(m)) return [82, 84, 88, 0]; if (/steel/.test(m)) return [178, 182, 186, 0]; if (/Mad223/.test(m)) return up ? [92, 95, 100, 0] : [168, 172, 176, 0]; return up ? [186, 180, 170, 0] : [146, 140, 132, 0]; }
  if (/Silver|^steel|Jewelry/.test(m)) return [188, 193, 198, 0];
  if (/^SBgate/.test(m)) return up ? [70, 76, 84, 0] : [196, 200, 204, 0];
  if (/^FireT/.test(m)) return [206, 40, 36, 0]; if (/^Return/.test(m)) return [206, 202, 194, 0]; if (/^Infor/.test(m)) return [86, 130, 160, 0]; if (/^505_red/.test(m)) return [200, 30, 30, 0]; if (/^505|^Disable/.test(m)) return [70, 120, 185, 0]; if (/^ELE/.test(m)) return [150, 172, 180, 0];
  if (/^etc_002/.test(nd)) { if (y > top + 1.5) return [30, 50, 58, 9]; if (/^Mad/.test(m)) return [...AD[hash(m) % AD.length], 0]; return [110, 114, 118, 0]; }
  if (/^etc_003/.test(nd)) { if (/^Mad/.test(m)) return [...AD[hash(m) % AD.length], 0]; return [150, 155, 158, 0]; }
  if (/^flr/.test(nd)) { if (ID === 'samseong' && p.floor === 'B2F' && /^(LIBENT11|Mad2\.001|LIBENT8|Mad227)$/.test(m)) return up ? [198, 194, 186, 1] : [150, 145, 136, 0]; if (p.floor === 'B2F' && /^LIBENT(?!15\.001|13\.001|24)|^Mad3/.test(m)) return [250, 250, 245, 0]; return up ? [198, 194, 186, 1] : [150, 145, 136, 0]; }
  if (up) return y > top + 1.5 ? [214, 215, 212, 0] : y < -0.5 ? [62, 60, 58, 0] : [198, 194, 186, 1];
  if (/LIBENT40|Mad860|Mad192/.test(m)) return [206, 200, 188, 2]; // 기둥
  if (/Mad102|Mad103/.test(m)) return [...AD[hash(m) % AD.length], 0];
  return [226, 220, 206, 2];
}
const chunks = new Map(); let kept = 0, cut = 0;
for (const p of st.parts) for (let t = 0; t < p.I.length; t += 3) {
  const q = [0, 1, 2].map(k => p.I[t + k] * 3).map(i => [p.V[i], p.V[i + 1], p.V[i + 2]]);
  const e = q[1].map((v, k) => v - q[0][k]), f = q[2].map((v, k) => v - q[0][k]); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const A = Math.hypot(...n); if (A < 1e-5) continue; n = n.map(v => v / A);
  const c = [0, 1, 2].map(k => (q[0][k] + q[1][k] + q[2][k]) / 3), ys = q.map(v => v[1]);
  // 큰 삼각형은 걸치는 칸 중 하나라도 가까우면 남김
  if (ST.cut && ST.cut(c[0])) { cut++; continue; }
  let hit = false; for (const [a, b] of [[1 / 3, 1 / 3], [0, 0], [1, 0], [0, 1], [.5, .5], [.5, 0], [0, .5]]) { const x = q[0][0] + e[0] * a + f[0] * b, z = q[0][2] + e[2] * a + f[2] * b; const i = Math.floor((x - box[0]) / C / G), j = Math.floor((z - box[2]) / C / G); if (near.has((j + 1) * gw + i + 1)) { hit = true; break; } }
  if (!hit) { cut++; continue; }
  // 바닥과 완전히 겹치는 구조체 윗면은 버림(깜빡임 방지)
  if (/^etc_001/.test(p.node) && Math.abs(n[1]) > 0.98 && ST.flat.some(v => Math.abs(c[1] - v) < 0.04)) { cut++; continue; }
  let [r, g, b, k] = paint(p, n, c[1], ys); const sh = Math.abs(n[1]) > 0.9 ? 1 : Math.abs(n[0]) > Math.abs(n[2]) ? 0.8 : 0.9;
  // 봉천 방면 스크린도어 문짝
  if (/^psd_04/.test(p.node) && !/^Y[09]/.test(p.mat) && Math.max(...ys) < 1.97) { const d = Math.round((40 - c[0]) / 5); if (d >= 0 && d < 40 && q.every(v => Math.abs(v[0] - doorX(d)) < 1.15)) k = (c[0] < doorX(d) ? 5 : 6) + (k === 4 ? 2 : 0); }
  const glass = k === 4 || k === 7 || k === 8, key = p.floor + (glass ? 'g' : 's') + Math.floor(c[0] / 24); let ch = chunks.get(key); if (!ch) chunks.set(key, ch = { floor: p.floor, glass, map: new Map(), P: [], C: [], I: [] });
  for (const v of q) { const a = v.map(s => Math.round(s * 150)), id = a.join() + ',' + r + g + b + k + sh; let i = ch.map.get(id); if (i === undefined) { i = ch.map.size; ch.map.set(id, i); ch.P.push(...a); ch.C.push(r * sh, g * sh, b * sh, k); } ch.I.push(i); } kept++;
}
// 3) 카메라가 벽을 넘지 않게: 칸마다 0.25m 높이 32단(0.4m부터 8.4m)에 벽이 있는지. 매달린 안내판은 뺀다
const cv = N.voxel(st.parts, box, p => /^etc_002/.test(p.node)).V, wall = new Uint32Array(NC), nr = new Uint8Array(NC);
for (const c of R.keys()) { const x = c % W, z = c / W | 0; for (let j = -26; j <= 26; j += 2) for (let i = -26; i <= 26; i += 2) { const a = x + i, b = z + j; if (a >= 0 && b >= 0 && a < W && b < H) { const m = b * W + a; nr[m] = 1; if (a + 1 < W) nr[m + 1] = 1; if (b + 1 < H) { nr[m + W] = 1; if (a + 1 < W) nr[m + W + 1] = 1; } } } }
for (let c = 0; c < NC; c++) if (nr[c]) for (let y = 0; y < N.NY; y++) if (cv[c * N.NY + y]) { const k = Math.floor((y * N.BIN + N.Y0 - .4) / (ST.step || .25)); if (k >= 0 && k < 32) wall[c] |= 1 << k; }
const head = { cell: C, box, W, H, posScale: 1 / 150, wallStep: ST.step || .25, chunks: [] }, bufs = []; let off = 0;
const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - b.length % 4) % 4, o = off; bufs.push(b, Buffer.alloc(pad)); off += b.length + pad; return [o, a.length]; };
head.lo = add(lo); head.hi = add(hi); head.wall = add(wall);
for (const ch of chunks.values()) head.chunks.push({ floor: ch.floor, glass: ch.glass, pos: add(Int16Array.from(ch.P)), col: add(Uint8Array.from(ch.C)), idx: add(ch.map.size > 65535 ? Uint32Array.from(ch.I) : Uint16Array.from(ch.I)), wide: ch.map.size > 65535 });
const h = Buffer.from(JSON.stringify(head).padEnd(Math.ceil(JSON.stringify(head).length / 4) * 4)), L4 = Buffer.alloc(4); L4.writeUInt32LE(h.length);
const raw = Buffer.concat([L4, h, ...bufs]), z = zlib.gzipSync(raw, { level: 9 }); fs.writeFileSync(path.join(__dirname, `../sillim/${ID}.bin`), z);
console.log('삼각형', kept, '버림', cut, '덩어리', chunks.size, '원본', (raw.length / 1e6).toFixed(1) + 'MB', '압축', (z.length / 1e6).toFixed(2) + 'MB');
