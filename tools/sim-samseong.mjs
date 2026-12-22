// 삼성역 자동 주행: node tools/sim-samseong.mjs [시작 씨앗] [판수] [push|calm] [내린 문 번호 0~39]
import fs from 'fs'; import zlib from 'zlib'; import { parse, World } from '../sillim/world.js'; import * as S from '../sillim/sim.js';
const b = zlib.gunzipSync(fs.readFileSync(new URL('../sillim/samseong.bin', import.meta.url))), w = new World(parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)));
const [s0 = 1, n = 2, mode = 'push', door = 4] = process.argv.slice(2), o = {};
for (let k = +s0; k < +s0 + +n; k++) { let t0 = performance.now(); const s = S.create(w, k, { station: 'samseong', door: +door }), load = performance.now() - t0; t0 = performance.now(); let i = 0, stuck = 0, lx = 0, lz = 0, tr = [], cnt = {}, mw = 0, mt = 0, ov = 0, pk = 0;
  for (; i < 30 * 170 && s.phase === 'walk'; i++) { const m = s.me; w.way(s.guide, m.x, m.z, m.y, o); if (i % 30 === 0) { stuck = Math.hypot(m.x - lx, m.z - lz) < .5 ? stuck + 1 : 0; lx = m.x; lz = m.z; }
    S.step(s, { x: o.x, z: o.z, push: mode === 'push' && stuck > 0 }); for (const e of s.events.splice(0)) cnt[e.type] = (cnt[e.type] || 0) + 1; pk = Math.max(pk, s.people.length);
    if (i % 30 === 0) for (const p of s.people) if (!p.me && p.st !== 'wait') { mt++; if (Math.hypot(p.vx, p.vz) > .6 && Math.hypot(p.x - p.px, p.z - p.pz) * 30 < .12) mw++; }
    if (i % 240 === 0) { tr.push(`${i / 30}s(${m.x.toFixed(0)},${m.z.toFixed(0)},${m.y.toFixed(1)})`); for (const p of s.people) for (const q of s.people) if (q.id > p.id && Math.abs(p.y - q.y) < .9) ov = Math.max(ov, 1 - Math.hypot(p.x - q.x, p.z - q.z) / S.R / 2); } }
  const by = {}; for (const p of s.people) by[p.st] = (by[p.st] || 0) + 1;
  console.log(`씨앗${k} ${mode} ${s.phase} ${(i / 30).toFixed(0)}초 찍힘 ${s.passed} 밀침 ${s.shoved} 치임 ${s.bumps} 최대 ${pk}명 제자리 ${(mw / mt * 100).toFixed(1)}% 겹침 ${(ov * 100).toFixed(0)}% 준비 ${load.toFixed(0)}ms 스텝 ${((performance.now() - t0) / i).toFixed(2)}ms ${JSON.stringify(cnt)} ${JSON.stringify(by)}\n  ${tr.join(' ')}`); }
