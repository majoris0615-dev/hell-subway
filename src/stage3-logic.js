// 모듈 3 규칙: 삼성역 하차 → 계단까지 인파 뚫기 → 계단 오르기 (그리기와 분리된 순수 로직)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Stage3 = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const CAR_LEN = 20;          // 한 칸 길이(m)
  const RUN_SPEED = 2.2;       // 플레이어 기본 속도(m/s, 실제 플레이 시간 기준)
  const GAME_TIME_SCALE = 2.0; // 플레이 1초 = 게임 2초
  const LANE_CHANGE_SPEED = 5; // 레인 이동 속도(레인/초)
  const MIN_DISTANCE = 18;     // 계단 바로 앞에서 내려도 최소 이동 거리(m)
  const STAIR_STEPS = 18;
  const ESC_STEPS = 26;   // 대합실 → 지상 출구 에스컬레이터
  const ESC_SPEED = 1.4;  // 서 있어도 올라가는 속도(칸/초)      // 계단 칸 수
  const PLAYER_HALF = 0.3;
  const MAX_LANE = 2;          // 레인 -2 ~ 2 (5개)
  const FUNNEL = 7;            // 계단 앞 몇 m부터 바깥 레인이 난간으로 막히는지
  const GAP = 0.85;            // 사람 사이 최소 간격(m)
  const FAIL_ALIGHT_SEC = 240; // 못 내리면 다음 역 갔다 오는 시간(게임 초)

  // 시드 고정 난수 (같은 시드면 같은 판)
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

  // 칸-문 번호를 승강장 위치(m)로
  function doorPos(doorNo) {
    const [car, door] = doorNo.split('-').map(Number);
    return (car - 1) * CAR_LEN + 2 + (door - 1) * ((CAR_LEN - 4) / 3);
  }

  // 내린 문에서 가장 가까운 계단과 거리
  function nearestStair(doorNo, stairs) {
    const p = doorPos(doorNo);
    let best = null;
    for (const s of stairs) {
      const d = Math.abs(doorPos(s) - p);
      if (!best || d < best.meters) best = { stairDoor: s, meters: d };
    }
    return best;
  }

  const HAIR = ['#2C2C2C', '#444444', '#412402', '#633806', '#712B13', '#5E5E5E', '#B3B3B3'];
  const SHIRT = ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#854F0B', '#27500A', '#0C447C', '#2C2C2C', '#D1D1D1'];

  // 사람 종류. label은 사건 문구에 그대로 들어감
  const TYPES = {
    walker:   { speed: [0.9, 1.4], label: '느리게 걷는 사람' },
    phone:    { speed: [0.45, 0.7], label: '폰 보며 걷는 사람' },
    stopper:  { speed: [1.1, 1.5], label: '갑자기 멈추는 사람' },
    oncoming: { speed: [-1.4, -1.0], label: '반대로 걸어오는 사람' },
    backpack: { speed: [1.0, 1.35], label: '백팩 멘 사람' },
    drunk:    { speed: [0.7, 0.9], label: '술 냄새 풍기는 사람' },
    carrier:  { speed: [0.7, 0.9], label: '캐리어 끄는 사람' },
    caller:   { speed: [0.75, 1.05], label: '큰 소리로 통화하는 사람' },
    tourist:  { speed: [0.75, 1.0], label: '단체 방문객' },
    shover:   { speed: [2.7, 3.0], label: '뒤에서 밀치는 사람' },
  };
  const WEIGHTS = [['walker', 7], ['phone', 2], ['stopper', 1.5], ['oncoming', 0.8], ['backpack', 1.0],
                   ['drunk', 0.6], ['carrier', 0.7], ['caller', 0.7], ['tourist', 0.5]];

  function makeNpc(r, id, type, z, lane, extra) {
    const t = TYPES[type];
    return Object.assign({
      id, type, z, prevZ: z, lane, x: lane,
      speed: t.speed[0] + r() * (t.speed[1] - t.speed[0]),
      look: {
        hair: HAIR[Math.floor(r() * HAIR.length)],
        shirt: SHIRT[Math.floor(r() * SHIRT.length)],
        hairStyle: Math.floor(r() * 3),
        tall: 0.9 + r() * 0.2,
      },
      tail: type === 'carrier' ? 0.9 : 0,           // 캐리어가 뒤로 차지하는 길이
      stopTimer: 1 + r() * 3, stopPhase: 'walk',   // 멈추는 사람
      swingTimer: 1 + r() * 2.5, swingPhase: 'idle', // 백팩 회전
      hitDone: false, stuckTime: 0, bumped: false, exposure: 0, logged: false,
    }, extra || {});
  }

  function laneOf(x) { return Math.max(-MAX_LANE, Math.min(MAX_LANE, Math.round(x))); }

  function wallAt(s, lane, z, pad) {
    for (const w of s.walls) {
      if (lane + 0.3 > w.x0 && lane - 0.3 < w.x1 && z > w.z0 - (pad || 0) && z < w.z1) return w;
    }
    return null;
  }

  function freeSpot(s, lane, z) {
    if (wallAt(s, lane, z, 0.5)) return false;
    for (const n of s.npcs) if (laneOf(n.lane) === lane && Math.abs(n.z - z) < GAP + n.tail) return false;
    return true;
  }

  function pickType(r) {
    const total = WEIGHTS.reduce((a, w) => a + w[1], 0);
    let pick = r() * total;
    for (const [k, w] of WEIGHTS) { if ((pick -= w) < 0) return k; }
    return 'walker';
  }

  // 사람 채우기: 계단 쪽으로 갈수록 빽빽하게
  function populate(s, r, count, zMin, zMax, fromSide) {
    let id = s.npcs.length + 1;
    for (let i = 0; i < count; i++) {
      const type = pickType(r);
      for (let tries = 0; tries < 8; tries++) {
        const z = zMax - (zMax - zMin) * Math.pow(r(), 1.4);
        const lane = Math.floor(r() * 5) - 2;
        if (type === 'tourist') {
          // 단체: 옆 레인까지 4명이 같이 다니고 같이 멈춤
          const group = { stopTimer: 2 + r() * 2, stopPhase: 'walk' };
          const shirt = SHIRT[Math.floor(r() * SHIRT.length)];
          const base = Math.max(-2, Math.min(1, lane));
          const spots = [[base, z], [base + 1, z], [base, z - 0.9], [base + 1, z - 0.9]];
          if (!spots.every(([l, zz]) => freeSpot(s, l, zz))) continue;
          spots.forEach(([l, zz], k) => {
            const n = makeNpc(r, id++, 'tourist', zz, l, { group, leader: k === 0 });
            n.look.shirt = shirt;
            n.speed = 0.85;
            if (fromSide) n.x = l > 0 ? 3 : -3;
            s.npcs.push(n);
          });
          break;
        }
        if (!freeSpot(s, lane, z)) continue;
        const n = makeNpc(r, id++, type, z, lane);
        if (fromSide) n.x = lane >= 0 ? 3 : -3;
        s.npcs.push(n);
        break;
      }
    }
  }

  function create(ctx) {
    const st = ctx.stationData;
    const near = nearestStair(ctx.doorNo, st.stairs);
    const meters = Math.max(MIN_DISTANCE, near.meters);
    const r = rng(ctx.seed || 1);
    const crowd = ctx.crowd == null ? 1.45 : ctx.crowd; // 열차 혼잡도 (1.45 = 145%)
    const s = {
      ctx, phase: 'alight', meters, stairDoor: near.stairDoor, crowd,
      time: 0, stun: 0, extraGameSec: 0, rand: r,
      mental: ctx.mental == null ? 100 : ctx.mental,
      mentalStart: ctx.mental == null ? 100 : ctx.mental,
      player: { z: 0, x: 0, lane: 0, stuck: false },
      alight: { gauge: ctx.rideDepth == null ? 0 : [30, 20, 10, 0][ctx.rideDepth] || 0, timer: 7, surgeTimer: 1 + r(), surgeWarn: 0, surging: 0, logged: false },
      stair: null,
      npcs: [], walls: [],
      oppositeDone: false,
      shoveTimer: 4 + r() * 3, shove: null, warnBehind: 0,
      refuseUntil: 0, pushGauge: 0, pushCount: 0, squeeze: null,
      events: [], flash: null,
    };
    if (ctx.skipAlight) { s.phase = 'run'; s.alightEnd = 0; } // 차내에서 이미 내림
    // 계단 앞 깔때기: 바깥 레인은 난간
    s.walls.push({ kind: 'rail', x0: -2.5, x1: -1.5, z0: meters - FUNNEL, z1: meters + 3 });
    s.walls.push({ kind: 'rail', x0: 1.5, x1: 2.5, z0: meters - FUNNEL, z1: meters + 3 });
    // 영동대로 공사 펜스 (거리가 길 때만)
    if (meters >= 24) {
      const left = r() < 0.5;
      const z0 = meters * 0.4;
      s.walls.push({ kind: 'fence', x0: left ? -2.5 : 0.5, x1: left ? -0.5 : 2.5, z0, z1: z0 + 5 });
    }
    // 같이 내린 사람들
    let id = 1000;
    for (const [lane, z] of [[-1, 1.3], [1, 1.5], [0, 2.4], [-1, 3.2], [1, 3.4]]) s.npcs.push(makeNpc(r, id++, 'walker', z, lane));
    populate(s, r, Math.round(meters * (1.6 + crowd * 1.2)), 4, meters + 1, false);
    return s;
  }

  function addEvent(s, kind, text, penalty) {
    if (penalty > 0) s.events.push({ t: s.time, kind, text, penalty });
    s.flash = { kind, text, until: s.time + 1.3 };
  }

  function loseMental(s, v) { s.mental = Math.max(0, s.mental - v); }

  function npcHalf(n) {
    if (n.type === 'backpack' && n.swingPhase === 'swing') return 0.7;
    if (n.type === 'backpack' || n.type === 'carrier') return 0.4;
    return 0.3;
  }

  function overlap(n, p) { return Math.abs(n.x - p.x) < npcHalf(n) + PLAYER_HALF; }

  function isStopped(n) {
    if (n.type === 'stopper') return n.stopPhase === 'stop';
    if (n.type === 'tourist') return n.group.stopPhase === 'stop';
    return false;
  }

  // ───── 하차: 밀고 타는 사람들을 뚫고 내리기 ─────
  function stepAlight(s, dt, input) {
    const a = s.alight;
    a.timer -= dt;
    a.surgeTimer -= dt;
    if (a.surgeTimer <= 0) {
      if (a.surgeWarn <= 0 && a.surging <= 0) { a.surgeWarn = 0.5; }
    }
    if (a.surgeWarn > 0) {
      a.surgeWarn -= dt;
      if (a.surgeWarn <= 0) {
        a.surging = 0.8; a.surgeTimer = 1.4 + s.rand() * 1.4;
        loseMental(s, 3);
        if (!a.logged) { a.logged = true; addEvent(s, 'hit', '내리기도 전에 밀고 타는 사람들에게 막힘', 4); }
        else s.flash = { kind: 'hit', text: '밀고 타는 사람들', until: s.time + 0.8 };
      }
    }
    if (a.surging > 0) a.surging -= dt;
    a.gauge -= (8 + (a.surging > 0 ? 32 : 0)) * dt;
    if (input.tap) a.gauge += 8;
    a.gauge = Math.max(0, a.gauge);
    if (a.gauge >= 100) { s.phase = 'run'; s.alightEnd = s.time; return; }
    if (a.timer <= 0) {
      s.phase = 'run'; s.alightEnd = s.time;
      s.extraGameSec += FAIL_ALIGHT_SEC;
      loseMental(s, 15);
      addEvent(s, 'hit', '못 내리고 종합운동장까지 갔다가 돌아옴', 40);
    }
  }

  // ───── 승강장: 인파 이동 ─────
  function updateNpcs(s, dt) {
    const p = s.player;
    const groups = new Set();
    for (const n of s.npcs) {
      n.prevZ = n.z;
      if (n.type === 'stopper') {
        n.stopTimer -= dt;
        if (n.stopTimer <= 0) {
          if (n.stopPhase === 'walk') { n.stopPhase = 'warn'; n.stopTimer = 0.45; }
          else if (n.stopPhase === 'warn') { n.stopPhase = 'stop'; n.stopTimer = 1.6 + s.rand() * 0.8; n.bumped = false; }
          else { n.stopPhase = 'walk'; n.stopTimer = 2 + s.rand() * 3; }
        }
      }
      if (n.type === 'tourist' && !groups.has(n.group)) {
        groups.add(n.group);
        const g = n.group;
        g.stopTimer -= dt;
        if (g.stopTimer <= 0) {
          if (g.stopPhase === 'walk') { g.stopPhase = 'stop'; g.stopTimer = 2.5 + s.rand() * 1.5; }
          else { g.stopPhase = 'walk'; g.stopTimer = 2 + s.rand() * 2; }
        }
      }
      if (n.type === 'backpack') {
        n.swingTimer -= dt;
        if (n.swingTimer <= 0) {
          if (n.swingPhase === 'idle') { n.swingPhase = 'warn'; n.swingTimer = 0.4; }
          else if (n.swingPhase === 'warn') { n.swingPhase = 'swing'; n.swingTimer = 0.8; n.hitDone = false; }
          else { n.swingPhase = 'idle'; n.swingTimer = 2 + s.rand() * 2; }
        }
      }
      // 계단 앞에서 바깥 레인 사람은 안쪽으로 합류
      if (n.speed > 0) {
        const w = wallAt(s, n.lane, n.z + 2.5, 0);
        if (w) n.lane += n.lane > 0 ? -1 : 1;
      }
      const dx = n.lane - n.x;
      n.x += Math.abs(dx) < 2.5 * dt ? dx : Math.sign(dx) * 2.5 * dt;

      if (n.pushedStun > 0) n.pushedStun -= dt;
      let v = isStopped(n) || n.pushedStun > 0 ? 0 : n.speed;
      // 계단에 가까울수록 정체
      const dist = s.meters - n.z;
      if (v > 0 && n.type !== 'shover' && dist < 6) v = Math.min(v, 0.6 + Math.max(0, dist) * 0.11);
      n.z += v * dt;
    }

    // 같은 레인 앞사람을 못 뚫음 (밀치는 사람, 반대로 오는 사람 제외)
    const lanes = {};
    for (const n of s.npcs) {
      if (n.type === 'shover' || n.type === 'oncoming') continue;
      (lanes[laneOf(n.x)] = lanes[laneOf(n.x)] || []).push(n);
    }
    for (const k in lanes) {
      const list = lanes[k].sort((a, b) => b.z - a.z);
      for (let i = 1; i < list.length; i++) {
        const ahead = list[i - 1], n = list[i];
        const limit = ahead.z - GAP - ahead.tail;
        if (n.z > limit) n.z = Math.max(Math.min(n.prevZ, n.z), limit);
      }
    }
    // 계단 올라간 사람, 멀리 지나간 사람 정리
    s.npcs = s.npcs.filter((n) => !(n.speed > 0 && n.type !== 'shover' && n.z > s.meters + 0.8)
      && !(n.type === 'shover' && n.z > p.z + 10) && !(n.type === 'oncoming' && n.z < p.z - 4));
  }

  function stepRun(s, dt, input) {
    const p = s.player;

    // 반대편 열차 도착: 인파가 옆에서 쏟아짐
    if (!s.oppositeDone && p.z > s.meters * 0.3) {
      s.oppositeDone = true;
      populate(s, s.rand, Math.round(14 * s.crowd), p.z + 3, s.meters, true);
      addEvent(s, 'info', '반대편 열차 도착, 사람들이 쏟아집니다', 0);
    }

    // 뒤에서 밀치는 사람: 0.7초 예고 후 내 레인으로 돌진
    s.shoveTimer -= dt;
    if (s.shoveTimer <= 0 && !s.shove) {
      s.shove = { at: s.time + 0.7, lane: p.lane };
      s.warnBehind = s.time + 0.7;
      s.shoveTimer = 7 + s.rand() * 5;
    }
    if (s.shove && s.time >= s.shove.at) {
      s.npcs.push(makeNpc(s.rand, 5000 + Math.floor(s.time * 10), 'shover', p.z - 2.2, s.shove.lane));
      s.shove = null;
    }

    // 레인 이동: 틈이 없으면 같은 쪽을 빠르게 3번 눌러 밀고 끼어듦
    if (input.move) {
      const target = Math.max(-MAX_LANE, Math.min(MAX_LANE, p.lane + input.move));
      if (target !== p.lane) {
        const wall = wallAt(s, target, p.z, 0.3);
        const blockers = s.npcs.filter((n) => n.type !== 'shover' && laneOf(n.x) === target && n.z - p.z > -0.6 - n.tail && n.z - p.z < 0.7);
        if (wall) {
          s.refuseUntil = s.time + 0.25; s.flash = { kind: 'info', text: '막혀 있음', until: s.time + 0.5 };
        } else if (!blockers.length) {
          p.lane = target; s.squeeze = null;
        } else {
          if (s.squeeze && s.squeeze.dir === input.move && s.time - s.squeeze.t < 0.7) s.squeeze.count += 1;
          else s.squeeze = { dir: input.move, count: 1 };
          s.squeeze.t = s.time;
          if (s.squeeze.count >= 3) {
            s.squeeze = null;
            for (const n of blockers) shoveNpc(s, n, input.move);
            p.lane = target;
          } else {
            s.refuseUntil = s.time + 0.25;
            s.flash = { kind: 'info', text: `틈이 없음, ${3 - s.squeeze.count}번 더 누르면 밀고 끼어들기`, until: s.time + 0.7 };
          }
        }
      }
    }
    const dx = p.lane - p.x;
    const maxDx = LANE_CHANGE_SPEED * dt;
    p.x += Math.abs(dx) <= maxDx ? dx : Math.sign(dx) * maxDx;

    updateNpcs(s, dt);

    // 냄새, 소리: 근처에 있는 동안 멘탈 감소
    for (const n of s.npcs) {
      const dz = n.z - p.z, adx = Math.abs(n.x - p.x);
      if (n.type === 'drunk' && adx < 1.6 && Math.abs(dz) < 1.8) {
        loseMental(s, 4 * dt); n.exposure += dt;
        if (!n.logged && n.exposure > 1) { n.logged = true; addEvent(s, 'aura', '술 냄새 풍기는 사람 옆에 붙어서 걸음', 5 + n.exposure); }
      }
      if (n.type === 'caller' && adx < 2.6 && Math.abs(dz) < 3) {
        loseMental(s, 2.5 * dt); n.exposure += dt;
        if (!n.logged && n.exposure > 1.5) { n.logged = true; addEvent(s, 'aura', '큰 소리로 통화하는 사람 통화 내용을 다 들음', 4); }
      }
    }

    if (s.stun > 0) { s.stun -= dt; p.stuck = false; return; }

    let targetZ = p.z + RUN_SPEED * dt;
    let blocker = null;

    for (const n of s.npcs) {
      const dz = n.z - p.z;
      if (!overlap(n, p)) { if (n.type !== 'shover') n.stuckTime = 0; continue; }

      if (n.type === 'shover') {
        if (!n.hitDone && Math.abs(dz) < 0.45) {
          n.hitDone = true;
          const sides = [p.lane - 1, p.lane + 1].filter((l) => l >= -MAX_LANE && l <= MAX_LANE && !wallAt(s, l, p.z, 0.3));
          if (sides.length) p.lane = sides[Math.floor(s.rand() * sides.length)];
          s.stun = 0.35; loseMental(s, 3);
          addEvent(s, 'hit', '뒤에서 밀치고 지나가는 사람에게 밀려남', 4);
          return;
        }
        continue;
      }
      if (n.type === 'oncoming' && !n.hitDone && Math.abs(dz) < 0.6) {
        n.hitDone = true; s.stun = 1.1; loseMental(s, 5);
        addEvent(s, 'hit', '반대로 걸어오는 사람과 정면으로 부딪힘', 8);
        return;
      }
      if (n.type === 'backpack' && n.swingPhase === 'swing' && !n.hitDone && Math.abs(dz) < 0.9) {
        n.hitDone = true; s.stun = 0.6; loseMental(s, 2);
        addEvent(s, 'hit', '돌아서는 백팩에 맞고 튕겨남', 4);
        return;
      }
      if (n.type === 'stopper' && n.stopPhase === 'stop' && !n.bumped && dz > 0 && dz < 0.9) {
        n.bumped = true; s.stun = 0.9; loseMental(s, 3);
        addEvent(s, 'hit', '앞사람이 갑자기 멈춰서 부딪힘', 6);
        return;
      }
      if (n.type !== 'oncoming' && dz > -n.tail && targetZ > n.z - 1.0 - n.tail) {
        if (!blocker || n.z - n.tail < blocker.z - blocker.tail) blocker = n;
      }
    }

    // 벽(난간, 공사 펜스)
    let wallBlock = false;
    for (const w of s.walls) {
      if (p.x + PLAYER_HALF > w.x0 && p.x - PLAYER_HALF < w.x1 && p.z < w.z1 && targetZ > w.z0 - 0.4) {
        targetZ = Math.max(p.z, Math.min(targetZ, w.z0 - 0.4));
        wallBlock = true;
      }
    }

    // 가운데 연타: 앞사람을 밀고 지나감
    s.pushGauge = Math.max(0, s.pushGauge - 45 * dt);
    if (input.tap) {
      if (blocker) s.pushGauge += 34;
      else s.flash = { kind: 'info', text: '앞이 비어 있음', until: s.time + 0.4 };
    }
    if (blocker && s.pushGauge >= 100) {
      s.pushGauge = 0;
      const side = [1, -1].map((d) => laneOf(blocker.x) + d)
        .find((l) => l >= -MAX_LANE && l <= MAX_LANE && !wallAt(s, l, blocker.z, 0.3));
      shoveNpc(s, blocker, side != null ? side - laneOf(blocker.x) : 0);
      if (side == null) blocker.z = p.z - 0.5; // 옆으로 비킬 데가 없으면 비집고 지나감
      blocker.stuckTime = 0;
      blocker = null;
    }

    if (blocker) {
      targetZ = Math.max(p.z, Math.min(targetZ, blocker.z - 1.0 - blocker.tail));
      blocker.stuckTime += dt;
      if (blocker.stuckTime > 0.8) loseMental(s, 0.9 * dt); // 잠깐 막히는 건 출근길 기본값
    } else if (wallBlock) {
      loseMental(s, 0.5 * dt);
      // 난간이나 펜스에 막히면 틈이 생길 때 막히지 않은 가까운 레인으로 밀려 들어감
      if (Math.abs(p.x - p.lane) < 0.05) {
        const cands = [-1, 1, -2, 2, -3, 3, -4, 4].map((d) => p.lane + d)
          .filter((l) => l >= -MAX_LANE && l <= MAX_LANE && !wallAt(s, l, p.z + 0.6, 0.4));
        const free = (l) => !s.npcs.some((n) => n.type !== 'shover' && laneOf(n.x) === l && Math.abs(n.z - p.z) < 0.8);
        const next = cands.find(free);
        if (next != null) p.lane = p.lane + Math.sign(next - p.lane);
      }
    }
    p.stuck = !!blocker || wallBlock;

    // 막힘이 풀릴 때 2초 넘게 갇혔으면 기록
    for (const n of s.npcs) {
      if (n !== blocker && n.stuckTime >= 2) {
        addEvent(s, 'stuck', `${TYPES[n.type].label} 뒤에 ${n.stuckTime.toFixed(1)}초 갇힘`, n.stuckTime * 3.7);
      }
      if (n !== blocker) n.stuckTime = 0;
    }

    p.z = targetZ;
    if (p.z >= s.meters) {
      p.z = s.meters;
      for (const n of s.npcs) {
        if (n.stuckTime >= 2) addEvent(s, 'stuck', `${TYPES[n.type].label} 뒤에 ${n.stuckTime.toFixed(1)}초 갇힘`, n.stuckTime * 3.7);
        n.stuckTime = 0;
      }
      s.phase = 'stairs';
      s.stair = { step: 0, col: 'up', queue: 1.3, downers: [], downTimer: 1 + s.rand() * 1.5, stuckTime: 0 };
    }
  }

  // 내가 민 사람: 옆 레인으로 밀려나거나 잠깐 멈춤. 술 취한 사람은 시비, 단체는 다 같이 멈춰서 쳐다봄
  function shoveNpc(s, n, dir) {
    s.pushCount += 1;
    if (dir) n.lane = Math.max(-MAX_LANE, Math.min(MAX_LANE, laneOf(n.x) + dir));
    n.pushedStun = 0.8;
    if (n.type === 'drunk') {
      s.stun = 1.2; loseMental(s, 5);
      addEvent(s, 'hit', '술 취한 사람을 밀었다가 시비 붙음', 7);
    } else if (n.type === 'tourist') {
      n.group.stopPhase = 'stop'; n.group.stopTimer = 2;
      s.flash = { kind: 'push', text: '단체가 다 같이 멈춰서 쳐다봄', until: s.time + 1 };
    } else {
      s.flash = { kind: 'push', text: `밀고 지나감 (오늘 ${s.pushCount}명째)`, until: s.time + 0.8 };
    }
  }

  // ───── 계단: 오른쪽은 꽉 찬 줄, 왼쪽은 덜 붐비지만 가끔 내려오는 사람 ─────
  function stepStairs(s, dt, input) {
    const t = s.stair;
    t.queue += 3 * dt; // 오르는 줄 앞사람 속도(칸/초)

    if (input.move) {
      const col = input.move < 0 ? 'down' : 'up';
      if (col !== t.col) {
        t.col = col;
        if (col === 'up') t.queue = Math.max(t.queue, t.step + 1.2); // 줄에 다시 끼면 바로 앞에 사람
      }
    }

    // 내려오는 사람
    t.downTimer -= dt;
    if (t.downTimer <= 0) {
      t.downers.push({ step: STAIR_STEPS + 2, look: { hair: HAIR[Math.floor(s.rand() * HAIR.length)], shirt: SHIRT[Math.floor(s.rand() * SHIRT.length)], hairStyle: 0, tall: 1 } });
      t.downTimer = 1.2 + s.rand() * 1.6;
    }
    for (const d of t.downers) d.step -= 4 * dt;
    t.downers = t.downers.filter((d) => d.step > t.step - 3);

    if (s.stun > 0) { s.stun -= dt; return; }

    if (t.col === 'down') {
      for (const d of t.downers) {
        if (!d.hit && Math.abs(d.step - t.step) < 0.8) {
          d.hit = true; s.stun = 0.8; t.step = Math.max(0, t.step - 2); loseMental(s, 4);
          addEvent(s, 'hit', '내려오는 사람과 계단에서 부딪힘', 6);
          return;
        }
      }
    }

    const blocked = t.col === 'up' && t.step + 1 > t.queue - 1;
    if (blocked) {
      t.stuckTime += dt; loseMental(s, 1.2 * dt);
    } else if (t.stuckTime > 0) {
      if (t.stuckTime >= 3) addEvent(s, 'stuck', `계단 줄에서 ${t.stuckTime.toFixed(1)}초 한 칸씩 올라감`, t.stuckTime * 2);
      t.stuckTime = 0;
    }
    if (input.tap && !blocked) {
      t.step += 1;
      if (t.step >= STAIR_STEPS) startEsc(s);
    }
  }

  // ───── 출구 에스컬레이터: 오른쪽은 서서 가는 줄, 왼쪽은 걸어 올라가는 줄 ─────
  function startEsc(s) {
    s.phase = 'esc';
    const b = [{ step: 5 + s.rand() * 5, sorry: 0, gone: false, stuck: 0 }];
    if (s.rand() < 0.5) b.push({ step: 15 + s.rand() * 4, sorry: 0, gone: false, stuck: 0 });
    s.esc = { step: 0, col: 'stand', blockers: b };
  }

  function stepEsc(s, dt, input) {
    const e = s.esc;
    e.step += ESC_SPEED * dt; // 에스컬레이터는 다 같이 올라감
    for (const b of e.blockers) b.step += ESC_SPEED * dt;
    if (s.stun > 0) { s.stun -= dt; return; }
    if (input.move) {
      const col = input.move < 0 ? 'walk' : 'stand';
      if (col !== e.col) { e.col = col; if (col === 'stand') { s.stun = 0.4; s.flash = { kind: 'info', text: '서 있는 줄에 끼어 섬', until: s.time + 0.7 }; } }
    }
    const blocker = e.col === 'walk' ? e.blockers.find((b) => !b.gone && b.step - e.step > 0 && b.step - e.step < 1.3) : null;
    if (blocker) {
      blocker.stuck += dt; loseMental(s, 1.0 * dt);
      if (blocker.stuck > 0.8 && !blocker.logged) { blocker.logged = true; addEvent(s, 'stuck', '에스컬레이터 왼쪽에 가만히 서서 안 비켜주는 사람', 5); }
      if (input.tap) {
        blocker.sorry += 1;
        s.flash = { kind: 'push', text: '죄송합니다...', until: s.time + 0.5 };
        if (blocker.sorry >= 4) { blocker.gone = true; loseMental(s, 1); s.flash = { kind: 'info', text: '마지못해 비켜줌', until: s.time + 0.8 }; }
      }
    } else if (input.tap) {
      if (e.col === 'walk') e.step += 1;
      else s.flash = { kind: 'info', text: '오른쪽은 서서 가는 줄', until: s.time + 0.5 };
    }
    if (e.step >= ESC_STEPS) s.phase = 'done';
  }

  // 한 프레임 진행. input: { move: -1|0|1, tap: bool }
  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    if (s.phase === 'alight') stepAlight(s, dt, input);
    else if (s.phase === 'run') stepRun(s, dt, input);
    else if (s.phase === 'stairs') stepStairs(s, dt, input);
    else if (s.phase === 'esc') stepEsc(s, dt, input);
    return s;
  }

  function result(s) {
    const gameSec = Math.round(s.time * GAME_TIME_SCALE + s.extraGameSec);
    let worst = null;
    for (const e of s.events) if (!worst || e.penalty > worst.penalty) worst = e;
    return {
      gameSec,
      mental: Math.round(s.mental),
      mentalDelta: Math.round(s.mental - s.mentalStart),
      events: s.events,
      worst,
      meters: Math.round(s.meters),
      stairDoor: s.stairDoor,
      pushCount: s.pushCount,
    };
  }

  return { create, step, result, doorPos, nearestStair, STAIR_STEPS, ESC_STEPS, GAME_TIME_SCALE, TYPES, MAX_LANE };
});
