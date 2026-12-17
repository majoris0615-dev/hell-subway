// 모듈 3 시험판: 화면 크기, 입력, 시작과 결과 화면 연결
(function () {
  const STATION = '2호선|삼성|종합운동장';
  const START_CLOCK = 8 * 3600 + 57 * 60; // 08:57:00에 삼성역 하차
  const EXIT_SEC = 60;                    // 계단 위에서 출구까지 자동 처리 시간(게임 초)
  const DEADLINE = 9 * 3600;

  const R = window.Stage3Render;
  const cv = document.getElementById('cv');
  const g = cv.getContext('2d');
  const $ = (id) => document.getElementById(id);

  let scale = 1;
  function fit() {
    const dpr = window.devicePixelRatio || 1;
    scale = Math.min(window.innerWidth / R.W, window.innerHeight / R.H);
    cv.style.width = `${R.W * scale}px`;
    cv.style.height = `${R.H * scale}px`;
    cv.width = Math.round(R.W * scale * dpr);
    cv.height = Math.round(R.H * scale * dpr);
    g.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }
  window.addEventListener('resize', fit);
  fit();

  // 칸 고르기
  const stationData = window.SUBWAY_STATIONS[STATION];
  const hintCars = new Set(stationData.stairs.map((d) => d.split('-')[0]));
  let car = 5;
  const carsEl = $('cars');
  for (let c = 1; c <= 10; c++) {
    const b = document.createElement('button');
    b.textContent = c;
    if (hintCars.has(String(c))) b.classList.add('hint');
    b.addEventListener('click', () => { car = c; markCar(); });
    carsEl.appendChild(b);
  }
  function markCar() { [...carsEl.children].forEach((b, i) => b.classList.toggle('on', i + 1 === car)); }
  markCar();

  let state = null, last = 0, running = false;
  let pendingMove = 0, pendingTaps = 0;

  function start() {
    state = window.Stage3.create({
      stationData, doorNo: `${car}-2`, crowd: 1.45, // 2호선 출근시간 최고 혼잡도 144.6% (2026년 2분기)
      seed: Math.floor(Math.random() * 1e9), clockSec: START_CLOCK, mental: 100,
    });
    pendingMove = 0; pendingTaps = 0;
    $('start').classList.add('hidden');
    $('end').classList.add('hidden');
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function finish() {
    running = false;
    const r = window.Stage3.result(state);
    const arrive = START_CLOCK + r.gameSec + EXIT_SEC;
    const late = arrive > DEADLINE;
    const badge = $('badge');
    badge.textContent = late ? '지각' : '정시';
    badge.className = `badge ${late ? 'late' : 'ok'}`;
    $('rArrive').textContent = R.clockText(arrive).slice(0, 5) + (late ? ` (${Math.ceil((arrive - DEADLINE) / 60)}분 늦음)` : '');
    $('rDoor').textContent = `${car}-2 → 계단 ${r.stairDoor}`;
    $('rMeters').textContent = `${r.meters}m`;
    $('rMental').textContent = `${r.mental}`;
    const w = $('worst');
    w.textContent = '';
    const b = document.createElement('b');
    b.textContent = '최악의 순간';
    w.appendChild(b);
    w.appendChild(document.createTextNode(r.worst ? r.worst.text : '평화로운 출근길. 오늘은 운이 좋았습니다'));
    $('end').classList.remove('hidden');
  }

  // 구간 안내: 처음 들어가는 구간이면 멈추고 조작법을 보여줌 (한 번 본 건 다시 안 띄움)
  const seenIntro = new Set();
  let intro = null;

  function loop(now) {
    if (!running) return;
    if (!intro && !seenIntro.has(state.phase) && state.phase !== 'done') { intro = state.phase; seenIntro.add(intro); }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!intro) {
      window.Stage3.step(state, dt, { move: pendingMove, tap: pendingTaps > 0 });
      if (pendingTaps > 0) pendingTaps--;
    }
    pendingMove = 0;
    R.draw(g, state, { timeScale: window.Stage3.GAME_TIME_SCALE, stairSteps: window.Stage3.STAIR_STEPS, intro, now });
    if (state.phase === 'done') { finish(); return; }
    requestAnimationFrame(loop);
  }

  function closeIntro() { intro = null; pendingTaps = 0; pendingMove = 0; }

  // 입력: 하차는 아무 데나 연타, 승강장은 왼쪽/오른쪽, 계단은 누른 쪽 칸에서 연타
  cv.addEventListener('pointerdown', (e) => {
    if (!running) return;
    e.preventDefault();
    if (intro) { closeIntro(); return; }
    const rect = cv.getBoundingClientRect();
    const left = e.clientX - rect.left < rect.width / 2;
    if (state.phase === 'alight') { pendingTaps++; return; }
    if (state.phase === 'stairs') {
      const side = left ? 'down' : 'up';
      if (side !== state.stair.col) pendingMove = left ? -1 : 1;
      else pendingTaps++;
      return;
    }
    pendingMove = left ? -1 : 1;
  });
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (intro) { if (e.key === ' ' || e.key === 'Enter') closeIntro(); return; }
    if (e.key === 'ArrowLeft') pendingMove = -1;
    else if (e.key === 'ArrowRight') pendingMove = 1;
    else if (e.key === ' ' || e.key === 'ArrowUp') { if (state.phase !== 'run') pendingTaps++; }
  });

  $('go').addEventListener('click', start);
  $('again').addEventListener('click', start);
  $('back').addEventListener('click', () => { $('end').classList.add('hidden'); $('start').classList.remove('hidden'); });

  // 시작 화면 뒤 배경
  R.draw(g, window.Stage3.create({ stationData, doorNo: '5-2', seed: 7, clockSec: START_CLOCK }), { timeScale: window.Stage3.GAME_TIME_SCALE, stairSteps: window.Stage3.STAIR_STEPS });
})();
