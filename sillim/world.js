// 역 바닥 읽기, 이동 가능 판정, 길 찾기 (화면과 무관, node에서도 돈다)
export function parse(buf) {
  const dv = new DataView(buf), n = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
  const at = (T, [a, l]) => new T(buf, o + a, l);
  return { ...head, lo: at(Int16Array, head.lo), hi: at(Int16Array, head.hi), wall: at(Uint32Array, head.wall),
    chunks: head.chunks.map(c => ({ floor: c.floor, glass: c.glass, pos: at(Int16Array, c.pos), col: at(Uint8Array, c.col), idx: at(c.wide ? Uint32Array : Uint16Array, c.idx) })) };
}
export class World {
  constructor(d) { Object.assign(this, d); this.cell_ = d.cell; delete this.cell; this.N = this.W * this.H; this.shut = new Uint8Array(this.N * 2);
    // 갈 수 있는 칸에만 번호를 매겨 거리 계산 메모리를 줄인다(칸 하나하나가 아니라 약 14만 개만)
    const { N, lo, hi } = this, id = this.id = new Int32Array(N * 2).fill(-1); let k = 0; for (let n = 0; n < N * 2; n++) if ((n < N ? lo[n] : hi[n - N]) > -900) id[n] = k++; this.M = k; }
  cell(x, z) { const i = Math.floor((x - this.box[0]) / this.cell_), j = Math.floor((z - this.box[2]) / this.cell_); return i < 0 || j < 0 || i >= this.W || j >= this.H ? -1 : j * this.W + i; }
  // y에서 한 걸음에 닿는 바닥 칸(층 포함 번호). 없으면 -1
  node(x, z, y) { const c = this.cell(x, z); if (c < 0) return -1; const a = this.lo[c], b = this.hi[c], q = y * 100; if (a > -900 && Math.abs(a - q) < 62) return c; if (b > -900 && Math.abs(b - q) < 62) return c + this.N; return -1; }
  // 그 점이 벽이나 기둥 속인가 (카메라용)
  solid(x, y, z) { const c = this.cell(x, z), k = Math.floor((y - .4) / (this.wallStep || .25)); return c >= 0 && k >= 0 && k < 32 && (this.wall[c] >>> k & 1) === 1; }
  height(n) { return (n < this.N ? this.lo[n] : this.hi[n - this.N]) / 100; }
  // 몸 둘레 8점이 모두 바닥 위인가
  free(x, z, y, r) { for (const [a, b] of RING) { const n = this.node(x + a * r, z + b * r, y); if (n < 0 || this.shut[n]) return false; } return true; }
  move(b, dx, dz, r) { // 벽에 닿으면 미끄러진다
    if (this.free(b.x + dx, b.z + dz, b.y, r)) { b.x += dx; b.z += dz; } else if (this.free(b.x + dx, b.z, b.y, r)) b.x += dx; else if (this.free(b.x, b.z + dz, b.y, r)) b.z += dz; else if (!this.free(b.x, b.z, b.y, r)) this.unstick(b, dx, dz, r);
    const n = this.node(b.x, b.z, b.y); if (n >= 0) b.fy = this.height(n); }
  // 난간이나 모서리에 몸이 끼였을 때: 더 트인 쪽으로 조금씩 빠져나온다
  unstick(b, dx, dz, r) { const open = (x, z) => { let k = 0; const c = this.node(x, z, b.y); if (c < 0 || this.shut[c]) return -9; for (const [p, q] of RING) { const n = this.node(x + p * r, z + q * r, b.y); if (n >= 0 && !this.shut[n]) k++; } return k; }; let best = open(b.x, b.z), bx = 0, bz = 0; const L = Math.hypot(dx, dz) || 1; for (const [p, q] of RING16) for (const s of [.04, .1]) { const v = open(b.x + p * s, b.z + q * s) + (p * dx + q * dz) / L * .4 - s; if (v > best) { best = v; bx = p * Math.min(s, .05); bz = q * Math.min(s, .05); } } if (this.node(b.x + bx, b.z + bz, b.y) >= 0) { b.x += bx; b.z += bz; } }
  // 목표까지 거리. 벽 가까이는 비싸게 쳐서 가운데로 걷게 한다
  field(goals, block, reach = Infinity) {
    const { W, N, lo, hi, id } = this, D = new Float32Array(this.M).fill(Infinity), cost = this.clear(), B = []; const push = (n, d) => { const k = d * 2 | 0; (B[k] ??= []).push(n); };
    for (const [x, z, y] of goals) { const n = this.node(x, z, y); if (n >= 0) { D[id[n]] = 0; push(n, 0); } }
    for (let k = 0; k < B.length; k++) { const q = B[k]; if (!q) continue; for (let h = 0; h < q.length; h++) { const n = q[h], d = D[id[n]]; if ((d * 2 | 0) !== k || d > reach) continue; const c = n % N, y = n < N ? lo[c] : hi[c];
      for (let i = 0; i < 8; i++) { const m = c + NB[i][0] + NB[i][1] * W; if (m < 0 || m >= N) continue; let t = -1; if (lo[m] > -900 && Math.abs(lo[m] - y) < 45) t = m; else if (hi[m] > -900 && Math.abs(hi[m] - y) < 45) t = m + N; if (t < 0 || (block && block[t] === 1)) continue; const v = id[t], e = d + NB[i][2] * cost[v] * (block && block[t] === 2 ? 3 : 1); if (e < D[v] - 1e-4) { D[v] = e; push(t, e); } } } B[k] = null; }
    return D;
  }
  clear() { if (this._c) return this._c; const { W, N, lo, hi, id, M } = this, c = new Float32Array(M).fill(1), dist = new Uint8Array(M).fill(9); let q = [];
    const nb = (n, f) => { const g = n % N, y = n < N ? lo[g] : hi[g]; for (let i = 0; i < 4; i++) { const m = g + NB[i][0] + NB[i][1] * W; if (m < 0 || m >= N) { f(-1); continue; } f(lo[m] > -900 && Math.abs(lo[m] - y) < 45 ? m : hi[m] > -900 && Math.abs(hi[m] - y) < 45 ? m + N : -1); } };
    for (let n = 0; n < N * 2; n++) if ((n < N ? lo[n] : hi[n - N]) > -900) { let e = false; nb(n, m => { if (m < 0) e = true; }); if (e) { dist[id[n]] = 0; q.push(n); } }
    for (let k = 0; k < q.length; k++) { const n = q[k]; const g = dist[id[n]]; if (g < 5) nb(n, m => { if (m >= 0 && dist[id[m]] > g + 1) { dist[id[m]] = g + 1; q.push(m); } }); }
    for (let n = 0; n < M; n++) c[n] = [9, 4, 2, 1.4, 1.15][dist[n]] || 1; return this._c = c; }
  // 몸이 실제로 지나갈 수 있는 방향만 골라 목표 쪽으로 (모서리와 벽에 걸리지 않게)
  // 그 칸 가운데에 몸이 들어가는지(한 번 계산하면 기억)
  fits(n) { const F = this._f ??= new Uint8Array(this.N * 2); if (F[n]) return F[n] === 1; const c = n % this.N, x = this.box[0] + (c % this.W + .5) * this.cell_, z = this.box[2] + ((c / this.W | 0) + .5) * this.cell_, ok = this.free(x, z, this.height(n), .15); F[n] = ok ? 1 : 2; return ok; }
  way(D, x, z, y, out) { const id = this.id, here = this.node(x, z, y); let best = here < 0 ? Infinity : D[id[here]], got = false; out.x = out.z = 0; const d0 = best;
    for (const [a, b] of RING16) { let yy = y; for (let s = .2; s < 1.3; s += .2) { const px = x + a * s, pz = z + b * s; const n = this.node(px, pz, yy); if (n < 0 || !this.fits(n)) break; yy = this.height(n); const v = D[id[n]] + s * .15; if (v < best - .02) { best = v; out.x = a; out.z = b; got = true; } } }
    if (!got) return this.dir(D, x, z, y, out); return d0; }
  // 두 점 사이를 몸이 곧장 지나갈 수 있는가
  clearLine(x0, z0, x1, z1, y, r) { const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / .15); for (let i = 1; i <= n; i++) if (!this.free(x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, y, r)) return false; return true; }
  // 거리장 내리막 방향(조금 앞을 내다봄)
  dir(D, x, z, y, out) { let bx = 0, bz = 0; const here = this.node(x, z, y); const id = this.id; let best = here < 0 ? Infinity : D[id[here]]; for (const [a, b] of RING16) for (const s of [.15, .3, .45, .6]) { const n = this.node(x + a * s, z + b * s, y); if (n < 0) break; if (s > .2 && D[id[n]] < best) { best = D[id[n]]; bx = a; bz = b; } } out.x = bx; out.z = bz; return best; }
}
const ring = k => Array.from({ length: k }, (_, i) => [Math.cos(i / k * 6.28318), Math.sin(i / k * 6.28318)]);
const RING = ring(8), RING16 = ring(16), NB = [[1, 0, .15], [-1, 0, .15], [0, 1, .15], [0, -1, .15], [1, 1, .212], [1, -1, .212], [-1, 1, .212], [-1, -1, .212]];
