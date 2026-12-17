// 차내 그리기: 꽉 찬 열차 안, 위쪽 노선도, 사건별 경고와 조작 표시
(function (root) {
  const R3 = root.Stage3Render;
  const { C, roundRect, text, drawPerson, drawFlash, hud, bubble, drawIntroCard } = R3.helpers;
  const W = R3.W, H = R3.H, CX = W / 2;
  const SHIRTS = ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#2C2C2C', '#854F0B', '#0C447C'];
  const HAIRS = ['#2C2C2C', '#412402', '#444444', '#633806', '#B3B3B3'];
  const DOOR_X = W - 44; // 오른쪽이 출입문

  const INTRO = {
    ride: {
      title: '차내 11정거장', left: '◀ 피하기', mid: '잡기·버티기', right: '피하기 ▶',
      lines: ['! 가 뜬 반대쪽을 눌러 백팩·팔꿈치 피하기', '급정거, 밀려들어올 땐 가운데 연타', '빈자리는 그쪽 3번 연타, 앉으면 문에서 멀어짐'],
    },
  };

  function seatRow(g, side, glow) {
    const x = side < 0 ? 0 : W - 70;
    roundRect(g, x, 520, 70, 150, 10, '#97C459');
    if (glow) { g.strokeStyle = '#FAC775'; g.lineWidth = 4; g.strokeRect(x + 4, 540, 62, 60); }
  }

  // 사건 남은 시간 막대
  function timeBar(g, left, full) {
    const r = Math.max(0, Math.min(1, left / full));
    roundRect(g, 46, 370, W - 92, 8, 4, 'rgba(255,255,255,0.7)');
    roundRect(g, 46, 370, Math.max(4, (W - 92) * r), 8, 4, '#FAC775');
  }

  function draw(g, s, opts) {
    const RD = root.Ride;
    const ST = RD.STATIONS;
    const now = opts.now || 0;
    const ev = s.ev && s.ev.live && !s.ev.done ? s.ev : null;
    const braking = ev && ev.type === 'brake';
    const sway = Math.sin(now / 400) * 4 + (braking ? Math.sin(now / 40) * 10 : 0);
    g.fillStyle = '#EFEFEF'; g.fillRect(0, 0, W, H);
    // 창문과 손잡이
    g.fillStyle = s.segPhase === 'stop' ? '#B5D4F4' : '#444444'; g.fillRect(0, 150, W, 90);
    g.strokeStyle = C.metal; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 146); g.lineTo(W, 146); g.stroke();
    for (let x = 20; x < W; x += 44) {
      g.beginPath(); g.moveTo(x + sway, 146); g.lineTo(x + sway * 1.5, 176); g.stroke();
      g.beginPath(); g.arc(x + sway * 1.5, 184, 8, 0, Math.PI * 2); g.stroke();
    }
    // 오른쪽 출입문 (정차 중엔 열림)
    const open = s.segPhase === 'stop' ? 1 : 0;
    g.fillStyle = open ? '#B5D4F4' : '#B3B3B3'; g.fillRect(DOOR_X - 20, 250, 64, 420);
    text(g, '출입문', DOOR_X + 8, 270, 11, C.text, 'center', 500);

    // 꽉 찬 사람들 (뒤에서 앞으로)
    let i = 0;
    const surging = ev && ev.type === 'surge';
    for (const [y, sc, n] of [[330, 0.6, 7], [400, 0.78, 6], [490, 0.98, 5]]) {
      for (let k = 0; k < n; k++) {
        const x = (k + 0.5) * (W / n) + ((i % 2) ? 8 : -8) + sway * sc - (surging ? 10 : 0);
        drawPerson(g, x, y, sc, { hair: HAIRS[i % HAIRS.length], shirt: SHIRTS[(i * 5) % SHIRTS.length], hairStyle: i % 3, tall: 1 },
          { front: i % 3 === 0, phone: i % 4 === 1, backpack: i % 7 === 3 });
        i++;
      }
    }
    // 빈자리
    if (ev && ev.type === 'seat') seatRow(g, ev.side, true);
    if (s.seated) seatRow(g, -1, false);

    // 나: 문에서 얼마나 떨어졌는지에 따라 위치
    const px = s.seated ? 36 : DOOR_X - 70 - s.depth * 62;
    const py = s.seated ? 630 : 660;
    drawPerson(g, px + sway, py, s.seated ? 1.0 : 1.2, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });
    // 앞줄 사람들 (나를 둘러쌈)
    for (const [ox, k] of [[-80, 1], [80, 2]]) {
      if (s.seated) break;
      drawPerson(g, px + ox + sway, 640, 1.1, { hair: HAIRS[k], shirt: SHIRTS[k + 3], hairStyle: k, tall: 1 }, { front: k === 2 });
    }

    // 사건 표시
    if (ev && ev.type === 'jab') {
      const x = ev.side < 0 ? 40 : W - 40;
      bubble(g, x, 560, 1.2, '!', C.danger);
      roundRect(g, x - 34, 600, 68, 26, 8, C.danger);
      text(g, ev.what[0], x, 618, 13, C.white, 'center', 500);
      roundRect(g, 30, 300, W - 60, 64, 14, C.danger);
      text(g, `${ev.side < 0 ? '왼쪽' : '오른쪽'}에서 ${ev.what[0]}!`, CX, 326, 16, C.white, 'center', 500);
      text(g, `${ev.side < 0 ? '오른쪽 ▶' : '◀ 왼쪽'} 눌러서 피하기`, CX, 350, 14, C.white, 'center', 500);
      timeBar(g, ev.warn, 1.4);
    }
    if (braking) {
      roundRect(g, 40, 300, W - 80, 56, 14, C.danger);
      text(g, '급정거! 가운데 눌러 손잡이 잡기', CX, 334, 16, C.white, 'center', 500);
      timeBar(g, ev.warn, 1.3);
    }
    if (surging) {
      roundRect(g, 30, 300, W - 60, 64, 14, C.white);
      text(g, '밀려들어온다! 가운데 연타로 버티기', CX, 324, 14, C.danger, 'center', 500);
      roundRect(g, 46, 338, W - 92, 14, 7, '#EFEFEF');
      roundRect(g, 46, 338, Math.max(7, (W - 92) * Math.min(1, ev.meter / 100)), 14, 7, C.player);
    }
    if (ev && ev.type === 'seat') {
      roundRect(g, 30, 300, W - 60, 56, 14, C.white);
      text(g, `${ev.side < 0 ? '◀ 왼쪽' : '오른쪽 ▶'} 빈자리! 3번 빠르게 (${ev.count}/3)`, CX, 334, 15, '#3B6D11', 'center', 500);
      timeBar(g, ev.left, 2.2);
    }

    // 위쪽 노선도
    roundRect(g, 10, 62, W - 20, 76, 10, C.white);
    const sx = (k) => 28 + (k / (ST.length - 1)) * (W - 56);
    g.strokeStyle = '#97C459'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(sx(0), 100); g.lineTo(sx(ST.length - 1), 100); g.stroke();
    ST.forEach((name, k) => {
      g.beginPath(); g.arc(sx(k), 100, 5, 0, Math.PI * 2);
      g.fillStyle = k <= s.arrived ? C.line2 : C.white; g.fill();
      g.strokeStyle = C.line2; g.lineWidth = 2; g.stroke();
      if (k === 0 || k === ST.length - 1 || k === s.arrived || ['사당', '교대', '강남'].includes(name)) {
        text(g, name, sx(k), k % 2 ? 126 : 86, 10, k === s.arrived ? C.text : '#5E5E5E', 'center', k === s.arrived ? 500 : 400);
      }
    });
    roundRect(g, sx(Math.min(s.pos, ST.length - 1)) - 10, 93, 20, 14, 4, C.player);
    // 전광판
    const next = ST[Math.min(ST.length - 1, s.arrived + 1)];
    roundRect(g, 40, 254, W - 120, 36, 6, '#2C2C2C');
    text(g, s.segPhase === 'stop' ? `${ST[s.arrived]}, 문이 열립니다` : `다음 역은 ${next}`, CX - 20, 278, 14, '#FAC775', 'center', 500);

    hud(g, s.ctx.clockSec + s.gameAdded, s.mental, s.seated ? '앉음' : `문까지 ${s.depth}명`);
    drawFlash(g, s);
    if (opts.intro) { drawIntroCard(g, INTRO[opts.intro], now); return; }

    // 조작 표시: 왼쪽 1/3, 가운데, 오른쪽 1/3
    // 지금 눌러야 할 버튼만 주황으로 깜빡임, 할 일 없으면 "그냥 버티는 중"
    let want = null, mid = '가운데';
    if (ev) {
      if (ev.type === 'jab') want = ev.side < 0 ? 2 : 0;
      else if (ev.type === 'seat') want = ev.side < 0 ? 0 : 2;
      else { want = 1; mid = ev.type === 'brake' ? '잡기!' : '버티기!'; }
    } else if (s.segPhase === 'stop' && (s.seated || s.depth > 0)) { want = 1; mid = s.seated ? '일어나기' : '문 쪽으로'; }
    const pulse = (Math.sin(now / 120) + 1) / 2;
    if (want == null) {
      roundRect(g, CX - 110, H - 60, 220, 40, 12, 'rgba(255,255,255,0.75)');
      text(g, s.seated ? '앉아서 가는 중' : '손잡이 잡고 버티는 중', CX, H - 34, 14, C.text, 'center', 500);
      return;
    }
    [[60, '◀'], [CX, mid], [W - 60, '▶']].forEach(([x, t], k) => {
      const on = k === want;
      const grow = on ? pulse * 6 : 0;
      roundRect(g, x - 48 - grow, H - 64 - grow, 96 + grow * 2, 48 + grow * 2, 12, on ? 'rgba(216,90,48,0.95)' : 'rgba(255,255,255,0.35)');
      text(g, t, x, H - 34, k === 1 ? 15 : 22, on ? C.white : 'rgba(44,44,44,0.5)', 'center', 500);
    });
  }

  root.RideRender = { draw, INTRO };
})(typeof self !== 'undefined' ? self : this);
