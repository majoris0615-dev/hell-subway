// 모듈 1 그리기: 신림 승강장을 옆에서 본 화면
(function (root) {
  const R3 = root.Stage3Render;
  const { C, roundRect, text, drawPerson, drawIntroCard, hud } = R3.helpers;
  const W = R3.W, H = R3.H, CX = W / 2;
  const GAP = 76;            // 문 사이 간격(px)
  const DOOR_TOP = 176, DOOR_BOTTOM = 300;

  const INTRO = {
    pick: {
      title: '1. 신림 승강장 줄 서기', left: '◀ 누르고 있기', right: '누르고 있기 ▶',
      lines: ['열차가 오기 전에 탈 칸 문 앞으로 가세요', '초록 표시는 삼성역 계단과 가까운 문', '좋은 문일수록 줄이 길어서 타기 힘듦'],
    },
  };

  const LOOKS = ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#854F0B', '#2C2C2C', '#0C447C'];
  const HAIRS = ['#2C2C2C', '#444444', '#412402', '#633806'];

  function draw(g, s, opts) {
    const S1 = root.Stage1;
    const now = opts.now || 0;
    const wx = (i) => CX + (i - s.x) * GAP;
    g.fillStyle = C.ceiling; g.fillRect(0, 0, W, H);
    // 바닥
    g.fillStyle = C.floor; g.fillRect(0, DOOR_BOTTOM, W, H - DOOR_BOTTOM);
    g.fillStyle = C.yellow; g.fillRect(0, DOOR_BOTTOM + 6, W, 7);
    // 스크린도어 벽
    g.fillStyle = C.wall; g.fillRect(0, DOOR_TOP - 16, W, DOOR_BOTTOM - DOOR_TOP + 16);

    const near = Math.round(s.x);
    for (let i = Math.max(0, Math.floor(s.x) - 4); i <= Math.min(S1.DOORS - 1, Math.ceil(s.x) + 4); i++) {
      const x = wx(i);
      roundRect(g, x - 22, DOOR_TOP, 44, DOOR_BOTTOM - DOOR_TOP, 3, C.glass);
      g.strokeStyle = C.frame; g.lineWidth = 2;
      g.beginPath(); g.moveTo(x, DOOR_TOP); g.lineTo(x, DOOR_BOTTOM); g.stroke();
      text(g, S1.toDoor(i), x, DOOR_TOP - 3, 12, C.text, 'center', 500);
      if (i % 4 === 0) text(g, `${i / 4 + 1}호차`, x + GAP * 1.5, DOOR_TOP - 22, 13, '#0C447C', 'center', 500);
      if (s.hintIdx.includes(i)) {
        roundRect(g, x - 34, DOOR_TOP + 6, 68, 20, 6, C.line2);
        text(g, '삼성 계단', x, DOOR_TOP + 20, 11, C.line2Light, 'center', 500);
      }
      if (i === near) {
        g.strokeStyle = C.player; g.lineWidth = 3;
        g.strokeRect(x - 25, DOOR_TOP - 3, 50, DOOR_BOTTOM - DOOR_TOP + 6);
      }
      // 계단 (문 사이)
      if (s.stairIdx.includes(i)) {
        const sx = x + GAP / 2;
        roundRect(g, sx - 26, 330, 52, 92, 4, '#878787');
        for (let k = 0; k < 6; k++) { g.fillStyle = k % 2 ? '#B3B3B3' : '#D1D1D1'; g.fillRect(sx - 22, 336 + k * 14, 44, 12); }
        text(g, '계단', sx, 440, 12, C.text, 'center', 500);
      }
      // 줄 선 사람들 (문을 바라봄 = 뒷모습)
      const q = s.queues[i];
      for (let k = Math.min(q, 12) - 1; k >= 0; k--) {
        const side = k % 2 ? 1 : -1;
        const sc = 0.42 + k * 0.025;
        const look = { hair: HAIRS[(i + k) % 4], shirt: LOOKS[(i * 3 + k) % LOOKS.length], hairStyle: (i + k) % 3, tall: 1 };
        drawPerson(g, x + side * 11, 336 + Math.floor(k / 2) * 30, sc, look, {});
      }
      if (q > 12) text(g, `+${q - 12}`, x, 540, 12, C.text, 'center', 500);
    }

    // 플레이어
    drawPerson(g, CX, 612, 0.95, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });

    // 전체 칸 지도
    roundRect(g, 10, 62, W - 20, 70, 10, C.white);
    const mx = (i) => 26 + (i / (S1.DOORS - 1)) * (W - 52);
    for (let c = 0; c < 10; c++) roundRect(g, mx(c * 4) - 4, 80, mx(c * 4 + 3) - mx(c * 4) + 8, 16, 3, '#B5D4F4');
    for (const i of s.stairIdx) { g.fillStyle = '#5E5E5E'; g.fillRect(mx(i) - 2, 100, 4, 10); }
    for (const i of s.hintIdx) { g.beginPath(); g.arc(mx(i), 88, 4, 0, Math.PI * 2); g.fillStyle = C.line2; g.fill(); }
    g.beginPath(); g.arc(mx(s.x), 120, 6, 0, Math.PI * 2); g.fillStyle = C.player; g.fill();
    text(g, '1호차', 26, 76, 10, '#5E5E5E', 'left');
    text(g, '10호차', W - 26, 76, 10, '#5E5E5E', 'right');
    text(g, '초록: 삼성 계단  회색: 신림 계단', CX, 126, 10, '#5E5E5E', 'center');

    // 선택 정보
    roundRect(g, 60, 452, W - 120, 30, 10, 'rgba(255,255,255,0.92)');
    text(g, `${S1.toDoor(near)} 문 앞, 줄 ${s.queues[near]}명`, CX, 472, 14, C.text, 'center', 500);

    const left = Math.max(0, Math.ceil(S1.WAIT - s.time));
    hud(g, s.ctx.clockSec + s.time * S1.GAME_TIME_SCALE, s.mental, `열차 ${left}초`);

    if (opts.intro) { drawIntroCard(g, INTRO[opts.intro], now); return; }
    for (const side of [-1, 1]) {
      const x = side < 0 ? 50 : W - 50;
      g.beginPath(); g.arc(x, H - 70, 34, 0, Math.PI * 2);
      g.fillStyle = opts.hold === side ? 'rgba(216,90,48,0.9)' : 'rgba(255,255,255,0.8)'; g.fill();
      text(g, side < 0 ? '◀' : '▶', x, H - 62, 24, opts.hold === side ? C.white : C.text, 'center', 500);
    }
  }

  root.Stage1Render = { draw, INTRO };
})(typeof self !== 'undefined' ? self : this);
