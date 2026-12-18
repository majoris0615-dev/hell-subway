// 차내(위에서 본 한 칸) 자동 플레이 검증
global.self = global;
const stations = require('../src/data/stations.js');
const Car = require('../src/car-logic.js');
global.Car = Car;
global.Stage3 = require('../src/stage3-logic.js');
require('../src/stage3-render.js');
require('../src/car-render.js');
const fake = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 50 }) : () => {})), set: (t, k, v) => { t[k] = v; return true; } });
const STAIRS = stations['2호선|삼성|종합운동장'].stairs;
const dt = 1 / 60;

function toward(p, x, y) {
  const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
  return d < 0.08 ? { x: 0, y: 0 } : { x: dx / d, y: dy / d };
}

const bots = {
  // 아무것도 안 함
  idle: () => ({}),
  // 문 앞에서 밀고 버티기만, 삼성에서 오른쪽으로
  door: (s) => {
    const p = s.player;
    if (s.arrived >= 10 && s.segPhase === 'stop' || s.arrived === 11) return { joy: { x: 1, y: 0 }, push: true };
    return { joy: toward(p, Car.CAR_W - 0.6, Car.DOORS[Car.nearestDoor(p.y)]), push: Car.doorsOpen(s) };
  },
  // 가방 챙기는 사람 앞에 서서 앉고, 선릉 지나면 일어나 계단 가까운 문으로
  smart: (s) => {
    const p = s.player;
    const goal = Car.DOORS.map((d, i) => ({ d, i })).filter((o) => STAIRS.includes(`${s.car}-${o.i + 1}`));
    if (s.arrived >= 10) {
      if (p.state === 'seat') return { sit: true };
      const g = goal.length ? goal.reduce((a, b) => (Math.abs(a.d - p.y) < Math.abs(b.d - p.y) ? a : b)).d : Car.DOORS[Car.nearestDoor(p.y)];
      if (s.arrived === 11 && Car.doorsOpen(s)) return { joy: toward(p, Car.CAR_W + 1, g), push: true };
      return { joy: toward(p, Car.CAR_W - 0.5, g), push: true };
    }
    if (p.state === 'seat') return {};
    if (s.canSit) return { sit: true };
    const free = s.seats.filter((x) => !x.who).sort((a, b) => Math.hypot(a.y - p.y, a.x - p.x) - Math.hypot(b.y - p.y, b.x - p.x))[0];
    if (free && Math.abs(free.y - p.y) < 3) {
      const fx = free.side < 0 ? 0.77 : Car.CAR_W - 0.77;
      return { joy: toward(p, fx, free.y), push: true };
    }
    const cand = s.seats.filter((x) => x.who && x.who.kind === 'npc' && x.who.dest - s.arrived === 1 && x.who.showsBag && !x.who.sleeper)
      .sort((a, b) => Math.abs(a.y - p.y) - Math.abs(b.y - p.y))[0];
    if (cand && Math.abs(cand.y - p.y) < 4) return { joy: toward(p, cand.side < 0 ? 0.77 : Car.CAR_W - 0.77, cand.y), push: true };
    return {};
  },
};

for (const [name, bot] of Object.entries(bots)) {
  console.log(`\n[${name}]`);
  for (const [seed, door] of [[11, '9-2'], [22, '3-3'], [33, '5-2'], [44, '7-1'], [55, '2-3']]) {
    const s = Car.create({ seed, doorNo: door, clockSec: 8 * 3600 + 31 * 60, mental: 90 });
    let f = 0, maxBodies = 0, t0 = Date.now();
    while (s.phase !== 'done' && f < 60 * 400) {
      Car.step(s, dt, bot(s));
      if (f % 30 === 0) CarRender.draw(fake, s, { now: f * 16, push: true, stairDoors: STAIRS, intro: f === 0 ? 'ride' : null });
      maxBodies = Math.max(maxBodies, s.bodies.length);
      f++;
    }
    const r = Car.result(s);
    console.log(`탄 문 ${door} → 내린 문 ${r.carry.exitDoorNo} | 실제 ${(f * dt).toFixed(0)}초 | 게임 ${Math.round(r.gameSec / 60)}분 | 멘탈 ${r.mental} | 앉음 ${r.carry.seatedStations}정거장 | 밀침 ${r.carry.ridePush} | 최대 인원 ${maxBodies} | 계산 ${Date.now() - t0}ms`);
    console.log('   ' + r.events.map((e) => e.text).join(' / '));
  }
}
