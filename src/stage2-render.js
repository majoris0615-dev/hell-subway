// 모듈 2 그리기: 승강장에서 열차 문을 정면으로 본 화면
(function (root) {
  const R3 = root.Stage3Render;
  const { C, roundRect, text, drawPerson, drawIntroCard, drawFlash, hud, bubble } = R3.helpers;
  const W = R3.W, H = R3.H, CX = W / 2;
  const DX0 = 80, DX1 = 280, DY0 = 150, DY1 = 470; // 문 위치

  const INTRO = {
    arrive: {
      title: '2. 신림역 탑승', tap: true,
      lines: ['내리는 사람이 다 나올 때까지 기다렸다가', '문이 비면 화면 아무 데나 연타해서 타세요', '먼저 누르면 눈총, 못 타면 다음 열차 3분'],
    },
  };
  const SHIRTS = ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#2C2C2C', '#854F0B'];
  const HAIRS = ['#2C2C2C', '#412402', '#444444', '#633806'];
  const look = (i, h) => ({ hair: HAIRS[i % 4], shirt: SHIRTS[(i * 3 + 1) % SHIRTS.length], hairStyle: h == null ? i % 3 : h, tall: 1 });

  function draw(g, s, opts) {
    const S2 = root.Stage2;
    const now = opts.now || 0;
    g.fillStyle = C.ceiling; g.fillRect(0, 0, W, H);
    g.fillStyle = C.floor; g.fillRect(0, DY1, W, H - DY1);
    g.fillStyle = C.yellow; g.fillRect(0, DY1 + 4, W, 8);

    // 열차: 들어올 때 오른쪽에서, 못 타면 왼쪽으로 떠남
    let trainX = 0;
    if (s.phase === 'arrive') trainX = (1 - Math.min(1, s.phaseTime / S2.ARRIVE)) * W * 1.2;
    if (s.phase === 'fail') trainX = -Math.max(0, s.phaseTime - 0.5) * W;
    g.fillStyle = '#D1D1D1'; g.fillRect(trainX - 20, DY0 - 30, W + 40, DY1 - DY0 + 30);
    g.fillStyle = C.line2; g.fillRect(trainX - 20, DY0 - 18, W + 40, 10);

    // 문 열림 정도
    let open = 0;
    if (s.phase === 'alight') open = Math.min(1, s.phaseTime / 0.4);
    if (s.phase === 'push') open = s.pushLeft < S2.CLOSING ? Math.max(0.15, s.pushLeft / S2.CLOSING) : 1;
    const half = (DX1 - DX0) / 2;
    const gapL = CX - half * open, gapR = CX + half * open;

    // 열린 문 안: 꽉 찬 사람들
    if (open > 0 && s.phase !== 'arrive') {
      g.fillStyle = '#5E5E5E'; g.fillRect(gapL + trainX, DY0, gapR - gapL, DY1 - DY0);
      g.save(); g.beginPath(); g.rect(gapL + trainX, DY0, gapR - gapL, DY1 - DY0); g.clip();
      let i = 0;
      for (const [y, sc, xs] of [[330, 0.6, [-80, -40, 0, 40, 80]], [400, 0.75, [-70, -22, 22, 70]], [470, 0.9, [-55, 0, 55]]]) {
        for (const ox of xs) drawPerson(g, CX + ox + trainX, y, sc, look(i++), { front: i % 2 === 0 });
      }
      // 문 앞 버티는 사람
      if (s.block > 0) {
        const h = drawPerson(g, CX + trainX, 480, 1.05, look(9, 0), { front: true, phone: true });
        bubble(g, CX + 40, h.headY - 10, 1, '!', C.danger);
      }
      g.restore();
    }
    // 문짝
    roundRect(g, DX0 + trainX - (half * open), DY0, half, DY1 - DY0, 3, '#B3B3B3');
    roundRect(g, CX + trainX + half * open, DY0, half, DY1 - DY0, 3, '#B3B3B3');
    roundRect(g, DX0 + trainX - (half * open) + 18, DY0 + 24, half - 36, 120, 4, C.glass);
    roundRect(g, CX + trainX + half * open + 18, DY0 + 24, half - 36, 120, 4, C.glass);
    // 스크린도어 틀
    g.fillStyle = C.wall; g.fillRect(0, DY0 - 40, DX0 - 22, DY1 - DY0 + 40); g.fillRect(DX1 + 22, DY0 - 40, W - DX1 - 22, DY1 - DY0 + 40);
    g.fillRect(0, DY0 - 52, W, 24);
    text(g, `${s.ctx.doorNo || ''}  강남 방면`, CX, DY0 - 35, 13, '#0C447C', 'center', 500);

    // 내리는 사람들: 문에서 나와 양옆으로 빠짐
    if (s.phase === 'alight') {
      const t = s.phaseTime / S2.ALIGHT;
      for (let k = 0; k < 4; k++) {
        const p = Math.max(0, Math.min(1, t * 1.6 - k * 0.22));
        if (p <= 0 || p >= 1) continue;
        const side = k % 2 ? 1 : -1;
        drawPerson(g, CX + side * p * 170, 470 + p * 120, 0.8 + p * 0.4, look(k + 5), { front: true });
      }
    }

    // 내 앞 줄 선 사람들 (게이지 차면 안으로 빨려 들어감)
    const ahead = Math.max(0, Math.round(Math.min(5, s.queueLen) * (1 - s.gauge / 100)));
    for (let k = ahead - 1; k >= 0; k--) {
      const side = k % 2 ? 1 : -1;
      drawPerson(g, CX + side * 28, 500 + k * 20, 0.85 + k * 0.06, look(k + 11), {});
    }
    // 옆에서 밀고 들어오는 사람
    if (s.shoveWarn > 0 || s.shoveFlash > 0) {
      const x = s.shoveFlash > 0 ? CX + s.shoveSide * 60 : (s.shoveSide > 0 ? W - 40 : 40);
      const h = drawPerson(g, x, 590, 1.0, look(7, 1), {});
      if (s.shoveWarn > 0) bubble(g, x, h.headY - 30, 1, '!', C.danger);
    }
    // 문 닫힐 때 뛰어드는 사람
    if (s.dash > 0) {
      const x = CX + (s.dash / 0.8) * 200;
      drawPerson(g, x, 560, 1.0, look(3, 2), { shover: true });
    }
    // 나
    drawPerson(g, CX, 660, 1.2, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });

    if (s.phase === 'push' && s.pushLeft < S2.CLOSING && Math.floor(now / 200) % 2 === 0) {
      roundRect(g, 60, 104, W - 120, 34, 10, C.danger);
      text(g, '출입문 닫습니다', CX, 127, 16, C.white, 'center', 500);
    }
    if (s.phase === 'fail') {
      roundRect(g, 40, 230, W - 80, 70, 14, C.white);
      text(g, '못 탔다...', CX, 260, 18, C.danger, 'center', 500);
      text(g, '다음 열차 3분 뒤', CX, 286, 14, C.text);
    }

    // 게이지와 문 닫힘 타이머
    if (s.phase === 'push') {
      roundRect(g, 30, 64, W - 60, 30, 10, C.white);
      text(g, '문 닫힘까지', 42, 84, 12, C.text, 'left');
      roundRect(g, 118, 74, W - 160, 10, 5, '#EFEFEF');
      const tr = Math.max(0, Math.min(1, s.pushLeft / S2.PUSH));
      roundRect(g, 118, 74, Math.max(5, (W - 160) * tr), 10, 5, tr > 0.3 ? '#EF9F27' : C.danger);
      roundRect(g, 30, 560, W - 60, 60, 14, C.white);
      text(g, s.block > 0 ? '문 앞을 막고 있어서 잘 안 들어감' : '연타해서 타기', CX, 582, 14, s.block > 0 ? C.danger : C.text, 'center', 500);
      roundRect(g, 46, 594, W - 92, 14, 7, '#EFEFEF');
      roundRect(g, 46, 594, Math.max(7, (W - 92) * Math.min(1, s.gauge / 100)), 14, 7, C.player);
    }

    hud(g, s.ctx.clockSec + s.time * S2.GAME_TIME_SCALE + s.extraGameSec, s.mental, `${s.attempt}번째 열차`);
    drawFlash(g, s);
    if (opts.intro) { drawIntroCard(g, INTRO[opts.intro], now); return; }

    // 조작 표시
    const pulse = (Math.sin(now / 120) + 1) / 2;
    if (s.phase === 'alight' || s.phase === 'arrive') {
      roundRect(g, CX - 70, 500, 140, 44, 12, 'rgba(250,199,117,0.95)');
      text(g, '기다려!', CX, 529, 18, '#633806', 'center', 500);
    } else if (s.phase === 'push') {
      g.beginPath(); g.arc(CX, 505, 40 + pulse * 6, 0, Math.PI * 2); g.fillStyle = 'rgba(216,90,48,0.85)'; g.fill();
      text(g, '연타!', CX, 513, 20, C.white, 'center', 500);
    }
  }

  root.Stage2Render = { draw, INTRO };
})(typeof self !== 'undefined' ? self : this);
