// 차내 연출 규칙: 신림 → 삼성 11정거장, 역마다 사건 (플레이 없음, 누르면 빨리 감기)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ride = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const STATIONS = ['신림', '봉천', '서울대입구', '낙성대', '사당', '방배', '서초', '교대', '강남', '역삼', '선릉', '삼성'];
  const PER_STATION = 1.4;   // 한 정거장 연출 시간(실제 초)
  const STATION_SEC = 120;   // 한 정거장 게임 시간(초)

  // 역에 도착할 때 고정으로 일어나는 일 (혼잡 구간)
  const FIXED = {
    '사당': ['사당에서 사람들이 몰려 들어옴', 5],
    '방배': ['사당에서 방배 구간, 혼잡도 최고 구간', 3],
    '교대': ['교대에서 환승객이 밀려 들어옴', 4],
    '강남': ['강남에서 내리는 사람보다 타는 사람이 많음', 5],
  };
  // 아무 역에서나 확률로
  const RANDOM = [
    ['앞 열차와의 간격 조정을 위해 잠시 정차', 0, 60, 0.18],
    ['옆 사람이 큰 소리로 통화를 시작함', 3, 0, 0.14],
    ['앞사람 백팩이 얼굴에 닿음', 3, 0, 0.14],
    ['급정거에 옆 사람에게 밟힘', 4, 0, 0.08],
  ];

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

  function create(ctx) {
    return {
      ctx, rand: rng(ctx.seed || 1), phase: 'ride', time: 0, pos: 0, fast: 0,
      gameAdded: 0, mental: ctx.mental == null ? 100 : ctx.mental,
      events: [], flash: null, arrived: 0,
    };
  }

  function arrive(s, idx) {
    const name = STATIONS[idx];
    s.gameAdded += STATION_SEC;
    const fixed = FIXED[name];
    if (fixed) {
      s.mental = Math.max(0, s.mental - fixed[1]);
      s.events.push({ t: s.time, kind: 'stuck', text: fixed[0], penalty: fixed[1] });
      s.flash = { kind: 'stuck', text: fixed[0], until: s.time + 1.3 };
    }
    for (const [text, mental, sec, p] of RANDOM) {
      if (idx < STATIONS.length - 1 && s.rand() < p) {
        s.mental = Math.max(0, s.mental - mental);
        s.gameAdded += sec;
        s.events.push({ t: s.time, kind: sec ? 'info' : 'hit', text: `${name}: ${text}`, penalty: mental + sec / 20 });
        s.flash = { kind: sec ? 'info' : 'hit', text, until: s.time + 1.3 };
        break;
      }
    }
  }

  // input.tap: 빨리 감기
  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    if (input.tap) s.fast = 0.6;
    if (s.fast > 0) s.fast -= dt;
    s.pos += (dt / PER_STATION) * (s.fast > 0 ? 3 : 1);
    while (s.arrived < Math.min(Math.floor(s.pos), STATIONS.length - 1)) {
      s.arrived += 1;
      arrive(s, s.arrived);
    }
    if (s.pos >= STATIONS.length - 1 + 0.6) s.phase = 'done';
    return s;
  }

  function result(s) {
    let worst = null;
    for (const e of s.events) if (!worst || e.penalty > worst.penalty) worst = e;
    return { gameSec: Math.round(s.gameAdded), mental: Math.round(s.mental), events: s.events, worst, carry: {} };
  }

  return { create, step, result, STATIONS };
});
