// 모듈 3 규칙 검증: 칸별로 여러 판을 자동 플레이해서 시간, 멘탈, 사건을 확인
const Stage3 = require('../src/stage3-logic.js');
const stations = require('../src/data/stations.js');
const st = stations['2호선|삼성|종합운동장'];

// 그리기 코드도 가짜 캔버스로 돌려서 오류가 없는지 확인
global.self = global;
require('../src/stage3-render.js');
const fakeCtx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (k === 'measureText' ? () => ({ width: 50 }) : () => {})), set: (t, k, v) => { t[k] = v; return true; } });

// tapRate: 초당 연타 수, dodge: 막히면 옆 레인으로 피함, downCol: 계단에서 내려오는 쪽 이용
function play(doorNo, seed, opt) {
  const s = Stage3.create({ stationData: st, doorNo, seed, clockSec: 8 * 3600 + 57 * 60 });
  const dt = 1 / 60;
  let frames = 0, tapCool = 0, moveCool = 0, maxNpc = 0;
  const phaseTime = {};
  while (s.phase !== 'done' && frames < 60 * 400) {
    const input = {};
    tapCool -= dt; moveCool -= dt;
    if ((s.phase === 'alight' || s.phase === 'stairs') && tapCool <= 0) { input.tap = true; tapCool = 1 / opt.tapRate; }
    if (s.phase === 'run' && opt.dodge && moveCool <= 0) {
      const p = s.player;
      if (p.stuck && Math.abs(p.x - p.lane) < 0.05) {
        const free = (lane) => !s.npcs.some((n) => Math.round(n.x) === lane && n.z - p.z > -0.6 && n.z - p.z < 2.5);
        const opts = [p.lane - 1, p.lane + 1, p.lane - 2, p.lane + 2].filter((l) => l >= -2 && l <= 2 && free(l));
        if (opts.length) { input.move = Math.sign(opts[0] - p.lane); moveCool = 0.25; }
      }
    }
    if (s.phase === 'stairs' && opt.downCol && s.stair.col === 'up') input.move = -1;
    Stage3.step(s, dt, input);
    phaseTime[s.phase] = (phaseTime[s.phase] || 0) + dt;
    maxNpc = Math.max(maxNpc, s.npcs.length);
    if (frames % 15 === 0) global.Stage3Render.draw(fakeCtx, s, { timeScale: 2.5, stairSteps: Stage3.STAIR_STEPS });
    frames++;
  }
  return { finished: s.phase === 'done', realSec: s.time, phaseTime, maxNpc, ...Stage3.result(s) };
}

const doors = ['2-2', '3-2', '5-2', '6-2', '9-2'];
const players = {
  '잘하는 사람': { tapRate: 6, dodge: true },
  '보통 사람': { tapRate: 4.5, dodge: true },
  '손 놓은 사람': { tapRate: 3, dodge: false },
  '계단 내려오는 쪽': { tapRate: 6, dodge: true, downCol: true },
};
for (const [name, opt] of Object.entries(players)) {
  console.log(`\n[${name}]`);
  for (const d of doors) {
    const runs = [1, 2, 3, 4, 5].map((seed) => play(d, seed * 97, opt));
    const avg = (f) => (runs.reduce((a, r) => a + f(r), 0) / runs.length).toFixed(0);
    const late = runs.filter((r) => 8 * 3600 + 57 * 60 + r.gameSec + 60 > 9 * 3600).length;
    console.log(`${d} ${String(runs[0].meters).padStart(2)}m | 실제 ${avg((r) => r.realSec)}초 | 게임 ${avg((r) => r.gameSec)}초 | 멘탈 ${avg((r) => r.mental)} | 사건 ${avg((r) => r.events.length)} | 최대인원 ${avg((r) => r.maxNpc)} | 지각 ${late}/5 | 완료 ${runs.every((r) => r.finished)}`);
  }
}
const sample = play('5-2', 485, players['보통 사람']);
console.log('\n예시 사건:', sample.events.map((e) => e.text));
console.log('최악:', sample.worst && sample.worst.text);
