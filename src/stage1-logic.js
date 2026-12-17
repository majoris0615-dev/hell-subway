// 모듈 1 규칙: 신림 승강장에서 몇 번 칸 문 앞에 줄 설지 고르기 (옆에서 본 승강장)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Stage1 = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const DOORS = 40;              // 10칸 x 4문
  const WAIT = 15;               // 열차 도착까지(실제 초)
  const GAME_TIME_SCALE = 8;     // 승강장 대기 15초 = 게임 2분
  const WALK = 1.8;              // 걷는 속도(문/초)
  const WALK_CROWDED = 0.8;      // 계단 근처 사람 많은 곳 속도

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const toIdx = (doorNo) => { const [c, d] = doorNo.split('-').map(Number); return (c - 1) * 4 + (d - 1); };
  const toDoor = (idx) => `${Math.floor(idx / 4) + 1}-${(idx % 4) + 1}`;

  // ctx: { stationData(신림), targetStairs(삼성 계단 문 번호들), seed, clockSec, mental, crowd }
  function create(ctx) {
    const r = rng(ctx.seed || 1);
    const stairIdx = ctx.stationData.stairs.map(toIdx);
    const hintIdx = ctx.targetStairs.map(toIdx);
    const crowd = ctx.crowd == null ? 1.45 : ctx.crowd;
    // 문마다 줄 선 사람 수: 계단 가까운 문, 삼성 빠른하차 문이 길다
    const queues = [];
    for (let i = 0; i < DOORS; i++) {
      let q = 2 + crowd * 1.5 + r() * 2;
      if (stairIdx.some((s) => Math.abs(s - i) <= 2)) q += 4;
      if (hintIdx.some((s) => Math.abs(s - i) <= 1)) q += 3;
      queues.push(Math.max(1, Math.round(q)));
    }
    const enter = stairIdx[Math.floor(r() * stairIdx.length)];
    return {
      ctx, phase: 'pick', time: 0, extraGameSec: 0,
      mental: ctx.mental == null ? 100 : ctx.mental,
      x: enter, enterIdx: enter, stairIdx, hintIdx, queues,
      events: [], flash: null,
    };
  }

  function crowdedAt(s, x) { return s.stairIdx.some((i) => Math.abs(i - x) <= 1.5); }

  // input: { hold: -1|0|1 } 누르고 있는 방향
  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    if (input.hold) {
      const v = crowdedAt(s, s.x) ? WALK_CROWDED : WALK;
      s.x = Math.max(0, Math.min(DOORS - 1, s.x + input.hold * v * dt));
    }
    if (s.time >= WAIT) s.phase = 'done';
    return s;
  }

  function result(s) {
    const idx = Math.round(s.x);
    return {
      gameSec: Math.round(s.time * GAME_TIME_SCALE + s.extraGameSec),
      mental: Math.round(s.mental), events: s.events,
      carry: { doorNo: toDoor(idx), queueLen: s.queues[idx] },
    };
  }

  return { create, step, result, toDoor, toIdx, DOORS, WAIT, GAME_TIME_SCALE };
});
