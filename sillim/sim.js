// 역 규칙: 플레이어, 인파, 개찰구, 에스컬레이터, 열차. 역마다 다른 값은 stations.js. 화면과 무관
import { CFG } from './stations.js';
export const R = 0.23, WALK = 2.1, DT = 1 / 30, CLOCK = 2; // 실제 1초 = 게임 2초
export const doorX = d => 40 - d * 5, doorName = d => (d / 4 | 0) + 1 + '-' + (d % 4 + 1);
// 지금 쓰는 역의 값
export let K, TARGET, GATES, ESC, DOORS, INS, OUTS, POP;
export function use(id) { K = CFG[id]; TARGET = K.target; GATES = K.gates; ESC = K.esc; DOORS = K.doors; INS = K.ins; OUTS = K.outs; POP = K.pop; }
use('sillim');
const COLORS = 8;
export function create(world, seed, opt) { const g = prepare(world, seed, opt); let r; while (!(r = g.next()).done); return r.value; }
// 준비를 잘게 나눠서, 화면이 멈추지 않고 진행률을 보여줄 수 있게 한다
export function* prepare(world, seed = 1, opt = {}) { const id = opt.station || 'sillim'; use(id);
  let a = seed >>> 0; const rand = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const c0 = opt.clock || 8 * 3600 + 22 * 60, START = K.start, s = { id, world, rand, t: 0, clock: c0, people: [], events: [], phase: 'walk', stamina: 1, shoved: 0, bumps: 0, train: { st: 'away', t: K.away, x: 200, open: 0, n: 0 }, missed: 0, passed: false, door: -1, max: opt.max || K.max, ids: 1 };
  s.edge = edges(world); // 문마다 스크린도어 경계(곡선 승강장)
  const N = world.N, inB = new Uint8Array(N * 2), outB = new Uint8Array(N * 2), mark = (B, x0, x1, z0, z1, y, k = 1) => { for (let x = x0; x <= x1; x += .1) for (let z = z0; z <= z1; z += .1) { const n = world.node(x, z, y); if (n >= 0) B[n] = k; } };
  // 2 = 돌아가면 좋은 곳: 문 앞 줄 서는 자리, 개찰구 앞 복도의 반대쪽 차선(우측통행)
  for (const d of DOORS) for (const B of [inB, outB]) mark(B, doorX(d) - 1.8, doorX(d) + 1.8, s.edge[d] - 3.1, s.edge[d], 0, 2);
  K.marks(mark, inB, outB, ESC); for (const g of GATES) for (const l of g.lanes) g.ax === 'z' ? mark(l.in ? outB : inB, l.c - .36, l.c + .36, g.a0, g.a1, K.gy) : mark(l.in ? outB : inB, g.a0, g.a1, l.c - .36, l.c + .36, K.gy);
  if (!world.paths) { const p = { fIn: {}, fOut: [] }, all = DOORS.length + OUTS.length; let k = 0; for (const d of DOORS) { yield ['길 찾는 중', k++ / all]; p.fIn[d] = world.field([[doorX(d), s.edge[d] - 1.3, 0]], inB); } for (const o of OUTS) { yield ['길 찾는 중', k++ / all]; p.fOut.push(world.field([o], outB)); } world.paths = p; } s.fIn = world.paths.fIn; s.fOut = world.paths.fOut; s.guide = K.mode === 'in' ? s.fIn[TARGET] : s.fOut[0];
  s.me = body(s, START.x, START.z, START.y, { me: 1, face: START.face }); s.people.push(s.me); s.inside = [];
  if (opt.warm !== 0) { s.warm = 1; const n = K.warm ? (opt.warm || K.warm) * 30 : (K.away + 6) * 30 + 60; for (let i = 0; i < n; i++) { if (K.mode === 'out' && s.train.st === 'open') break; if (i % 40 === 0) yield ['사람 채우는 중', i / n]; step(s, { x: 0, z: 0 }); } s.warm = 0; s.t = 0; s.clock = c0; s.events.length = 0; s.shoved = s.bumps = s.missed = 0; }
  // 삼성: 탄 문 앞에 막 내려선 상태로 시작
  if (K.mode === 'out') { const d = opt.door ?? TARGET, m = s.me; s.door = d; m.x = m.px = doorX(d); m.z = m.pz = s.edge[d] - .45; m.y = m.fy = 0; m.vx = m.vz = m.kx = m.kz = 0; s.stamina = 1; world.way(s.guide, m.x, m.z - .6, 0, tmp); m.face = tmp.x > 0 ? 0 : Math.PI; }
  return s;
}
// 선로 쪽에서 안으로 훑어 처음 만나는 바닥이 승강장 끝이다
export const edges = world => Array.from({ length: 40 }, (_, d) => { let z = .4; while (z > -3 && !(world.lo[world.cell(doorX(d), z)] > -900)) z -= .05; return z + .2; });
function body(s, x, z, y, o) { return { id: s.ids++, x, z, y, fy: y, px: x, pz: z, vx: 0, vz: 0, m: 1, st: 'go', sp: 1.35 + s.rand() * .55, face: 0, look: s.rand() * COLORS | 0, h: .93 + s.rand() * .13, kind: '', t: 0, phase: s.rand() * 6, mad: 0, ...o }; }
const say = (s, type, text, b) => { if (!s.warm) s.events.push({ type, text, b }); };
function spawn(s) { if (s.people.length >= s.max) return; for (const g of INS) { if (s.rand() > g.r * DT) continue;
  const z = g.esc && ESC ? (s.rand() < .5 ? ESC.down[0] + .05 : ESC.down[1] - .05) : g.z + (s.rand() - .5) * 2, x = g.x + (g.esc ? 0 : (s.rand() - .5) * 2);
  if (s.world.node(x, z, g.y) < 0 || s.people.some(p => Math.hypot(p.x - x, p.z - z) < .5 && Math.abs(p.y - g.y) < 1)) continue;
  const k = s.rand(), b = body(s, x, z, g.y, { goal: POP[s.rand() * POP.length | 0] });
  if (k < .13) { b.kind = 'phone'; b.sp = .8; } else if (k < .27) { b.kind = 'stop'; b.sp = 1.5; } else if (k < .32) b.kind = 'case'; else if (k < .45) { b.kind = 'run'; b.sp = 2.9; } else if (k < .50) b.card = 1;
  if (g.esc) b.stand = s.rand() < .72 ? ESC.down[1] - .05 : s.rand() < .16 ? ESC.down[0] + .05 : 0; s.people.push(b); } }
const onEsc = b => ESC && b.x > ESC.x0 && b.x < ESC.x1 && b.y > 5.5 && b.z > 8.9 && b.z < 11.7 ? (b.z < 10.25 ? -1 : 1) : 0;
// 개찰구 안: a = 지나가는 방향 좌표, c = 통로 옆 방향 좌표
const O = { x: 'z', z: 'x' };
const gateOf = b => { if (Math.abs(b.y - K.gy) > .6) return null; for (const g of GATES) if (b[g.ax] > g.a0 - .12 && b[g.ax] < g.a1 + .12) for (const l of g.lanes) if (Math.abs(b[O[g.ax]] - l.c) < .37) return [g, l]; return null; };
const tmp = { x: 0, z: 0 }, HALT = ['어 여기가 아닌가', '아 맞다', '잠깐 톡 좀', '어디로 가야 되지'];
export const edgeAt = (s, x) => { const u = Math.max(0, Math.min(38.99, (40 - x) / 5)), i = u | 0; return s.edge[i] + (s.edge[i + 1] - s.edge[i]) * (u - i); }; // 이 x에서 승강장 끝 z
const rz = (s, b) => b.z - edgeAt(s, b.x);
export const boarding = s => s.train.open > .4 && s.me.y < .5 && rz(s, s.me) > -1.1 && Math.abs(s.me.x - doorX(Math.round((40 - s.me.x) / 5))) < 1;
const inCar = (s, x, z0, z = z0 - edgeAt(s, x)) => s.train.open > .6 && z > -.7 && z < 1.75 && Math.abs(x - doorX(Math.round((40 - x) / 5))) < (z < .3 ? .92 : 1.1);
function moveBody(s, b, dx, dz) { const w = s.world;
  if (b.y < .5 && rz(s, b) + dz > -.5) { // 열린 문과 차 안
    const nx = b.x + dx, nz = b.z + dz; if (b.me && nz - edgeAt(s, nx) > .72) return; if (inCar(s, nx, nz)) { b.x = nx; b.z = nz; b.fy = 0; return; } if (inCar(s, b.x, nz)) { b.z = nz; return; } if (inCar(s, nx, b.z)) { b.x = nx; return; } if (rz(s, b) > -.3) { if (dz < 0) b.z += dz; return; } }
  const e = onEsc(b); if (e) { const L = e > 0 ? ESC.down : ESC.up; const nx = b.x + dx; const n = w.node(nx, (L[0] + L[1]) / 2, b.y); if (n >= 0) { b.x = nx; b.fy = w.height(n); } b.z = Math.max(L[0], Math.min(L[1], b.z + dz)); return; }
  const g = gateOf(b); if (g) { const [G, l] = g, a = G.ax, c = O[a]; b[c] += (l.c - b[c]) * .3; const na = b[a] + (a === 'z' ? dz : dx), mid = (G.a0 + G.a1) / 2; if (l.stuck > 0 && l.who !== b.id && Math.abs(na - mid) < .6 && Math.abs(na - mid) < Math.abs(b[a] - mid)) return; b[a] = na; b.fy = K.gy; return; }
  const ox = b.x, oz = b.z; w.move(b, dx, dz, b.me ? .19 : .16); const n = gateOf(b); if (n && ((!b.me && n[1].in !== (b.st === 'go')) || n[1].occ?.some(o => o !== b && Math.abs(o[n[0].ax] - b[n[0].ax]) < .5))) { b.x = ox; b.z = oz; } }
export function step(s, input) {
  if (s.phase !== 'walk') return s; if (K !== CFG[s.id]) use(s.id); const { people: P, me, rand, world: w, train: T } = s; s.t += DT; s.clock += DT * CLOCK; train(s); if (s.phase !== 'walk') return s; spawn(s);
  for (const g of GATES) for (const l of g.lanes) { if (l.stuck > 0) l.stuck -= DT; l.occ = []; l.n = 0; } for (const b of P) { const g = gateOf(b); if (g) g[1].occ.push(b); }
  for (const b of P) if (b.lane) b.lane.n++;
  if (!s.warm) chaser(s);
  // 하려는 움직임
  for (const b of P) { b.px = b.x; b.pz = b.z; b.t += DT; if (b.mad > 0) b.mad -= DT; let ux = 0, uz = 0, sp = b.sp;
    if (b.me) { if (s.warm) continue; const L = Math.hypot(input.x, input.z), k = L > 1 ? 1 / L : 1; ux = input.x * k; uz = input.z * k; sp = WALK; if (L > .3) { const h = assist(b, ux, uz); if (h) { ux = h[0]; uz = h[1]; } } const p = input.push && s.stamina > .02 && true; b.push = p; s.stamina = Math.max(0, Math.min(1, s.stamina + (p ? -DT / 7 : DT / 4))); if (input.push && !p && s.stamina <= .02) b.push = false; b.m = p ? 7 : 1.15; if (p) sp *= .72; b.want = L; if (p) reach(s, b, L > .15 ? input.x / L : Math.cos(b.face), L > .15 ? input.z / L : Math.sin(b.face)); }
    else if (b.st === 'in') { ux = (b.hx - b.x) * 5; uz = (b.hz - b.z) * 5; sp = 1; b.m = 2.8; }
    else if (b.st === 'board') { const dx = doorX(b.goal); const z = rz(s, b); ux = z < -.45 ? (dx - b.x) * 1.4 : 0; uz = 1; sp = 1.5; b.m = 1.7; if (z > .62) { b.gone = 1; } if (T.open < .6) { b.st = 'go'; b.slot = null; } }
    else if (b.st === 'alight') { ux = (b.x - doorX(b.door)) * .5; uz = -1; sp = 1.7; b.m = 2; if (rz(s, b) < -1.15) { b.st = 'out'; b.m = 1.2; } }
    else if (b.st === 'wait') { ux = (b.slot.x - b.x) * 3; uz = (b.slot.z - b.z) * 3; const L = Math.hypot(ux, uz); if (L < .15) ux = uz = 0; else if (L > 1) { ux /= L; uz /= L; } sp = 1; b.m = 2.6; b.face = Math.PI / 2; }
    else { const F = b.st === 'out' ? s.fOut[b.goal] : s.fIn[b.goal], e = onEsc(b); if (((b.id + s.t * 30 | 0) & 3) === 0 || b.dx === undefined) { b.d = w.way(F, b.x, b.z, b.y, tmp); b.dx = tmp.x; b.dz = tmp.z; } ux = b.dx; uz = b.dz;
      if (e) { ux = e > 0 ? 1 : -1; uz = 0; if (b.stand) { ux = 0; uz = Math.max(-.35, Math.min(.35, (b.stand - b.z) * 3)); } }
      if (b.st === 'out' && b.y < .4 && b.door !== undefined && !(b.lazy > 1)) { const D = doorX(b.door); if (Math.abs(b.x - D) < 1.2 && rz(s, b) > -2.6 && (rz(s, b) > -.5 || w.free(b.x, b.z - .3, b.y, .17))) { ux = (D - b.x) * 1.5; uz = -1; } } // 내린 사람은 줄 사이로 곧장 빠져나온다
      const q = lineUp(s, b); if (q) { ux = q[0]; uz = q[1]; }
      if (b.kind === 'phone' && !q) uz += Math.sin(b.t * .9 + b.phase) * .35;
      const g = gateOf(b); if (g) { const v = b.st === 'go' ? g[0].inDir : -g[0].inDir; ux = g[0].ax === 'x' ? v : 0; uz = g[0].ax === 'z' ? v : 0; b.lane = null; } // 통로에 들어서면 끝까지 지나간다
      if (g && b.card && !b.carded && Math.abs(b[g[0].ax] - (g[0].a0 + g[0].a1) / 2) < .55) { b.carded = 1; g[1].stuck = 2.6; g[1].who = b.id; b.freeze = 2.6; say(s, 'card', '삑- 카드를 다시 대주세요', b); }
      if (b.freeze > 0) { b.freeze -= DT; ux = uz = 0; }
      if (b.st === 'out' && b.d < 1) b.gone = 1;
      if (b.st === 'go' && b.y < .4 && Math.abs(b.x - doorX(b.goal)) < 4.5 && !(b.nq > s.t)) queue(s, b);
      // 앞이 막히면 오른쪽으로 비켜 감
      if (!e && !q && !g && b.ahead) { const q = b.ahead; const sx = -uz * .7 * q, sz = ux * .7 * q; if (w.free(b.x + sx * .4, b.z + sz * .4, b.y, .17)) { ux += sx; uz += sz; } else if (w.free(b.x - sx * .4, b.z - sz * .4, b.y, .17)) { ux -= sx; uz -= sz; } } }
    if (b.chase) { const dx = me.x + me.vx * .3 - b.x, dz = me.z + me.vz * .3 - b.z, d = Math.hypot(dx, dz) || 1; ux = dx / d; uz = dz / d; sp = 3.9; b.m = 6; if (b.hit > s.t || (me.push && d < .6)) { b.chase = 0; b.sp = 3; s.chase.who = null; s.chase.n++; s.chase.at = s.t + 22 + rand() * 18; } else if ((b.chase -= DT) <= 0 || Math.abs(b.y - me.y) > 1) { b.chase = 0; s.chase.who = null; s.chase.at = s.t + 1.5; } }
    // 빌런 1. 뛰는 사람: 가는 길에 내가 있으면 비키지 않고 어깨로 치고 지나간다
    if (b.kind === 'run' && !b.chase && b.st !== 'wait' && !gateOf(b) && !onEsc(b)) { b.m = 2; const dx = me.x - b.x, dz = me.z - b.z, d = Math.hypot(dx, dz), L = Math.hypot(ux, uz) || 1; if (Math.abs(b.y - me.y) < 1 && d > .5 && d < 3.5 && (dx * ux + dz * uz) / (d * L) > .8 && !(b.hit > s.t)) { ux = ux / L * .6 + dx / d * .4; uz = uz / L * .6 + dz / d * .4; } }
    // 빌런 2. 앞에서 걷다가 갑자기 멈추는 사람: 내가 바로 뒤에 따라붙으면 멈춘다
    if (b.kind === 'stop' && b.st !== 'wait' && !gateOf(b) && !onEsc(b)) { if (b.hold > 0) { b.hold -= DT; ux = uz = 0; b.vx *= .5; b.vz *= .5; b.m = 5; if (b.hold <= 0) b.rest = 4 + rand() * 3; } else { b.m = 1.2; if (b.rest > 0) b.rest -= DT; else { const dx = b.x - me.x, dz = b.z - me.z, d = Math.hypot(dx, dz), mv = Math.hypot(me.vx, me.vz), front = d > .5 && d < 1.7 && mv > .8 && Math.abs(b.y - me.y) < 1 && (dx * me.vx + dz * me.vz) / (d * mv) > .75;
          if (rand() < DT * (front ? 4 : .08)) { b.hold = 1.6 + rand() * 1.8; if (d < 4) say(s, 'stop', HALT[rand() * HALT.length | 0], b); } } } }
    const k = b.me ? .35 : .22; b.vx += (ux * sp - b.vx) * k; b.vz += (uz * sp - b.vz) * k; const e = onEsc(b); if (b.me && !b.push) solid(s, b); const kx = b.kx || 0, kz = b.kz || 0; if (kx || kz) { const f = Math.hypot(kx, kz) < .05 ? 0 : 1 - DT * 4; b.kx = kx * f; b.kz = kz * f; } moveBody(s, b, (b.vx + kx + (e > 0 ? ESC.v : e < 0 ? -ESC.v : 0)) * DT, (b.vz + kz) * DT);
    if (e && !b.me) { const d = e > 0 ? -b.face : Math.PI - b.face; b.face += Math.atan2(Math.sin(d), Math.cos(d)) * .2; } // 에스컬레이터에서는 가는 쪽을 본다
    else if (Math.hypot(b.vx, b.vz) > .25 && b.st !== 'wait') { const f = Math.atan2(b.vz, b.vx); let d = f - b.face; d = Math.atan2(Math.sin(d), Math.cos(d)); b.face += d * .2; } b.y += (b.fy - b.y) * .4; b.ahead = 0; }
  collide(s); s.people = P.filter(b => !b.gone);
  // 실제로 움직인 속도. 막혀 있으면 걷는 시늉을 하지 않는다
  for (const b of P) { const e = onEsc(b), v = Math.hypot(b.x - b.px - (e > 0 ? ESC.v : e < 0 ? -ESC.v : 0) * DT, b.z - b.pz) / DT; b.mv = (b.mv || 0) + (Math.min(v, 3.2) - (b.mv || 0)) * .2; }
  // 막혀서 꼼짝 못 하는 사람은 멀리서 치움
  if ((s.t * 30 | 0) % 60 === 0) for (const b of s.people) { if (b.me || b.st === 'wait' || b.st === 'in') continue; const g = Math.hypot(b.x - (b.ox ?? 1e3), b.z - (b.oz ?? 1e3)); b.lazy = g < .3 ? (b.lazy || 0) + 1 : 0; b.ox = b.x; b.oz = b.z; if (b.lazy > 3 && Math.hypot(b.x - me.x, b.z - me.z) > 14) b.gone = 1; }
  const g = gateOf(me); if (g && !s.passed) { const v = K.mode === 'in' ? g[0].inDir : -g[0].inDir; if ((me[g[0].ax] - (g[0].a0 + g[0].a1) / 2) * v > .1 && (K.mode === 'out' || g[0] === GATES[0])) { s.passed = true; say(s, 'gate', '삑', me); } }
  if (K.mode === 'out' && Math.hypot(me.x - OUTS[0][0], me.z - OUTS[0][1]) < 1.3 && me.y > OUTS[0][2] - 1.4) { s.phase = 'done'; s.events.push({ type: 'exit' }); }
  return s;
}
// 밀기를 안 누르면 사람은 벽과 같다: 닿은 사람 쪽으로는 못 가고 옆으로 비껴가기만 한다. 틈이 몸보다 좁으면 못 지나간다
function solid(s, me) { const N = []; for (const p of s.people) if (p !== me && Math.abs(p.y - me.y) < .9 && Math.abs(p.x - me.x) < .7 && Math.abs(p.z - me.z) < .7) N.push(p);
  const hit = (vx, vz) => { let w = null, wd = 0; for (const p of N) { const ax = p.x - me.x, az = p.z - me.z, d = Math.hypot(ax, az), n = Math.hypot(ax - vx * DT, az - vz * DT); if (n < R * 2 - .005 && n < d - 1e-5 && R * 2 - n > wd) { wd = R * 2 - n; w = [ax / (d || 1), az / (d || 1)]; } } return w; };
  let { vx, vz } = me; for (let i = 0; i < 3; i++) { const h = hit(vx, vz); if (!h) { me.vx = vx; me.vz = vz; return; } const k = vx * h[0] + vz * h[1]; vx -= h[0] * k * 1.02; vz -= h[1] * k * 1.02; } me.vx = me.vz = 0; }
// 손 뻗어 밀기: 앞쪽 1m 안에 있는 사람을 밀어낸다. 서 있을 때는 보고 있는 쪽으로 민다
function reach(s, me, fx, fz) { for (const p of s.people) { if (p === me || Math.abs(p.y - me.y) > .9) continue; const dx = p.x - me.x, dz = p.z - me.z, d = Math.hypot(dx, dz) || 1; if (d > 1 || (dx * fx + dz * fz) / d < .5) continue;
    const v = p.st === 'in' ? 1 : 1.5, ax = fx * .65 + dx / d * .35, az = fz * .65 + dz / d * .35; p.kx = (p.kx || 0) + (ax * v - (p.kx || 0)) * .35; p.kz = (p.kz || 0) + (az * v - (p.kz || 0)) * .35; if (p.mad <= 0) { s.shoved++; p.mad = 2.2; say(s, 'shove', '', p); } } }
// 판마다 적어도 한 번은 뒤에서 뛰어와 부딪힌다: 내 등 뒤 트인 곳에 나타나서 곧장 달려온다
function chaser(s) { const { me, rand, world: w } = s, c = s.chase ??= { n: 0, at: 9 + rand() * 6, who: null }; if (c.who || s.t < c.at || c.n > 3 || onEsc(me) || gateOf(me) || me.y > K.chaseY || (K.mode === 'in' && boarding(s))) return; const v = Math.hypot(me.vx, me.vz), a0 = v > .4 ? Math.atan2(me.vz, me.vx) : me.face;
  for (let i = 0; i < 10; i++) { const a = a0 + Math.PI + (rand() - .5) * 1.5, d = 5 + rand() * 3, x = me.x + Math.cos(a) * d, z = me.z + Math.sin(a) * d; if (w.node(x, z, me.y) < 0 || !w.clearLine(me.x, me.z, x, z, me.y, .2) || s.people.some(p => Math.abs(p.y - me.y) < 1 && Math.hypot(p.x - x, p.z - z) < .5)) continue;
    const b = body(s, x, z, me.y, { ...(K.mode === 'in' ? { goal: TARGET } : { goal: 0, st: 'out' }), kind: 'run', sp: 3, chase: 5, face: a + Math.PI }); s.people.push(b); c.who = b; say(s, 'steps', '', b); return; } }
// 개찰구 앞에서는 덜 붐비는 통로를 골라 그 앞에 줄을 선다
function lineUp(s, b) { if (Math.abs(b.y - K.gy) > .6) return b.lane = null; for (const g of GATES) { const a = g.ax, c = O[a], L = g.lanes; if (b[c] < Math.min(L[0].c, L[L.length - 1].c) - 1.9 || b[c] > Math.max(L[0].c, L[L.length - 1].c) + 1.9) continue; const dir = b.st === 'go' ? g.inDir : -g.inDir, gap = dir < 0 ? b[a] - g.a1 : g.a0 - b[a]; if (gap < 0 || gap > 2.2) continue; const go = a === 'z' ? b.dz : b.dx; if (b.lane && !L.includes(b.lane)) b.lane = null; if (!b.lane && go * dir < .25) return null;
    if (!b.lane) { let bd = 1e9; for (const l of L) if (l.in === (b.st === 'go')) { const q = Math.abs(l.c - b[c]) * 1.2 + l.n * .5 + (l.stuck > 0 ? 1.5 : 0); if (q < bd) { bd = q; b.lane = l; } } }
    const d = b.lane.c - b[c], e = Math.abs(d), side = Math.sign(d) * .25; if (e > .3 && gap > .3 && !(a === 'z' ? s.world.free(b.x + side, b.z, b.y, .16) : s.world.free(b.x, b.z + side, b.y, .16))) return null; const u = Math.max(-1, Math.min(1, d * 3)), v = dir * (e < .18 ? 1 : gap > .55 ? .5 : 0); return a === 'z' ? [u, v] : [v, u]; } return b.lane = null; }
// 개찰구 바로 앞에서 그쪽으로 걸으면 가장 가까운 통로로 살짝 끌어준다
function assist(b, ux, uz) { if (Math.abs(b.y - K.gy) > .6 || gateOf(b)) return null; for (const g of GATES) { const a = g.ax, c = O[a], dir = K.mode === 'in' ? g.inDir : -g.inDir, gap = dir < 0 ? b[a] - g.a1 : g.a0 - b[a], v = (a === 'z' ? uz : ux) * dir; if (gap < -.1 || gap > .9 || v < .35) continue; let best = null, bd = .75; for (const l of g.lanes) if (l.in === (K.mode === 'in')) { const d = Math.abs(l.c - b[c]); if (d < bd) { bd = d; best = l; } } if (!best) continue; const d = Math.max(-1, Math.min(1, (best.c - b[c]) * 4)), f = bd > .2 && gap < .3 ? 0 : v; return a === 'z' ? [d, dir * f] : [dir * f, d]; } return null; }
function queue(s, b) { const D = doorX(b.goal); let best = null, bd = 1e9; s.slots ??= {}; const Q = s.slots[b.goal] ??= []; if (!Q.length) for (let k = 0; k < 5; k++) for (const e of [-1, 1]) for (const c of [0, 1]) { const x = D + e * (.95 + c * .52), z = s.edge[b.goal] - .75 - k * .54; if (s.world.free(x, z, 0, .15) && s.world.free(x, z - .3, 0, .1)) Q.push({ x, z, who: null, k: k + c * .4 }); }
  for (const q of Q) { if (q.who && !q.who.gone && q.who.slot === q) continue; if (q.k < bd) { bd = q.k; best = q; } }
  if (best && !s.world.clearLine(b.x, b.z, best.x, best.z, 0, .15)) { b.nq = s.t + .4; return; } // 줄 설 자리까지 벽이 있으면 길을 따라 더 간다
  if (best) { best.who = b; b.slot = best; b.st = 'wait'; } else b.goal = DOORS[s.rand() * DOORS.length | 0]; }
// 앞에 내가 있어도 안 비키고 치고 가는 사람: 셋 중 하나, 뛰는 사람, 내리는 사람
const rude = b => b.id % 3 === 0 || b.kind === 'run' || b.st === 'alight' || b.st === 'board';
const GRID = new Map();
function collide(s) { const P = s.people, me = s.me, C = .6; for (let it = 0; it < 3; it++) { GRID.clear(); for (const b of P) { const k = Math.floor(b.x / C) * 4096 + Math.floor(b.z / C); let g = GRID.get(k); if (!g) GRID.set(k, g = []); g.push(b); b.k = k; }
  for (const b of P) for (const o of NEAR) { const g = GRID.get(b.k + o); if (!g) continue; for (const q of g) { if (q.id <= b.id || Math.abs(q.y - b.y) > .9) continue; let dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz); if (d < 1e-3) { dx = .01; d = .01; }
    if (it === 0 && d < .85) { const bv = b.vx * dx + b.vz * dz, qv = -(q.vx * dx + q.vz * dz); if (bv > .3 && !(q.me && rude(b))) b.ahead = 1; if (qv > .3 && !(b.me && rude(q))) q.ahead = 1; }
    const o = R * 2 - d; if (o <= 0) continue; const t = b.m + q.m, nx = dx / d, nz = dz / d, c = Math.min(o, .09);
    // 밀기를 안 누른 나는 사람을 못 밀고 내가 밀린다. 벽에 막혀 못 밀릴 때만 상대가 멈춘다
    if ((b.me || q.me) && !me.push) { const g = b.me ? 1 : -1, z = b.me ? q : b, ox = me.x, oz = me.z; moveBody(s, me, -nx * g * c, -nz * g * c); const left = c - Math.hypot(me.x - ox, me.z - oz); if (left > .001) moveBody(s, z, nx * g * left, nz * g * left); }
    else { moveBody(s, b, -nx * c * q.m / t, -nz * c * q.m / t); moveBody(s, q, nx * c * b.m / t, nz * c * b.m / t); }
    if (b.me || q.me) { const z = b.me ? q : b; if (me.push && z.mad <= 0) { const ix = (z.x - me.x) * me.vx + (z.z - me.z) * me.vz; if (ix > 0) { s.shoved++; z.mad = 2.2; say(s, 'shove', '', z); } } else if (!me.push && z.st !== 'wait' && !(z.hit > s.t) && Math.hypot(z.vx, z.vz) > .7 && (me.x - z.x) * z.vx + (me.z - z.z) * z.vz > 0) { z.hit = s.t + 1.5; const v = Math.hypot(z.vx, z.vz), L = Math.hypot(me.x - z.x, me.z - z.z) || 1, k = z.chase ? 3 : z.kind === 'run' ? 2.4 : Math.min(2.2, v * 1.1); me.kx = ((me.x - z.x) / L * .5 + z.vx / v * .5) * k; me.kz = ((me.z - z.z) / L * .5 + z.vz / v * .5) * k; s.bumps++; say(s, 'bump', z.kind === 'run' ? '아 비켜요' : '', z); } } } } } }
const NEAR = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) NEAR.push(i * 4096 + j);
// 문마다 내리는 사람들. 삼성은 두 번에 나눠 쏟아진다
function unload(s, n) { const from = K.mode === 'out' ? [...Array(15).keys()] : DOORS; for (const d of from) { const D = doorX(d); for (let i = 0; i < n && s.people.length < s.max + 20; i++) { const k = s.rand(), x = D + (i % 3 - 1) * .5, z = s.edge[d] + .6 + (i / 3 | 0) * .5; if (s.people.some(p => Math.abs(p.x - x) < .4 && Math.abs(p.z - z) < .4 && p.y < .5)) continue; s.people.push(body(s, x, z, 0, { st: 'alight', door: d, goal: K.outPop[s.rand() * K.outPop.length | 0], sp: 1.3 + s.rand() * .6, ...(K.mode === 'out' ? k < .14 ? { kind: 'phone', sp: .85 } : k < .24 ? { kind: 'stop', sp: 1.5 } : k < .31 ? { kind: 'run', sp: 2.7 } : k < .36 ? { kind: 'case' } : k < .42 ? { card: 1 } : {} : {}) })); } } }
function train(s) { const T = s.train, me = s.me; T.t -= DT; const near = DOORS;
  if (T.st === 'away' && T.t <= 0) { T.st = 'arrive'; T.t = 6; T.n++; say(s, 'arrive', '열차가 들어옵니다'); }
  else if (T.st === 'arrive') { const u = Math.max(0, T.t / 6); T.x = -200 * u * u; if (T.t <= 0) { T.x = 0; T.st = 'open'; T.t = 14; say(s, 'open', '문이 열립니다');
    unload(s, K.wave); } }
  else if (T.st === 'open') { T.open = Math.min(1, T.open + DT / .8); if (K.mode === 'out' && T.t < 11.2 && !T.w2) { T.w2 = 1; unload(s, 4); } T.more ??= 0;
    if (T.t < 9.5 && T.more === 0) { T.more = 1; for (const b of s.people) if (b.st === 'wait') { b.st = 'board'; b.slot = null; }
      // 차 안에 이미 꽉 찬 사람들
      const d = Math.round((40 - me.x) / 5), D = doorX(d); if (K.mode === 'in' && d >= 0 && d < 40) for (let i = 0; i < 11; i++) { const r = i < 4 ? 0 : i < 7 ? 1 : 2, k = r === 1 ? i - 5 : (i - (r ? 7 : 0)) - 1.5, hx = D + k * .48, hz = s.edge[d] + .42 + r * .44; const b = body(s, hx, hz, 0, { st: 'in', hx, hz, goal: d }); s.people.push(b); } }
    if (T.t < 2.2 && !T.warn) { T.warn = 1; say(s, 'warn', '출입문 닫습니다'); }
    if (T.t <= 0) { T.st = 'close'; T.t = 1; } }
  else if (T.st === 'close') { T.open = Math.max(0, T.t); if (T.t <= .4 && !T.cut) { T.cut = 1; const d = Math.round((40 - me.x) / 5);
      if (K.mode === 'in' && me.y < .5 && rz(s, me) > .12 && !s.warm) { s.phase = 'done'; s.door = d; s.events.push({ type: 'board', text: doorName(d) }); return; }
      for (const b of s.people) { if (b.y > .5) continue; if (b === me) { if (rz(s, b) > -.45) b.z = edgeAt(s, b.x) - .5; continue; } if (rz(s, b) > -.2) b.gone = 1; else if (b.st === 'board') { b.st = 'go'; b.slot = null; } }
      if (K.mode === 'in' && me.y < .5 && !s.warm) { s.missed++; say(s, 'miss', '눈앞에서 놓침'); } }
    if (T.t <= 0) { T.open = 0; T.st = 'leave'; T.t = 7; T.more = T.warn = T.cut = T.w2 = 0; } }
  else if (T.st === 'leave') { const u = 1 - T.t / 7; T.x = 230 * u * u; if (T.t <= 0) { T.st = 'away'; T.t = K.gap || 42; T.x = -400; } } }
export const eta = s => s.train.st === 'away' ? (s.train.t + 6) * CLOCK : s.train.st === 'arrive' ? 1 : 0;
