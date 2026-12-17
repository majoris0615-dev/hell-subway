// 차내 규칙: 신림 → 삼성 11정거장. 달리는 중엔 툭툭 치는 사람·급정거, 역에선 밀려들어옴·빈자리 쟁탈·문 쪽으로 비집기
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Ride = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const STATIONS = ['신림', '봉천', '서울대입구', '낙성대', '사당', '방배', '서초', '교대', '강남', '역삼', '선릉', '삼성'];
  const MOVE = 1.4;          // 사건 없을 때 역 사이 달리는 시간(실제 초)
  const STOP = 1.0;          // 사건 없을 때 역에 서 있는 시간(실제 초)
  const EV_PAD = 1.0;        // 사건이 끝난 뒤 다음으로 넘어가기 전 여유
  const STATION_SEC = 120;   // 한 정거장 게임 시간(초)
  const SURGE = { '사당': '사당에서 사람들이 몰려 들어옴', '교대': '교대에서 환승객이 밀려 들어옴', '강남': '강남에서 타는 사람이 더 많음' };
  const JABS = [['백팩', '앞사람 백팩에 얼굴을 맞음'], ['팔꿈치', '휴대폰 보는 사람 팔꿈치에 옆구리 찔림'], ['우산', '젖은 장우산이 바지에 닿음']];
  const MAX_DEPTH = 3;       // 0 = 문 바로 앞, 3 = 객차 안쪽(좌석 앞)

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
    const s = {
      ctx, rand: rng(ctx.seed || 1), phase: 'ride', time: 0, pos: 0,
      seg: 0, segPhase: 'move', segT: 0, ev: null,
      depth: 0, seated: false, pushCount: 0, squeezeTaps: 0,
      gameAdded: 0, mental: ctx.mental == null ? 100 : ctx.mental,
      events: [], flash: null, arrived: 0, logged: {}, seen: {},
    };
    planMove(s);
    return s;
  }

  function addEvent(s, kind, text, penalty, once) {
    if (once) { if (s.logged[once]) { s.flash = { kind, text, until: s.time + 1 }; return; } s.logged[once] = true; }
    if (penalty > 0) s.events.push({ t: s.time, kind, text, penalty });
    s.flash = { kind, text, until: s.time + 1.2 };
  }
  function say(s, kind, text) { s.flash = { kind, text, until: s.time + 0.9 }; }
  function loseMental(s, v) { s.mental = Math.max(0, s.mental - v); }

  // 달리는 중 일어날 일 하나 정하기
  function planMove(s) {
    const r = s.rand();
    s.ev = null;
    if (s.seg === 0 && !s.seated && r < 0.45) s.ev = { type: 'seat', at: 0.25, side: s.rand() < 0.5 ? -1 : 1 };
    else if (r < 0.5) s.ev = { type: 'jab', at: 0.3 + s.rand() * 0.3, side: s.rand() < 0.5 ? -1 : 1, what: JABS[Math.floor(s.rand() * JABS.length)] };
    else if (r < 0.7 && !s.seated) s.ev = { type: 'brake', at: 0.4 };
  }
  // 역에서 일어날 일 하나 정하기
  function planStop(s) {
    const name = STATIONS[s.arrived];
    s.ev = null;
    if (SURGE[name]) s.ev = { type: 'surge', at: 0.2, text: SURGE[name] };
    else if (!s.seated && s.arrived < 9 && s.rand() < 0.3) s.ev = { type: 'seat', at: 0.3, side: s.rand() < 0.5 ? -1 : 1 };
    else if (s.rand() < 0.15) s.ev = { type: 'surge', at: 0.2, text: `${name}에서 밀고 타는 사람` };
    // 앞 열차와의 간격 조정
    if (s.rand() < 0.15) { s.gameAdded += 60; addEvent(s, 'info', `${name}: 앞 열차와의 간격 조정으로 잠시 정차`, 3); }
  }

  function startEvent(s, ev) {
    ev.live = true;
    // 처음 보는 사건은 더 길게 기다려 줌
    const first = !s.seen[ev.type]; s.seen[ev.type] = true;
    const slow = first ? 1.5 : 1;
    if (ev.type === 'jab') ev.warn = 1.4 * slow;
    if (ev.type === 'brake') ev.warn = 1.3 * slow;
    if (ev.type === 'surge') {
      ev.meter = 60; ev.left = 2.4;
      if (s.seated) { loseMental(s, 2); say(s, 'stuck', '앉아 있어도 무릎 앞까지 사람이 밀려옴'); ev.done = true; }
    }
    if (ev.type === 'seat') { ev.count = 0; ev.left = 2.2 * slow; }
  }

  function stepEvent(s, dt, input) {
    const ev = s.ev;
    stepEventInner(s, dt, input, ev);
    if (ev.done) ev.endT = s.segT;
  }

  function stepEventInner(s, dt, input, ev) {
    if (ev.type === 'jab') {
      if (input.move === -ev.side) {
        ev.done = true; say(s, 'info', `${ev.what[0]} 피함`);
        return;
      }
      ev.warn -= dt;
      if (ev.warn <= 0) {
        ev.done = true;
        const hurt = s.seated ? 2 : 4;
        loseMental(s, hurt);
        addEvent(s, 'hit', ev.what[1], hurt, null);
      }
    } else if (ev.type === 'brake') {
      if (input.tap) { ev.done = true; say(s, 'info', '손잡이 잡음'); return; }
      ev.warn -= dt;
      if (ev.warn <= 0) {
        ev.done = true; loseMental(s, 4);
        s.depth = Math.min(MAX_DEPTH, s.depth + 1);
        addEvent(s, 'hit', '급정거에 옆 사람들과 한쪽으로 쏠림', 4, null);
      }
    } else if (ev.type === 'surge') {
      ev.left -= dt;
      ev.meter -= 32 * dt;
      if (input.tap) ev.meter += 12;
      if (ev.meter <= 0) {
        ev.done = true; loseMental(s, 5);
        s.depth = Math.min(MAX_DEPTH, s.depth + 1);
        addEvent(s, 'stuck', `${ev.text}, 안쪽으로 밀려남`, 5, null);
      } else if (ev.left <= 0) {
        ev.done = true; loseMental(s, 1); say(s, 'info', '문 앞에서 버텼다');
      }
    } else if (ev.type === 'seat') {
      if (input.move === ev.side) ev.count += 1;
      ev.left -= dt;
      if (ev.count >= 3) {
        ev.done = true; s.seated = true; s.depth = MAX_DEPTH;
        addEvent(s, 'info', '빈자리 쟁탈 성공, 대신 문에서 멀어짐', 0);
      } else if (ev.left <= 0) {
        ev.done = true; loseMental(s, 3);
        addEvent(s, 'hit', '눈앞의 빈자리를 옆 사람이 먼저 차지함', 3, 'seatlost');
      }
    }
  }

  // 사건이 있으면 사건이 끝나고 여유를 둔 뒤 넘어감
  function segLen(s, base) {
    const ev = s.ev;
    if (!ev) return base;
    if (!ev.done) return Infinity;
    return Math.max(base, (ev.endT || 0) + EV_PAD);
  }

  // input: { move: -1|0|1, tap }
  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    s.segT += dt;
    if (s.seated) s.mental = Math.min(100, s.mental + 1.2 * dt);

    const ev = s.ev;
    if (ev && !ev.done) {
      if (!ev.live && s.segT >= ev.at) startEvent(s, ev);
      if (ev.live && !ev.done) { stepEvent(s, dt, input); input = {}; }
    }

    // 사건 없는 정차 중 가운데 연타: 문 쪽으로 비집기 / 앉아 있으면 일어나기
    if (s.segPhase === 'stop' && input.tap && (!s.ev || s.ev.done || !s.ev.live)) {
      if (s.seated) { s.seated = false; say(s, 'info', '자리에서 일어남'); }
      else if (s.depth > 0) {
        s.squeezeTaps += 1;
        if (s.squeezeTaps >= 4) {
          s.squeezeTaps = 0; s.depth -= 1; s.pushCount += 1;
          say(s, 'push', `문 쪽으로 비집고 나감 (오늘 ${s.pushCount}명째)`);
        }
      }
    }

    if (s.segPhase === 'move') {
      const len = segLen(s, MOVE);
      s.pos = s.seg + Math.min(0.95, s.segT / (isFinite(len) ? len : s.segT + 1.5));
      if (s.segT >= segLen(s, MOVE)) {
        s.seg += 1; s.arrived = s.seg; s.pos = s.seg;
        s.gameAdded += STATION_SEC;
        s.segPhase = 'stop'; s.segT = 0; s.squeezeTaps = 0;
        if (s.arrived >= STATIONS.length - 1) { s.phase = 'done'; return s; }
        planStop(s);
      }
    } else if (s.segT >= segLen(s, STOP)) {
      s.segPhase = 'move'; s.segT = 0;
      planMove(s);
    }
    return s;
  }

  function result(s) {
    let worst = null;
    for (const e of s.events) if (!worst || e.penalty > worst.penalty) worst = e;
    return {
      gameSec: Math.round(s.gameAdded), mental: Math.round(s.mental), events: s.events, worst,
      carry: { rideDepth: s.depth, ridePush: s.pushCount, seatedRide: s.seated },
    };
  }

  return { create, step, result, STATIONS, MAX_DEPTH, GAME_TIME_SCALE: 1 };
});
