// 모듈 2 규칙: 신림역 탑승 (내리는 사람 기다렸다가 연타로 밀고 타기)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Stage2 = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const GAME_TIME_SCALE = 2;
  const ARRIVE = 1.6;       // 열차 들어오고 문 열리기까지
  const ALIGHT = 2.2;       // 내리는 사람 나오는 시간
  const PUSH = 6;           // 문 닫히기까지
  const CLOSING = 1.6;      // 닫힘 경고 구간
  const NEXT_TRAIN = 180;   // 못 타면 다음 열차까지(게임 초)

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

  // ctx: { queueLen, doorNo, seed, clockSec, mental, crowd }
  function create(ctx) {
    const r = rng(ctx.seed || 1);
    const s = {
      ctx, rand: r, time: 0, extraGameSec: 0,
      mental: ctx.mental == null ? 100 : ctx.mental,
      queueLen: ctx.queueLen || 6, attempt: 1,
      events: [], flash: null, logged: {},
    };
    resetTrain(s);
    return s;
  }

  function resetTrain(s) {
    s.phase = 'arrive';
    s.phaseTime = 0;
    s.gauge = 0;
    s.pushLeft = PUSH;
    s.block = 0;            // 문 앞 버티는 사람 남은 시간
    s.blockTimer = 0.8 + s.rand() * 1.2;
    s.shoveWarn = 0; s.shoveTimer = 1.5 + s.rand() * 1.5; s.shoveSide = 1; s.shoveFlash = 0;
    s.dashDone = s.rand() > 0.45; // 약 절반 확률로 문 닫힐 때 뛰어드는 사람 등장
    s.dash = 0;
  }

  function addEvent(s, kind, text, penalty, once) {
    if (once) { if (s.logged[once]) { s.flash = { kind, text, until: s.time + 1 }; return; } s.logged[once] = true; }
    if (penalty > 0) s.events.push({ t: s.time, kind, text, penalty });
    s.flash = { kind, text, until: s.time + 1.3 };
  }
  function loseMental(s, v) { s.mental = Math.max(0, s.mental - v); }

  // 줄 길이가 길수록, 안이 꽉 찰수록 한 번 누를 때 덜 들어감
  function tapGain(s) {
    const crowd = s.ctx.crowd == null ? 1.45 : s.ctx.crowd;
    return Math.max(4.5, 12 - s.queueLen * 0.35 - (crowd - 1) * 4);
  }

  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    s.phaseTime += dt;

    if (s.phase === 'arrive') {
      if (s.phaseTime >= ARRIVE) { s.phase = 'alight'; s.phaseTime = 0; }
      return s;
    }
    if (s.phase === 'alight') {
      // 내리기 전에 타려고 하면 눈총
      if (input.tap) {
        loseMental(s, 1);
        s.gauge = Math.max(0, s.gauge - 4);
        addEvent(s, 'hit', '내리기도 전에 타려다 눈총 받음', 3, 'early');
      }
      if (s.phaseTime >= ALIGHT) { s.phase = 'push'; s.phaseTime = 0; }
      return s;
    }
    if (s.phase === 'fail') {
      if (s.phaseTime >= 1.4) {
        s.attempt += 1;
        s.queueLen += 3;
        resetTrain(s);
      }
      return s;
    }

    // push
    s.pushLeft -= dt;

    // 문 앞 버티는 사람: 누를 때 반만 들어감
    s.blockTimer -= dt;
    if (s.blockTimer <= 0 && s.block <= 0) {
      s.block = 1.6; s.blockTimer = 99;
      addEvent(s, 'stuck', '문 앞에서 안 비켜주는 사람', 3, 'block');
    }
    if (s.block > 0) s.block -= dt;

    // 옆에서 밀고 들어오는 사람: 0.5초 예고 후 게이지 깎음
    s.shoveTimer -= dt;
    if (s.shoveTimer <= 0 && s.shoveWarn <= 0) { s.shoveWarn = 0.5; s.shoveSide = s.rand() < 0.5 ? -1 : 1; s.shoveTimer = 99; }
    if (s.shoveWarn > 0) {
      s.shoveWarn -= dt;
      if (s.shoveWarn <= 0) {
        s.gauge = Math.max(0, s.gauge - 18); loseMental(s, 3); s.shoveFlash = 0.6;
        s.shoveTimer = 1.8 + s.rand() * 1.5;
        addEvent(s, 'hit', '옆에서 밀고 들어온 사람에게 새치기당함', 5, 'shove');
      }
    }
    if (s.shoveFlash > 0) s.shoveFlash -= dt;

    // 문 닫힐 때 뛰어드는 사람: 문이 다시 열림
    if (!s.dashDone && s.pushLeft < 1.0) {
      s.dashDone = true; s.dash = 0.8;
      s.pushLeft += 2.5; s.extraGameSec += 10;
      addEvent(s, 'info', '문 닫힐 때 뛰어든 사람 때문에 문이 다시 열림', 2, 'dash');
    }
    if (s.dash > 0) s.dash -= dt;

    s.gauge -= 5 * dt;
    if (input.tap) s.gauge += tapGain(s) * (s.block > 0 ? 0.5 : 1);
    s.gauge = Math.max(0, s.gauge);

    if (s.gauge >= 100) { s.phase = 'done'; return s; }
    if (s.pushLeft <= 0) {
      if (s.attempt >= 3) {
        addEvent(s, 'info', '세 번째 열차에 겨우 끼어 탐', 0);
        s.phase = 'done';
        return s;
      }
      s.phase = 'fail'; s.phaseTime = 0;
      s.extraGameSec += NEXT_TRAIN; loseMental(s, 8);
      addEvent(s, 'hit', `못 타고 다음 열차를 기다림 (${s.attempt}번째)`, 20);
    }
    return s;
  }

  function result(s) {
    let worst = null;
    for (const e of s.events) if (!worst || e.penalty > worst.penalty) worst = e;
    return {
      gameSec: Math.round(s.time * GAME_TIME_SCALE + s.extraGameSec),
      mental: Math.round(s.mental), events: s.events, worst,
      carry: { attempts: s.attempt },
    };
  }

  return { create, step, result, GAME_TIME_SCALE, PUSH, CLOSING, ARRIVE, ALIGHT };
});
