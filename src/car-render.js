// 차내 그리기: 위에서 본 2호선 한 칸, 카메라는 나를 따라감
(function (root) {
  const R3 = root.Stage3Render;
  const { C, roundRect, text, drawFlash, hud, drawIntroCard } = R3.helpers;
  const W = R3.W, H = R3.H, CX = W / 2;
  const PX = 66;               // 1m = 66px
  const VY0 = 128;             // 화면에서 열차가 보이기 시작하는 y
  const JOY = { x: 78, y: H - 92, r: 46 };
  const BTN = { x: W - 74, y: H - 92, r: 40 };
  const SIT = { x: W - 74, y: H - 190, r: 36 };

  const INTRO = {
    ride: {
      title: '차내: 신림 → 삼성 11정거장', left: '◀ 조이스틱', right: '밀기 ▶',
      lines: ['왼쪽 아래를 끌면 이동, 밀기 버튼 누르는 동안 밀고 버팀', '자리는 거의 안 남. 가방 챙기는 사람 바로 앞에서 대기', '빈자리 나면 앉기 버튼이 뜸, 늦으면 옆 사람이 앉음'],
    },
  };

  function clue(s, n) {
    if (n.kind !== 'npc' || n.state !== 'seat') return null;
    const left = n.dest - s.arrived;
    if (n.sleeper) return ['zzz', '#888780'];
    if (s.segPhase === 'move' && left === 1 && n.showsBag && s.segT > 1.0) return ['가방', '#D85A30'];
    if (n.fakeBag && s.segPhase === 'move' && s.segT > 1.0 && (s.seg + n.id) % 3 === 0) return ['가방', '#D85A30'];
    if (left === 2 && n.showsMap) return ['노선도', '#185FA5'];
    return null;
  }

  function person(g, x, y, sc, look, opt) {
    opt = opt || {};
    const r = 0.24 * PX * sc; // 물리 크기와 같음
    if (opt.backpack) roundRect(g, x - r * 0.8, y + r * 0.3, r * 1.6, r * 1.1, r * 0.3, '#633806');
    g.beginPath(); g.ellipse(x, y, r * 1.15, r * 0.75, 0, 0, Math.PI * 2);
    g.fillStyle = look.shirt; g.fill();
    if (opt.outfit === 'suit') { g.fillStyle = '#FAC775'; g.fillRect(x - 1.5, y - r * 0.2, 3, r * 0.9); }
    if (opt.outfit === 'jacket') { g.fillStyle = '#F1EFE8'; g.fillRect(x - r * 1.1, y - 2, r * 2.2, 3); }
    g.beginPath(); g.arc(x, y - r * 0.1, r * 0.55, 0, Math.PI * 2);
    g.fillStyle = look.hair; g.fill();
    if (opt.ring) { g.beginPath(); g.ellipse(x, y, r * 1.35, r * 0.95, 0, 0, Math.PI * 2); g.strokeStyle = opt.ring; g.lineWidth = 3; g.stroke(); }
  }

  function tag(g, x, y, str, color) {
    g.font = '500 10px sans-serif';
    const w = g.measureText(str).width + 10;
    roundRect(g, x - w / 2, y - 9, w, 15, 5, color);
    text(g, str, x, y + 2, 10, C.white, 'center', 500);
  }

  function draw(g, s, opts) {
    const CarL = root.Car;
    const now = opts.now || 0;
    const p = s.player;
    const OX = (W - CarL.CAR_W * PX) / 2;
    const viewM = (H - VY0) / PX;
    const camTop = Math.max(-0.5, Math.min(CarL.CAR_L + 0.5 - viewM, p.y - viewM * 0.45));
    const sx = (x) => OX + x * PX;
    const sy = (y) => VY0 + (y - camTop) * PX;
    const open = CarL.doorsOpen(s);
    const side = CarL.DOOR_SIDE[s.arrived];
    const moving = s.segPhase === 'move';

    // 바깥: 달리는 중엔 터널, 정차 중엔 문 열리는 쪽 승강장
    g.fillStyle = '#2C2C2C'; g.fillRect(0, 0, W, H);
    if (moving) {
      g.strokeStyle = '#444444'; g.lineWidth = 2;
      for (let k = 0; k < 10; k++) {
        const yy = ((k * 80 + now * 0.9) % (H + 80)) - 40;
        g.beginPath(); g.moveTo(10, yy); g.lineTo(10, yy + 30); g.moveTo(W - 10, yy + 40); g.lineTo(W - 10, yy + 70); g.stroke();
      }
    } else {
      const px0 = side === 'L' ? 0 : sx(CarL.CAR_W) + 4;
      g.fillStyle = '#B4B2A9'; g.fillRect(px0, VY0, OX - 4, H - VY0);
      g.fillStyle = C.yellow; g.fillRect(side === 'L' ? OX - 14 : px0 + 4, VY0, 6, H - VY0);
    }
    // 바닥
    g.fillStyle = '#E8E4DA'; g.fillRect(sx(0), sy(0), CarL.CAR_W * PX, CarL.CAR_L * PX);
    // 좌석
    for (const seat of s.seats) {
      const x = sx(seat.side < 0 ? 0 : CarL.CAR_W - CarL.SEAT_D), y = sy(seat.y - 0.24);
      if (y < VY0 - 40 || y > H + 10) continue;
      roundRect(g, x + 2, y, CarL.SEAT_D * PX - 4, 0.48 * PX - 2, 6, seat.prio ? '#C96A6A' : '#4A7FB5');
      if (!seat.who) {
        g.strokeStyle = '#FAC775'; g.lineWidth = 3 + Math.sin(now / 100) * 1.5;
        g.strokeRect(x + 1, y - 1, CarL.SEAT_D * PX - 2, 0.48 * PX);
      }
    }
    // 벽과 문
    g.fillStyle = '#5E5E5E';
    g.fillRect(sx(0) - 5, sy(0), 5, CarL.CAR_L * PX);
    g.fillRect(sx(CarL.CAR_W), sy(0), 5, CarL.CAR_L * PX);
    CarL.DOORS.forEach((d, i) => {
      for (const sd of ['L', 'R']) {
        const x = sd === 'L' ? sx(0) - 6 : sx(CarL.CAR_W) - 1;
        const isOpen = open && sd === side;
        g.fillStyle = isOpen ? '#E8E4DA' : '#B3B3B3';
        g.fillRect(x, sy(d - CarL.DOOR_HALF), 7, CarL.DOOR_HALF * 2 * PX);
        g.fillStyle = C.yellow;
        g.fillRect(x, sy(d - CarL.DOOR_HALF) - 3, 7, 3); g.fillRect(x, sy(d + CarL.DOOR_HALF), 7, 3);
      }
      // 문 번호 (실제 빠른하차 번호)
      const label = `${s.car}-${i + 1}`;
      const star = opts.stairDoors && opts.stairDoors.includes(label);
      text(g, label, CX, sy(d) + 4, 11, star ? '#3B6D11' : 'rgba(44,44,44,0.35)', 'center', 500);
    });
    // 기둥
    g.fillStyle = C.metal;
    for (const d of CarL.DOORS) for (const dy of [-0.75, 0.75]) for (const x of [0.62, CarL.CAR_W - 0.62]) {
      g.beginPath(); g.arc(sx(x), sy(d + dy), 4, 0, Math.PI * 2); g.fill();
    }

    // 사람들 (y 순서)
    const vis = s.bodies.filter((b) => { const y = sy(b.y); return y > VY0 - 30 && y < H + 30; }).sort((a, b) => a.y - b.y);
    for (const b of vis) {
      const x = sx(b.x), y = sy(b.y);
      if (b.kind === 'player') continue;
      if (b.state === 'seat') {
        // 무릎이 통로 쪽으로
        const dir = b.seat.side < 0 ? 1 : -1;
        const legs = b.villain === 'legs' ? 0.6 : 0.32;
        g.fillStyle = '#444441'; g.fillRect(dir > 0 ? x : x - legs * PX, y - 5, legs * PX, 10);
      }
      person(g, x, y, b.state === 'seat' ? 0.95 : 1, b.look, { backpack: b.villain === 'backpack', outfit: b.outfit, ring: b.villain === 'blocker' && Math.hypot(b.x - p.x, b.y - p.y) < 1.5 ? C.danger : null });
      if (b.villain === 'caller' && CarL.talking(s, b)) tag(g, x, y - 20, '여보세요!!', '#3B6D11');
      if (b.villain === 'leaner' && Math.hypot(b.x - p.x, b.y - p.y) < 0.6) tag(g, x, y - 20, '기댐', '#993556');
      if (b.dasher && b.seatTarget) tag(g, x, y - 20, '자리다!', C.danger);
      const c = clue(s, b);
      if (c) tag(g, x + (b.seat.side < 0 ? 20 : -20), y - 14, c[0], c[1]);
    }
    // 나
    const px = sx(p.x), py = sy(p.y);
    const squeeze = Math.min(1, s.pressure * 4);
    if (squeeze > 0.15) { g.beginPath(); g.arc(px, py, 22 + squeeze * 6, 0, Math.PI * 2); g.fillStyle = `rgba(216,90,48,${0.2 + squeeze * 0.3})`; g.fill(); }
    person(g, px, py, 1.05, { shirt: C.player, hair: '#2C2C2C' }, { ring: opts.push ? '#FAC775' : C.white });
    tag(g, px, py - 24, '나', C.player);

    // 위쪽: 시각·멘탈, 안내 전광판
    const ST = CarL.STATIONS;
    const next = ST[Math.min(ST.length - 1, s.arrived + 1)];
    const nextSide = CarL.DOOR_SIDE[Math.min(ST.length - 1, s.arrived + 1)] === 'L' ? '왼쪽' : '오른쪽';
    let led;
    if (!moving) led = s.arrived === ST.length - 1 ? '삼성역! 오른쪽 문으로 나가세요' : `${ST[s.arrived]}역, ${side === 'L' ? '왼쪽' : '오른쪽'} 문 열림`;
    else if (s.segT > CarL.MOVE_T - 1.4) led = `이번 역은 ${next}, 내리실 문은 ${nextSide}`;
    else led = `다음 역은 ${next}  (${s.arrived + 1}/11)`;
    roundRect(g, 10, 100, W - 20, 26, 6, '#1A1A1A');
    text(g, led, CX, 118, 13, '#FAC775', 'center', 500);
    hud(g, s.ctx.clockSec + s.gameAdded, s.mental, p.state === 'seat' ? '앉아서 가는 중' : `밀친 ${s.pushCount}명`);

    // 오른쪽 미니 지도: 한 칸 전체, 내 위치, 계단 가까운 문
    const mx = W - 20, my0 = 140, mh = 300;
    roundRect(g, mx - 7, my0 - 4, 14, mh + 8, 4, 'rgba(255,255,255,0.85)');
    CarL.DOORS.forEach((d, i) => {
      const yy = my0 + (d / CarL.CAR_L) * mh;
      const star = opts.stairDoors && opts.stairDoors.includes(`${s.car}-${i + 1}`);
      g.fillStyle = star ? '#3B6D11' : '#B3B3B3'; g.fillRect(mx - 7, yy - 3, 14, 6);
      if (star) text(g, '★', mx - 16, yy + 4, 11, '#3B6D11', 'center', 500);
    });
    g.fillStyle = 'rgba(24,95,165,0.25)';
    g.fillRect(mx - 7, my0 + (Math.max(0, camTop) / CarL.CAR_L) * mh, 14, (viewM / CarL.CAR_L) * mh);
    g.beginPath(); g.arc(mx, my0 + (p.y / CarL.CAR_L) * mh, 4, 0, Math.PI * 2); g.fillStyle = C.player; g.fill();

    if (s.brake && !s.brake.hit) {
      roundRect(g, 30, 150, W - 60, 46, 12, C.danger);
      text(g, '급정거! 밀기 버튼 눌러 버티기', CX, 179, 15, C.white, 'center', 500);
    }
    drawFlash(g, s);
    if (opts.intro) { drawIntroCard(g, INTRO[opts.intro], now); return; }

    // 조작: 조이스틱, 밀기 버튼
    const j = opts.joy || { x: 0, y: 0 };
    const jx = opts.joyOrigin ? opts.joyOrigin.x : JOY.x, jy = opts.joyOrigin ? opts.joyOrigin.y : JOY.y;
    g.beginPath(); g.arc(jx, jy, JOY.r, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.25)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.arc(jx + j.x * JOY.r * 0.6, jy + j.y * JOY.r * 0.6, 20, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
    g.beginPath(); g.arc(BTN.x, BTN.y, BTN.r + (opts.push ? 4 : 0), 0, Math.PI * 2);
    g.fillStyle = opts.push ? 'rgba(216,90,48,0.95)' : 'rgba(216,90,48,0.6)'; g.fill();
    text(g, '밀기', BTN.x, BTN.y + 6, 17, C.white, 'center', 500);
    // 앉기 버튼: 빈자리 바로 앞이거나 앉아 있을 때만
    if (s.canSit || p.state === 'seat') {
      const pulse = s.canSit ? (Math.sin(now / 90) + 1) * 3 : 0;
      g.beginPath(); g.arc(SIT.x, SIT.y, SIT.r + pulse, 0, Math.PI * 2);
      g.fillStyle = s.canSit ? 'rgba(59,109,17,0.95)' : 'rgba(255,255,255,0.85)'; g.fill();
      text(g, s.canSit ? '앉기!' : '일어나기', SIT.x, SIT.y + 5, s.canSit ? 17 : 13, s.canSit ? C.white : C.text, 'center', 500);
    }
  }

  root.CarRender = { draw, INTRO, JOY, BTN, SIT };
})(typeof self !== 'undefined' ? self : this);
