// 전체 출근 흐름: 신림 줄 서기 → 탑승 → 차내 → 삼성 하차, 계단까지, 계단 오르기
(function () {
  const START_CLOCK = 8 * 3600 + 30 * 60; // 08:30 신림역 승강장
  const EXIT_SEC = 20;                    // 에스컬레이터 위에서 회사 출입문까지(게임 초)
  const DEADLINE = 9 * 3600;
  const CROWD = 1.45;                     // 2호선 출근시간 최고 혼잡도 144.6% (2026년 2분기)

  const R3 = window.Stage3Render;
  const cv = document.getElementById('cv');
  const g = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);
  const SILLIM = window.SUBWAY_STATIONS['2호선|신림|봉천'];
  const SAMSEONG = window.SUBWAY_STATIONS['2호선|삼성|종합운동장'];

  function fit() {
    const dpr = window.devicePixelRatio || 1;
    const scale = Math.min(window.innerWidth / R3.W, window.innerHeight / R3.H);
    cv.style.width = `${R3.W * scale}px`;
    cv.style.height = `${R3.H * scale}px`;
    cv.width = Math.round(R3.W * scale * dpr);
    cv.height = Math.round(R3.H * scale * dpr);
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  // 구간 목록: 모두 같은 약속(create, step, result)을 지킴
  const FLOW = [
    { id: 'pick', logic: () => window.Stage1, render: () => window.Stage1Render, input: 'hold',
      ctx: (acc) => ({ stationData: SILLIM, targetStairs: SAMSEONG.stairs, crowd: CROWD }) },
    { id: 'board', logic: () => window.Stage2, render: () => window.Stage2Render, input: 'tap',
      ctx: (acc) => ({ queueLen: acc.queueLen, doorNo: acc.doorNo, crowd: CROWD }) },
    { id: 'ride', logic: () => window.Car, render: () => window.CarRender, input: 'joy',
      ctx: (acc) => ({ doorNo: acc.doorNo }) },
    { id: 'samseong', logic: () => window.Stage3, render: () => window.Stage3Render, input: 'stage3',
      ctx: (acc) => ({ stationData: SAMSEONG, doorNo: acc.exitDoorNo || acc.doorNo, crowd: CROWD, skipAlight: true }) },
  ];

  let acc = null, idx = 0, state = null, running = false, last = 0;
  let pendingMove = 0, pendingTaps = 0, hold = 0, pendingSit = 0;
  const seenIntro = new Set();
  let intro = null;

  function startStage(i) {
    idx = i;
    const f = FLOW[i];
    const ctx = Object.assign(f.ctx(acc), { seed: acc.seed + i * 7919, clockSec: acc.clock, mental: acc.mental });
    state = f.logic().create(ctx);
    pendingMove = 0; pendingTaps = 0; hold = 0;
  }

  function start() {
    acc = { clock: START_CLOCK, mental: 100, events: [], seed: Math.floor(Math.random() * 1e9), doorNo: '5-2', queueLen: 6, attempts: 1, meters: 0, ridePush: 0, seatedStations: 0, exitDoorNo: null, pushCount: 0 };
    $('start').classList.add('hidden');
    $('end').classList.add('hidden');
    startStage(0);
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function stageDone() {
    const f = FLOW[idx];
    const r = f.logic().result(state);
    acc.clock += r.gameSec;
    acc.mental = r.mental;
    acc.events.push(...r.events);
    Object.assign(acc, r.carry || {});
    if (f.id === 'samseong') { acc.meters = r.meters; acc.stairDoor = r.stairDoor; acc.pushCount = r.pushCount || 0; }
    if (idx + 1 < FLOW.length) startStage(idx + 1);
    else finish();
  }

  function finish() {
    running = false;
    const arrive = acc.clock + EXIT_SEC;
    const late = arrive > DEADLINE;
    const badge = $('badge');
    badge.textContent = late ? '지각' : '정시';
    badge.className = `badge ${late ? 'late' : 'ok'}`;
    $('rArrive').textContent = R3.clockText(arrive).slice(0, 5) + (late ? ` (${Math.ceil((arrive - DEADLINE) / 60)}분 늦음)` : '');
    $('rDoor').textContent = `${acc.doorNo} 탑승 → ${acc.exitDoorNo} 하차`;
    $('rTrain').textContent = acc.attempts > 1 ? `${acc.attempts}번째 열차` : '첫 열차';
    $('rMeters').textContent = `${acc.meters}m`;
    $('rMental').textContent = `${acc.mental}`;
    $('rPush').textContent = `${acc.ridePush + acc.pushCount}명`;
    $('rSeat').textContent = acc.seatedStations > 0 ? `${acc.seatedStations}정거장 앉아서 옴` : '내내 서서 옴';
    let worst = null;
    for (const e of acc.events) if (!worst || e.penalty > worst.penalty) worst = e;
    const w = $('worst');
    w.textContent = '';
    const b = document.createElement('b');
    b.textContent = '최악의 순간';
    w.appendChild(b);
    w.appendChild(document.createTextNode(worst ? worst.text : '평화로운 출근길. 오늘은 운이 좋았습니다'));
    $('end').classList.remove('hidden');
  }

  function introKey() { return `${FLOW[idx].id}:${state.phase}`; }

  function loop(now) {
    if (!running) return;
    const f = FLOW[idx];
    const R = f.render();
    if (!intro && state.phase !== 'done' && R.INTRO[state.phase] && !seenIntro.has(introKey())) {
      intro = state.phase; seenIntro.add(introKey());
    }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!intro) {
      f.logic().step(state, dt, { move: pendingMove, tap: pendingTaps > 0, hold, joy: joyVec(), push: pushHeld(), sit: pendingSit > 0 });
      pendingSit = 0;
      if (pendingTaps > 0) pendingTaps--;
    }
    pendingMove = 0;
    R.draw(g, state, { timeScale: f.logic().GAME_TIME_SCALE, stairSteps: window.Stage3.STAIR_STEPS, intro, now, hold, joy: joyVec(), joyOrigin: joy.id != null ? joy.origin : null, push: pushHeld(), stairDoors: SAMSEONG.stairs });
    if (state.phase === 'done') stageDone();
    if (running) requestAnimationFrame(loop);
  }

  function closeIntro() { intro = null; pendingTaps = 0; pendingMove = 0; hold = 0; resetJoy(); }

  // 조이스틱 입력: 왼쪽 아래 끌기 / 오른쪽 버튼 누르고 있기 (멀티터치), 키보드는 방향키 + 스페이스
  const joy = { id: null, origin: { x: 0, y: 0 }, v: { x: 0, y: 0 }, pushId: null };
  const keys = {};
  function resetJoy() { joy.id = null; joy.pushId = null; joy.v = { x: 0, y: 0 }; }
  function toLogical(e) {
    const rect = cv.getBoundingClientRect();
    return { x: (e.clientX - rect.left) * (R3.W / rect.width), y: (e.clientY - rect.top) * (R3.H / rect.height) };
  }
  function joyVec() {
    if (joy.id != null) return joy.v;
    const x = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), y = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    const d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d };
  }
  function pushHeld() { return joy.pushId != null || !!keys[' '] || !!keys.Shift; }
  cv.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joy.id) return;
    const q = toLogical(e);
    let dx = (q.x - joy.origin.x) / 46, dy = (q.y - joy.origin.y) / 46;
    const d = Math.hypot(dx, dy);
    if (d > 1) { dx /= d; dy /= d; }
    joy.v = d < 0.15 ? { x: 0, y: 0 } : { x: dx, y: dy };
  });
  const joyUp = (e) => {
    if (e.pointerId === joy.id) { joy.id = null; joy.v = { x: 0, y: 0 }; }
    if (e.pointerId === joy.pushId) joy.pushId = null;
  };
  cv.addEventListener('pointerup', joyUp);
  cv.addEventListener('pointercancel', joyUp);

  // 입력: 구간마다 방식이 다름
  cv.addEventListener('pointerdown', (e) => {
    if (!running) return;
    e.preventDefault();
    if (intro) { closeIntro(); return; }
    const rect = cv.getBoundingClientRect();
    const left = e.clientX - rect.left < rect.width / 2;
    const mode = FLOW[idx].input;
    if (mode === 'joy') {
      const q = toLogical(e);
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
      const SB = window.CarRender.SIT;
      if (q.x >= R3.W * 0.55 && Math.hypot(q.x - SB.x, q.y - SB.y) < SB.r + 12 && (state.canSit || state.player.state === 'seat')) { pendingSit = 1; return; }
      if (q.x < R3.W * 0.55 && joy.id == null) { joy.id = e.pointerId; joy.origin = q; joy.v = { x: 0, y: 0 }; }
      else joy.pushId = e.pointerId;
      return;
    }
    if (mode === 'hold') { hold = left ? -1 : 1; return; }
    if (mode === 'tap') { pendingTaps++; return; }
    const fx = (e.clientX - rect.left) / rect.width;
    if (mode === 'zones') { if (fx > 1 / 3 && fx < 2 / 3) pendingTaps++; else pendingMove = fx <= 1 / 3 ? -1 : 1; return; }
    // 삼성역 구간
    if (state.phase === 'alight') { pendingTaps++; return; }
    if (state.phase === 'esc') {
      const side = left ? 'walk' : 'stand';
      if (side !== state.esc.col) pendingMove = left ? -1 : 1;
      else pendingTaps++;
      return;
    }
    if (state.phase === 'stairs') {
      const side = left ? 'down' : 'up';
      if (side !== state.stair.col) pendingMove = left ? -1 : 1;
      else pendingTaps++;
      return;
    }
    // 계단까지 구간: 왼쪽 1/3 이동, 가운데 밀기, 오른쪽 1/3 이동
    if (fx > 1 / 3 && fx < 2 / 3) pendingTaps++;
    else pendingMove = fx <= 1 / 3 ? -1 : 1;
  });
  const release = () => { hold = 0; };
  cv.addEventListener('pointerup', release);
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', release);

  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (intro) { if (e.key === ' ' || e.key === 'Enter') closeIntro(); return; }
    const mode = FLOW[idx].input;
    if (mode === 'joy') { if (e.key === 'z' || e.key === 'Enter') pendingSit = 1; keys[e.key] = true; e.preventDefault(); return; }
    if (mode === 'hold') { if (e.key === 'ArrowLeft') hold = -1; else if (e.key === 'ArrowRight') hold = 1; return; }
    if (mode === 'tap') { if (e.key === ' ' || e.key === 'ArrowUp') pendingTaps++; return; }
    if (mode === 'zones') { if (e.key === 'ArrowLeft') pendingMove = -1; else if (e.key === 'ArrowRight') pendingMove = 1; else if (e.key === ' ' || e.key === 'ArrowUp') pendingTaps++; return; }
    if (e.key === 'ArrowLeft') pendingMove = -1;
    else if (e.key === 'ArrowRight') pendingMove = 1;
    else if (e.key === ' ' || e.key === 'ArrowUp') pendingTaps++;
  });
  window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
    if (e.key === 'ArrowLeft' && hold === -1) hold = 0;
    if (e.key === 'ArrowRight' && hold === 1) hold = 0;
  });

  $('go').addEventListener('click', start);
  $('again').addEventListener('click', start);

  // 시작 화면 뒤 배경: 신림 승강장
  acc = { seed: 7 };
  window.Stage1Render.draw(g, window.Stage1.create({ stationData: SILLIM, targetStairs: SAMSEONG.stairs, seed: 7, clockSec: START_CLOCK, mental: 100 }), { now: 0 });
})();
