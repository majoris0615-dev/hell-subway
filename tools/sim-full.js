// 전체 출근 흐름 검증: 신림 줄 서기 → 탑승 → 차내 → 삼성 구간을 자동 플레이
global.self = global;
const stations = require('../src/data/stations.js');
global.SUBWAY_STATIONS = stations;
const Stage1 = require('../src/stage1-logic.js');
const Stage2 = require('../src/stage2-logic.js');
const Car = require('../src/car-logic.js');
const Stage3 = require('../src/stage3-logic.js');
Object.assign(global, { Stage1, Stage2, Car, Stage3 });
require('../src/stage3-render.js');
require('../src/stage1-render.js');
require('../src/stage2-render.js');
require('../src/car-render.js');
const fake = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 50 }) : () => {})), set: (t, k, v) => { t[k] = v; return true; } });

const SILLIM = stations['2호선|신림|봉천'];
const SAMSEONG = stations['2호선|삼성|종합운동장'];
const dt = 1 / 60;

function run(mod, R, s, bot) {
  let f = 0;
  while (s.phase !== 'done' && f < 60 * 300) {
    const input = bot(s, f);
    mod.step(s, dt, input);
    if (f % 20 === 0) R.draw(fake, s, { timeScale: mod.GAME_TIME_SCALE || 1, stairSteps: Stage3.STAIR_STEPS, now: f * 16, intro: f === 0 ? s.phase : null });
    f++;
  }
  return { r: mod.result(s), real: f * dt, done: s.phase === 'done' };
}

function play(seed, p) {
  let clock = 8 * 3600 + 30 * 60, mental = 100;
  const log = [];
  // 1. 줄 서기: 목표 문으로 이동
  const s1 = Stage1.create({ stationData: SILLIM, targetStairs: SAMSEONG.stairs, seed, clockSec: clock, mental, crowd: 1.45 });
  const target = p.targetDoor ? Stage1.toIdx(p.targetDoor) : Math.round(s1.x);
  const a = run(Stage1, Stage1Render, s1, (s) => ({ hold: Math.abs(s.x - target) < 0.1 ? 0 : Math.sign(target - s.x) }));
  clock += a.r.gameSec; mental = a.r.mental;
  const { doorNo, queueLen } = a.r.carry;
  // 2. 탑승
  let tc = 0;
  const s2 = Stage2.create({ queueLen, doorNo, seed: seed + 1, clockSec: clock, mental, crowd: 1.45 });
  const b = run(Stage2, Stage2Render, s2, (s) => {
    tc -= dt;
    if ((s.phase === 'push' || (p.early && s.phase === 'alight')) && tc <= 0) { tc = 1 / p.tapRate; return { tap: true }; }
    return {};
  });
  clock += b.r.gameSec; mental = b.r.mental;
  // 3. 차내
  const c = run(Car, CarRender, Car.create({ seed: seed + 2, doorNo, clockSec: clock, mental }), (s) => {
    const pl = s.player;
    if (!p.ride) return {};
    if (s.arrived === 11) { const ex = Car.CAR_W + 1 - pl.x, ey = Car.DOORS[Car.nearestDoor(pl.y)] - pl.y, ed = Math.hypot(ex, ey); return { joy: { x: ex / ed, y: ey / ed }, push: true }; }
    const tx = Car.CAR_W - 0.35, ty = Car.DOORS[Car.nearestDoor(pl.y)] + 0.55; // 문 옆 기둥 쪽에 붙어 버팀
    const dx = tx - pl.x, dy = ty - pl.y, d = Math.hypot(dx, dy);
    return { joy: d < 0.08 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d }, push: p.push && Car.doorsOpen(s) };
  });
  clock += c.r.gameSec; mental = c.r.mental;
  // 4. 삼성
  let tc3 = 0, mc = 0;
  const s3 = Stage3.create({ stationData: SAMSEONG, doorNo: c.r.carry.exitDoorNo, crowd: 1.45, seed: seed + 3, clockSec: clock, mental, skipAlight: true });
  const d = run(Stage3, Stage3Render, s3, (s) => {
    const input = {};
    tc3 -= dt; mc -= dt;
    if ((s.phase === 'alight' || s.phase === 'stairs' || s.phase === 'esc') && tc3 <= 0) { input.tap = true; tc3 = 1 / p.tapRate; }
    if (s.phase === 'esc' && s.esc.col === 'stand' && p.ride) input.move = -1;
    if (s.phase === 'run' && p.push && s.player.stuck && tc3 <= 0) { input.tap = true; tc3 = 1 / p.tapRate; }
    if (s.phase === 'run' && mc <= 0 && s.player.stuck && Math.abs(s.player.x - s.player.lane) < 0.05) {
      const pl = s.player;
      const free = (l) => !s.npcs.some((n) => Math.round(n.x) === l && n.z - pl.z > -0.6 && n.z - pl.z < 2.5);
      const o = [pl.lane - 1, pl.lane + 1].filter((l) => l >= -2 && l <= 2 && free(l));
      if (o.length) { input.move = o[0] - pl.lane; mc = 0.3; }
    }
    return input;
  });
  clock += d.r.gameSec; mental = d.r.mental;
  const arrive = clock + 60;
  return {
    doorNo, queueLen, attempts: b.r.carry.attempts, meters: d.r.meters, push: c.r.carry.ridePush + d.r.pushCount, depth: c.r.carry.exitDoorNo, seated: c.r.carry.seatedRide,
    real: [a.real, b.real, c.real, d.real].map((x) => x.toFixed(0)).join('+'),
    arrive, late: arrive > 9 * 3600, mental,
    done: a.done && b.done && c.done && d.done,
    events: [...a.r.events, ...b.r.events, ...c.r.events, ...d.r.events].length,
  };
}

const hh = (sec) => `${String(Math.floor(sec / 3600)).padStart(2, '0')}:${String(Math.floor(sec % 3600 / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
const profiles = {
  '잘함: 차내 대응, 밀기, 6/s': { targetDoor: '9-2', tapRate: 6, ride: true, push: true },
  '잘함 + 자리 앉기': { targetDoor: '3-3', tapRate: 6, ride: true, push: true, sit: true },
  '보통: 차내 대응, 밀기 안 함, 4.5/s': { targetDoor: '3-3', tapRate: 4.5, ride: true },
  '가운데 5-2, 대응+밀기 4.5/s': { targetDoor: '5-2', tapRate: 4.5, ride: true, push: true },
  '빠른하차 9-2 노림, 연타 6/s': { targetDoor: '9-2', tapRate: 6 },
  '빠른하차 3-3 노림, 연타 4.5/s': { targetDoor: '3-3', tapRate: 4.5 },
  '들어온 곳 그대로, 연타 6/s': { tapRate: 6 },
  '가운데 5-2, 연타 4.5/s': { targetDoor: '5-2', tapRate: 4.5 },
  '내리기 전에 누름, 연타 3/s': { targetDoor: '5-2', tapRate: 3, early: true },
};
for (const [name, p] of Object.entries(profiles)) {
  console.log(`\n[${name}]`);
  for (const seed of [11, 22, 33, 44]) {
    const r = play(seed, p);
    console.log(`문 ${r.doorNo} 줄 ${String(r.queueLen).padStart(2)} | 열차 ${r.attempts}번째 | 계단 ${r.meters}m | 실제 ${r.real}초 | 도착 ${hh(r.arrive)} ${r.late ? '지각' : '정시'} | 멘탈 ${r.mental} | 내린 문 ${r.depth}${r.seated ? '(앉음)' : ''} 밀침 ${r.push} | 사건 ${r.events} | 완료 ${r.done}`);
  }
}
