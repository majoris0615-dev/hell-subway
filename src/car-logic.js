// 차내 규칙: 위에서 본 2호선 한 칸. 조이스틱으로 움직이고, 밀기 버튼으로 밀고 버팀
// 실제 구조: 한쪽에 문 4개, 문 사이 7인석 3개, 양 끝 노약자석 3석씩, 양쪽 문 (한 칸 약 19.5m x 3.1m)
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Car = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const STATIONS = ['신림', '봉천', '서울대입구', '낙성대', '사당', '방배', '서초', '교대', '강남', '역삼', '선릉', '삼성'];
  const BEYOND = 12; // 종합운동장 이후까지 가는 사람

  // 한 칸 구조(미터). x: 0=왼쪽 벽, 3.1=오른쪽 벽 / y: 0=앞, 19.5=뒤
  const CAR_W = 3.1, CAR_L = 19.5, SEAT_D = 0.45; // 서울 지하철 한 칸 19.5m x 3.12m
  const DOORS = [2.4, 7.3, 12.2, 17.1], DOOR_HALF = 0.65;
  const KNEE = 0.32;           // 앉은 사람 무릎이 통로로 나온 길이 → 통로 약 1.5m, 3명이면 꽉 참
  const AISLE0 = SEAT_D + KNEE, AISLE1 = CAR_W - AISLE0; // 서 있을 수 있는 통로 폭 약 1.5m (3명이면 꽉 참)
  const R = 0.24;              // 사람 반지름 (어깨 폭 약 0.48m), 그림도 같은 크기라 겹치지 않음
  const SPEED = 1.5;           // 내 이동 속도(m/s)

  // 8시대 외선(신림 → 삼성 방향) 승하차 경향. 내리는 비중과 타는 인원(한 칸 기준)
  // 사당·교대 환승 승차, 강남·역삼·선릉·삼성 하차가 많음 (서울시 역별 시간대별 승하차 경향을 단순화)
  const ALIGHT_W = [0, 1, 3, 1, 4, 2, 3, 6, 12, 10, 9, 8, 8];
  // 신림에서 앉아 가는 사람은 대부분 강남·역삼·선릉·삼성 직장인 → 강남 전엔 자리가 거의 안 남
  const SEATED_W = [0, 0.02, 0.05, 0.02, 0.08, 0.02, 0.03, 0.08, 12, 10, 9, 8, 10]; // 강남 전 자리 나는 건 아주 드묾
  const BOARD_N = [0, 12, 14, 8, 27, 6, 5, 21, 22, 12, 14, 0];
  const DOOR_SIDE = ['R', 'L', 'L', 'R', 'R', 'L', 'R', 'L', 'R', 'L', 'R', 'R']; // 역마다 열리는 쪽 (삼성: 오른쪽)

  // 서울시 자료: 100% = 칸당 160명, 150% = 240명(문마다 8명, 가운데 2줄), 200% = 문마다 10명, 가운데 3줄
  // 2호선 사당→방배 8시대 144.6% ≈ 231명. 신림 출발 약 125%(200명) → 사당 이후 약 150% → 강남부터 빠짐
  const START_STAND = 145;
  const MOVE_T = 3.2;          // 역 사이(실제 초)
  const STOP_T = 4.6;          // 정차(실제 초), 마지막 1초는 닫힘 경고
  const STOP_T_LAST = 6.5;     // 삼성 정차
  const STATION_SEC = 120;     // 한 정거장 게임 시간

  const SHIRT = ['#185FA5', '#0F6E56', '#3C3489', '#5E5E5E', '#2C2C2C', '#854F0B', '#444444', '#0C447C', '#72243E'];
  const HAIR = ['#2C2C2C', '#412402', '#444444', '#633806', '#1A1A1A'];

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

  function buildSeats() {
    const seats = [];
    const add = (y, prio) => {
      seats.push({ x: SEAT_D / 2, y, side: -1, prio, who: null });
      seats.push({ x: CAR_W - SEAT_D / 2, y, side: 1, prio, who: null });
    };
    for (const y of [0.45, 0.95, 1.45]) add(y, true);
    for (let i = 0; i < 3; i++) {
      const y0 = DOORS[i] + DOOR_HALF + 0.05;
      for (let k = 0; k < 7; k++) add(y0 + 0.25 + k * 0.5, false);
    }
    for (const y of [18.05, 18.55, 19.05]) add(y, true);
    return seats;
  }

  function inDoorZone(y, pad) { return DOORS.findIndex((d) => Math.abs(y - d) < DOOR_HALF - (pad || 0)); }
  function nearestDoor(y) {
    let best = 0;
    DOORS.forEach((d, i) => { if (Math.abs(y - d) < Math.abs(y - DOORS[best])) best = i; });
    return best;
  }
  // 앉은 자리 바로 앞 서 있는 위치
  function seatFront(seat) { return { x: seat.side < 0 ? AISLE0 + R + 0.02 : AISLE1 - R - 0.02, y: seat.y }; }

  function pickDest(s, from, seated) {
    const Wt = seated ? SEATED_W : ALIGHT_W;
    let total = 0;
    for (let j = from + 1; j <= BEYOND; j++) total += Wt[j];
    let r = s.rand() * total;
    for (let j = from + 1; j <= BEYOND; j++) { r -= Wt[j]; if (r <= 0) return j; }
    return BEYOND;
  }

  function makeNpc(s, x, y, from, state) {
    const r = s.rand;
    const dest = pickDest(s, from, state === 'seat');
    const n = {
      id: s.nextId++, kind: 'npc', x, y, vx: 0, vy: 0, r: R, mass: 1, state,
      anchor: { x, y }, dest, seat: null, boardT: 0,
      look: { shirt: SHIRT[Math.floor(r() * SHIRT.length)], hair: HAIR[Math.floor(r() * HAIR.length)] },
      showsBag: r() < 0.55,          // 내리기 전에 가방 챙기는 사람
      showsMap: r() < 0.4,          // 두 역 전에 노선도 보는 사람
      fakeBag: r() < 0.15,          // 가방만 챙기고 안 내리는 사람
      sleeper: dest >= BEYOND - 1 && r() < 0.5,
      villain: null,
    };
    // 옷차림 단서: 강남~삼성 직장인 정장·사원증, 서울대입구 과잠
    if (dest >= 8 && dest <= 11 && r() < 0.6) n.outfit = 'suit';
    else if (dest === 2 && r() < 0.6) n.outfit = 'jacket';
    const v = r();
    if (state === 'stand') {
      if (v < 0.06) { n.villain = 'backpack'; n.r = 0.3; }
      else if (v < 0.075) n.villain = 'caller';
    }
    return n;
  }

  function create(ctx) {
    const s = {
      ctx, rand: rng(ctx.seed || 1), phase: 'ride', time: 0, nextId: 1,
      seg: 0, segPhase: 'move', segT: 0, arrived: 0, pos: 0,
      gameAdded: 0, mental: ctx.mental == null ? 100 : ctx.mental,
      events: [], flash: null, logged: {},
      seats: buildSeats(), bodies: [],
      brake: null, brakeDone: false,
      pushCount: 0, pushedIds: new Set(), seatedStations: 0, predictHits: 0,
      exitDoor: null, exited: false, pressure: 0,
    };
    // 탄 문: "9-2" → 2번째 문 앞
    const doorIdx = Math.max(0, Math.min(3, parseInt(String(ctx.doorNo || '5-2').split('-')[1], 10) - 1));
    s.car = parseInt(String(ctx.doorNo || '5-2').split('-')[0], 10) || 5;
    s.player = { id: 0, kind: 'player', x: CAR_W / 2 + 0.6, y: DOORS[doorIdx], vx: 0, vy: 0, r: R, mass: 1, state: 'stand', seat: null, dwell: 0, frontOf: null, frontT: 0 };
    s.bodies.push(s.player);
    // 자리는 다 차 있음
    for (const seat of s.seats) {
      const n = makeNpc(s, seat.x, seat.y, 0, 'seat');
      n.seat = seat; seat.who = n;
      if (!seat.prio && s.rand() < 0.05) n.villain = 'legs'; // 다리 꼬고 앉은 사람
      s.bodies.push(n);
    }
    // 서 있는 사람 (신림 출발 시 약 110%)
    // 빽빽하게 채울 자리 후보(벌집 모양 격자)를 섞어서 채움
    const spots = [];
    let row = 0;
    for (let y = R + 0.02; y < CAR_L - R; y += R * 1.75, row++) {
      const full = inDoorZone(y, -R) >= 0;
      const x0 = full ? R : AISLE0 + R, x1 = full ? CAR_W - R : AISLE1 - R;
      for (let x = x0 + (row % 2 ? R : 0); x <= x1 + 0.001; x += R * 2.02) spots.push({ x, y });
    }
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(s.rand() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
    s.capacity = spots.length;
    let placed = 0;
    for (const q of spots) {
      if (placed >= START_STAND) break;
      if (Math.hypot(q.x - s.player.x, q.y - s.player.y) < R * 2.1) continue;
      s.bodies.push(makeNpc(s, q.x, q.y, 0, 'stand'));
      placed++;
    }
    // 문 앞 버티는 사람 하나: 탄 문 옆 문에
    const bd = DOORS[(doorIdx + 1) % 4];
    const blocker = makeNpc(s, CAR_W - SEAT_D - 0.3, bd, 0, 'stand');
    blocker.villain = 'blocker'; blocker.dest = BEYOND; blocker.mass = 4;
    s.bodies.push(blocker);
    const lean = makeNpc(s, s.player.x - 0.5, s.player.y + 0.1, 0, 'stand');
    lean.villain = 'leaner'; lean.dest = 8 + Math.floor(s.rand() * 3); lean.mass = 1.6;
    s.bodies.push(lean);
    s.jostleT = 2 + s.rand() * 2; s.spot = { x: s.player.x, y: s.player.y };
    return s;
  }

  function addEvent(s, kind, text, penalty, once) {
    if (once) { if (s.logged[once]) return; s.logged[once] = true; }
    if (penalty > 0) s.events.push({ t: s.time, kind, text, penalty });
    s.flash = { kind, text, until: s.time + 1.4 };
  }
  function say(s, kind, text, sec) { s.flash = { kind, text, until: s.time + (sec || 0.9) }; }
  function loseMental(s, v) { s.mental = Math.max(0, s.mental - v); }

  const stopLen = (s) => (s.arrived === STATIONS.length - 1 ? STOP_T_LAST : STOP_T);
  const doorsOpen = (s) => s.segPhase === 'stop' && s.segT > 0.4 && s.segT < stopLen(s) - 0.3;
  const side = (s) => DOOR_SIDE[s.arrived];

  // ───── 역 도착: 내릴 사람 정하기, 탈 사람 대기 ─────
  function arrive(s) {
    const st = s.arrived;
    s.boardQueue = [];
    for (const b of s.bodies) {
      if (b.kind !== 'npc' || b.dest !== st || b.villain === 'blocker') continue;
      if (b.seat) freeSeat(s, b.seat);
      b.state = 'alight'; b.mass = 2.2;
    }
    const n = BOARD_N[st] || 0;
    for (let k = 0; k < n; k++) s.boardQueue.push({ at: 0.8 + (k / Math.max(1, n)) * 2.8 + s.rand() * 0.3, door: Math.floor(s.rand() * 4) });
    // 가방만 챙기고 안 내린 사람 앞에서 기다렸으면
    const f = s.player.frontOf;
    if (f && f.fakeBag && f.seat && s.player.frontT > 1.2 && f.dest !== st) addEvent(s, 'stuck', '가방만 챙기고 안 내리는 사람 앞에서 기다림', 4, 'fakebag');
  }

  function freeSeat(s, seat) {
    seat.who = null; seat.freeAt = s.time;
    // 근처 서 있는 사람이 노림. 가끔 멀리서 대시하는 사람
    const sf = seatFront(seat);
    let best = null, bestD = 1.4;
    for (const b of s.bodies) {
      if (b.kind !== 'npc' || b.state !== 'stand' || b.villain === 'blocker' || b.seatTarget) continue;
      if (b.dest - s.arrived < 3) continue; // 한두 정거장 가는 사람은 안 앉음
      const d = Math.hypot(b.x - sf.x, b.y - sf.y);
      if (d < bestD) { best = b; bestD = d; }
    }
    if (s.rand() < 0.35) {
      const far = s.bodies.find((b) => b.kind === 'npc' && b.state === 'stand' && !b.villain && !b.seatTarget && Math.hypot(b.x - seat.x, b.y - seat.y) < 4 && Math.hypot(b.x - seat.x, b.y - seat.y) > 1.3);
      if (far) { far.dasher = true; best = far; }
    }
    if (best) {
      best.seatTarget = seat;
      best.claimAt = s.time + (best.dasher ? 0.2 : bestD < 0.5 ? 0.15 + s.rand() * 0.25 : 0.5 + s.rand() * 0.4);
    }
  }

  function sit(s, b, seat) {
    seat.who = b; b.seat = seat; b.state = 'seat'; b.seatTarget = null;
    b.x = seat.x; b.y = seat.y; b.vx = b.vy = 0;
  }

  // ───── 물리 ─────
  function desired(s, b, input) {
    if (b.kind === 'player') {
      const j = input.joy || { x: 0, y: 0 };
      return { x: j.x * SPEED, y: j.y * SPEED, k: 10 };
    }
    if (b.state === 'alight') {
      const d = DOORS[nearestDoor(b.y)];
      const out = side(s) === 'L' ? -0.8 : CAR_W + 0.8;
      const open = doorsOpen(s);
      const tx = open ? out : (side(s) === 'L' ? SEAT_D + 0.3 : CAR_W - SEAT_D - 0.3);
      return toward(b, tx, d, 1.3, 6);
    }
    if (b.state === 'board') return toward(b, b.anchor.x, b.anchor.y, 1.3, 6);
    if (b.seatTarget && s.time >= b.claimAt) {
      const f = seatFront(b.seatTarget);
      return toward(b, f.x, f.y, b.dasher ? 2.4 : 1.0, 8);
    }
    if (b.villain === 'leaner' && s.player.state === 'stand' && Math.floor((s.time + b.id) / 6) % 2 === 0) return toward(b, s.player.x - 0.3, s.player.y, 0.7, 4); // 나한테 기대옴
    return toward(b, b.anchor.x, b.anchor.y, 0.5, 3);
  }
  function toward(b, tx, ty, sp, k) {
    const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy);
    if (d < 0.05) return { x: 0, y: 0, k };
    const v = Math.min(sp, d * 2);
    return { x: (dx / d) * v, y: (dy / d) * v, k };
  }

  function clampBody(s, b) {
    const open = doorsOpen(s);
    const di = inDoorZone(b.y, b.kind === 'player' ? -0.1 : b.r * 0.5); // 나는 문 가장자리에서도 나갈 수 있게
    let x0 = AISLE0 + b.r, x1 = AISLE1 - b.r;
    if (inDoorZone(b.y, -b.r) >= 0) { x0 = b.r; x1 = CAR_W - b.r; } // 문 앞은 좌석 없음
    if (open && di >= 0) { if (side(s) === 'L') x0 = -2; else x1 = CAR_W + 2; }
    // 차 밖(승강장)에 있는 사람은 문 폭 안에서만 들어옴
    if (b.x < 0 || b.x > CAR_W) {
      const d = DOORS[di >= 0 ? di : nearestDoor(b.y)];
      b.y = Math.max(d - DOOR_HALF + b.r, Math.min(d + DOOR_HALF - b.r, b.y));
    }
    // 문이 닫혔을 때 이미 승강장에 있는 사람은 밖에 그대로 둠
    if (!open && (b.x < -0.05 || b.x > CAR_W + 0.05)) { b.y = Math.max(b.r, Math.min(CAR_L - b.r, b.y)); return; }
    b.x = Math.max(x0, Math.min(x1, b.x));
    b.y = Math.max(b.r, Math.min(CAR_L - b.r, b.y));
  }

  function physics(s, dt, input) {
    const p = s.player;
    const pushing = !!input.push && p.state === 'stand';
    p.mass = pushing ? 3.2 : 0.9;
    const movers = s.bodies.filter((b) => b.state !== 'seat');
    const openNow = doorsOpen(s);
    for (const b of movers) {
      if (b.kind === 'npc' && b.state === 'stand' && !b.villain) b.mass = openNow && inDoorZone(b.y, 0) >= 0 ? 1.6 : 1;
    }
    // 2호선 곡선 구간: 달리는 중 다 같이 좌우로 쏠림
    const sway = s.segPhase === 'move' ? Math.sin(s.time * 0.9) * 0.9 : 0;
    for (const b of movers) {
      if (b === p) { if (!pushing) p.x += sway * 0.25 * dt; }
      else b.vx += sway * dt;
    }
    for (const b of movers) {
      const d = desired(s, b, input);
      const k = Math.min(1, d.k * dt);
      b.vx += (d.x - b.vx) * k; b.vy += (d.y - b.vy) * k;
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.kind === 'npc' && b.state === 'stand') {
        // 밀려난 자리에 그대로 섬 (만원 열차는 원래 자리로 못 돌아감)
        b.anchor.x += (b.x - b.anchor.x) * 0.8 * dt;
        b.anchor.y += (b.y - b.anchor.y) * 0.8 * dt;
      }
      if (b.villain === 'backpack') b.r = 0.3 + Math.max(0, Math.sin(s.time * 1.3 + b.id)) * 0.12; // 백팩 메고 도는 사람
    }
    // 겹침 풀기 (격자)
    let pressure = 0;
    for (let it = 0; it < 6; it++) {
      const grid = new Map();
      const key = (cx, cy) => cx * 1000 + cy;
      for (const b of movers) {
        const k = key(Math.floor((b.x + 3) / 0.7), Math.floor(b.y / 0.7));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(b);
      }
      for (const a of movers) {
        const cx = Math.floor((a.x + 3) / 0.7), cy = Math.floor(a.y / 0.7);
        for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
          const cell = grid.get(key(cx + ox, cy + oy));
          if (!cell) continue;
          for (const b of cell) {
            if (b.id <= a.id) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const d = Math.hypot(dx, dy) || 0.001;
            const ov = a.r + b.r - d;
            if (ov <= 0) continue;
            const ma = a.mass, mb = b.mass;
            const nx = dx / d, ny = dy / d;
            a.x -= nx * ov * (mb / (ma + mb)); a.y -= ny * ov * (mb / (ma + mb));
            b.x += nx * ov * (ma / (ma + mb)); b.y += ny * ov * (ma / (ma + mb));
            if (it === 0 && (a === p || b === p)) {
              pressure += ov;
              const o = a === p ? b : a;
              if (pushing && ov > 0.04 && !s.pushedIds.has(o.id)) { s.pushedIds.add(o.id); s.pushCount++; }
              if (o.villain === 'leaner' && it === 0) { loseMental(s, 0.35 * dt); o.lean = (o.lean || 0) + dt; if (o.lean > 1.5) addEvent(s, 'aura', '몸을 계속 기대오는 사람', 5, 'leaner'); }
              if (o.villain === 'backpack' && o.r > 0.36) addEvent(s, 'hit', '백팩 메고 도는 사람 가방에 계속 치임', 4, 'backpack');
              if (o.villain === 'blocker' && s.arrived === STATIONS.length - 1) addEvent(s, 'stuck', '내리는데 문 앞에서 안 비켜주는 사람', 5, 'blocker');
            }
          }
        }
      }
      for (const b of movers) clampBody(s, b);
    }
    s.pressure = pressure;
  }

  // 통화하는 사람은 7초 통화, 7초 쉼
  function talking(s, b) { return Math.floor((s.time + b.id * 1.7) / 7) % 2 === 0; }

  // ───── 서 있을 때: 옆 사람이 툭 밀어냄, 밀려서 내 자리를 뺏김 ─────
  function jostle(s, dt, input) {
    const p = s.player;
    if (p.state !== 'stand') { s.spot = { x: p.x, y: p.y }; return; }
    s.jostleT -= dt;
    if (s.jostleT <= 0) {
      s.jostleT = 1.8 + s.rand() * 2.2;
      const near = s.bodies.filter((b) => b.kind === 'npc' && b.state === 'stand' && Math.hypot(b.x - p.x, b.y - p.y) < 0.6);
      if (near.length) {
        const o = near[Math.floor(s.rand() * near.length)];
        const d = Math.hypot(p.x - o.x, p.y - o.y) || 1;
        if (input.push) say(s, 'info', '버팀', 0.5);
        else {
          p.x += ((p.x - o.x) / d) * 0.3; p.y += ((p.y - o.y) / d) * 0.3; // 한 번에 30cm 밀려남
          loseMental(s, 0.5);
          say(s, 'hit', ['옆 사람이 어깨로 밀어냄', '뒤에서 툭 밂', '가방으로 밀어냄'][Math.floor(s.rand() * 3)], 0.7);
        }
      }
    }
    const j = input.joy || { x: 0, y: 0 };
    if (Math.hypot(j.x, j.y) > 0.2) { s.spot = { x: p.x, y: p.y }; return; } // 내가 움직이면 그 자리가 내 자리
    const d = Math.hypot(p.x - s.spot.x, p.y - s.spot.y);
    if (d > 1.1) {
      loseMental(s, 1);
      const st = STATIONS[s.arrived];
      if (!s.logged.displaced) addEvent(s, 'stuck', `${st}에서 사람들에 밀려 원래 서 있던 자리를 뺏김`, 4, 'displaced');
      else say(s, 'stuck', '자리 밀림', 0.8);
      s.spot = { x: p.x, y: p.y };
    }
  }

  // ───── 자리 ─────
  function seats(s, dt, input) {
    const p = s.player;
    // 내가 앉아 있으면: 밀기 버튼이나 자리 밖으로 조이스틱 → 일어남
    s.canSit = null;
    if (p.state === 'seat') {
      if (input.sit) {
        const seat = p.seat, f = seatFront(seat);
        p.state = 'stand'; p.seat = null; p.x = f.x + (seat.side < 0 ? 0.25 : -0.25); p.y = f.y;
        p.noSit = seat; p.noSitUntil = s.time + 1.5;
        seat.who = null;
        freeSeat(s, seat);
        say(s, 'info', '자리에서 일어남');
      }
      return;
    }
    // 내가 누구 앞에 서 있나 (예측 판정용)
    let front = null;
    for (const seat of s.seats) {
      if (!seat.who || seat.who.kind !== 'npc') continue;
      const f = seatFront(seat);
      if (Math.abs(p.y - seat.y) < 0.3 && Math.abs(p.x - f.x) < 0.25) { front = seat.who; break; }
    }
    if (front && front === p.frontOf) p.frontT += dt; else { p.frontOf = front; p.frontT = 0; }

    // 빈자리 바로 앞(0.55m 안)에 있으면 앉기 버튼이 뜸
    let target = null, td = 0.55;
    for (const seat of s.seats) {
      if (seat.who) continue;
      const f = seatFront(seat);
      if (seat === p.noSit && s.time < p.noSitUntil) continue; // 방금 일어난 자리
      const d = Math.hypot(p.x - f.x, p.y - f.y);
      if (d < td) { target = seat; td = d; }
    }
    s.canSit = target;
    if (target && input.sit) {
      const quick = s.time - (target.freeAt || 0) < 2.5;
      for (const b of s.bodies) if (b.seatTarget === target) { b.seatTarget = null; b.dasher = false; }
      sit(s, p, target);
      s.canSit = null;
      if (target.prio) addEvent(s, 'hit', '노약자석에 앉았다가 눈총 받음', 3, 'prio');
      else if (quick) { s.predictHits++; addEvent(s, 'info', `${STATIONS[s.arrived]}에서 빈자리 차지!`, 0); }
      else say(s, 'info', '앉았다');
    }

    // 노리던 사람이 자리에 닿으면 앉음
    for (const b of s.bodies) {
      if (!b.seatTarget) continue;
      const seat = b.seatTarget;
      if (seat.who) { b.seatTarget = null; b.dasher = false; continue; }
      const f = seatFront(seat);
      if (Math.hypot(b.x - f.x, b.y - f.y) < 0.35) {
        sit(s, b, seat);
        const pf = seatFront(seat);
        if (Math.hypot(p.x - pf.x, p.y - pf.y) < 1.0) {
          loseMental(s, b.dasher ? 4 : 2);
          if (b.dasher) addEvent(s, 'hit', '멀리서 대시한 사람에게 눈앞 자리 뺏김', 7, 'dash');
          else addEvent(s, 'hit', '옆 사람이 눈앞 자리를 먼저 앉음', 4, 'seatlost');
          s.flash = { kind: 'hit', text: b.dasher ? '자리 뺏김! (대시)' : '자리 뺏김', until: s.time + 1 };
        }
        b.dasher = false;
      }
    }
  }

  // input: { joy: {x, y}, push: bool }
  function step(s, dt, input) {
    if (s.phase === 'done') return s;
    input = input || {};
    s.time += dt;
    s.segT += dt;
    const p = s.player;

    if (s.segPhase === 'move') {
      s.pos = s.seg + Math.min(1, s.segT / MOVE_T);
      // 급정거: 한 번쯤, 서 있는 사람 모두 앞으로 쏠림
      if (!s.brake && !s.brakeDone && s.seg >= 2 && s.rand() < 0.0025) s.brake = { t: 0 };
      if (s.brake) {
        s.brake.t += dt;
        if (s.brake.t > 0.6 && !s.brake.hit) {
          s.brake.hit = true; s.brakeDone = true;
          for (const b of s.bodies) if (b.state === 'stand' && b.kind === 'npc') b.vy += 1.6;
          if (p.state === 'stand' && !input.push) { p.vy += 2.2; loseMental(s, 3); addEvent(s, 'hit', '급정거에 사람들과 한쪽으로 쏠림', 4, null); }
          else if (p.state === 'stand') say(s, 'info', '버텼다');
        }
        if (s.brake.t > 1.5) s.brake = null;
      }
      if (s.segT >= MOVE_T) {
        s.seg += 1; s.arrived = s.seg; s.pos = s.seg;
        s.gameAdded += STATION_SEC;
        s.segPhase = 'stop'; s.segT = 0;
        arrive(s);
      }
    } else {
      // 탈 사람: 승강장에서 문으로
      const inside = s.bodies.filter((b) => b.state !== 'seat' && b.x >= 0 && b.x <= CAR_W).length;
      for (const q of s.boardQueue) {
        if (q.done || s.segT < q.at) continue;
        q.done = true;
        if (inside >= s.capacity - 4) { s.leftBehind = (s.leftBehind || 0) + 1; continue; } // 꽉 차서 못 탐
        const d = DOORS[q.door];
        const sx = side(s) === 'L' ? -0.7 - s.rand() * 0.5 : CAR_W + 0.7 + s.rand() * 0.5;
        const n = makeNpc(s, sx, d + (s.rand() - 0.5) * 0.8, s.arrived, 'board');
        n.mass = s.arrived === 4 || s.arrived === 7 ? 2.8 : 2; // 사당·교대는 더 세게 밀고 들어옴
        if (s.rand() < 0.04) { n.villain = 'leaner'; n.dest = Math.max(n.dest, 8); }
        n.anchor = { x: AISLE0 + 0.25 + s.rand() * (AISLE1 - AISLE0 - 0.5), y: Math.max(0.5, Math.min(CAR_L - 0.5, d + (s.rand() - 0.5) * 3.5)) };
        n.boardT = 0;
        s.bodies.push(n);
      }
      for (const b of s.bodies) {
        if (b.state === 'board') { b.boardT += dt; if (b.boardT > 2.6 && b.x > 0 && b.x < CAR_W) { b.state = 'stand'; b.mass = 1; b.anchor = { x: b.x, y: b.y }; } }
      }
      const last = s.arrived === STATIONS.length - 1;
      if (s.segT > stopLen(s) - 1.1 && !s.closeWarned) { s.closeWarned = true; say(s, 'info', '출입문 닫습니다', 1); }
      // 삼성: 문 밖으로 나가면 성공
      if (last && (p.x < -0.25 || p.x > CAR_W + 0.25)) {
        s.exited = true; s.exitDoor = nearestDoor(p.y) + 1;
        addEvent(s, 'info', `삼성역 ${s.car}-${s.exitDoor} 문으로 내림`, 0);
        s.phase = 'done';
        return s;
      }
      if (s.segT >= stopLen(s)) {
        s.closeWarned = false;
        // 문 닫힘: 안 들어온 사람, 내린 사람 정리
        s.bodies = s.bodies.filter((b) => b.kind === 'player' || (b.x >= 0 && b.x <= CAR_W));
        for (const b of s.bodies) {
          if (b.state === 'board') { b.state = 'stand'; b.mass = 1; b.anchor = { x: b.x, y: b.y }; }
          if (b.state === 'alight') { b.state = 'stand'; b.mass = 1; b.dest = s.arrived + 1; b.anchor = { x: b.x, y: b.y }; } // 못 내린 사람은 다음 역에서
        }
        if (p.x < 0 || p.x > CAR_W) {
          if (!last) {
            s.gameAdded += 180; loseMental(s, 8);
            addEvent(s, 'hit', `${STATIONS[s.arrived]}에서 내리는 사람들에 밀려 내렸다가 다음 열차 탐`, 25, null);
            p.x = CAR_W / 2; p.vx = 0;
          }
        }
        if (last) {
          s.exitDoor = nearestDoor(p.y) + 1;
          s.gameAdded += 240; loseMental(s, 15);
          addEvent(s, 'hit', '못 내리고 종합운동장까지 갔다가 돌아옴', 40, null);
          s.phase = 'done';
          return s;
        }
        s.segPhase = 'move'; s.segT = 0;
      }
    }

    physics(s, dt, input);
    jostle(s, dt, input);
    seats(s, dt, input);

    // 멘탈: 꽉 끼면 줄고, 앉아 있으면 회복, 큰 소리 통화 옆이면 줄고, 밀면 조금 줄어듦
    if (p.state === 'seat') { s.mental = Math.min(100, s.mental + 1.0 * dt); s.seatTime = (s.seatTime || 0) + dt; }
    else loseMental(s, Math.min(0.55, s.pressure * 2) * dt + (input.push ? 0.2 * dt : 0));
    const caller = s.bodies.find((b) => b.villain === 'caller' && talking(s, b) && Math.hypot(b.x - p.x, b.y - p.y) < 1.3);
    for (const b of caller ? [caller] : []) {
      {
        loseMental(s, 0.7 * dt);
        b.near = (b.near || 0) + dt;
        if (b.near > 1.5) addEvent(s, 'aura', '바로 옆에서 큰 소리로 통화하는 사람', 4, 'caller');
      }
    }
    return s;
  }

  function result(s) {
    let worst = null;
    for (const e of s.events) if (!worst || e.penalty > worst.penalty) worst = e;
    const seatedStations = Math.round((s.seatTime || 0) / (MOVE_T + STOP_T));
    return {
      gameSec: Math.round(s.gameAdded), mental: Math.round(s.mental), events: s.events, worst,
      carry: {
        exitDoorNo: `${s.car}-${s.exitDoor || 2}`, ridePush: s.pushCount, seatedStations,
        seatedRide: seatedStations > 0, predictHits: s.predictHits,
      },
    };
  }

  return {
    create, step, result, STATIONS, DOORS, DOOR_HALF, CAR_W, CAR_L, SEAT_D, KNEE, R, DOOR_SIDE,
    doorsOpen, nearestDoor, stopLen, talking, MOVE_T, GAME_TIME_SCALE: 1,
  };
});
