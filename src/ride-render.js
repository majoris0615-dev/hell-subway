// 차내 연출 그리기: 꽉 찬 열차 안 + 위쪽 노선도
(function (root) {
  const R3 = root.Stage3Render;
  const { C, roundRect, text, drawPerson, drawFlash, hud } = R3.helpers;
  const W = R3.W, H = R3.H, CX = W / 2;
  const SHIRTS = ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#2C2C2C', '#854F0B', '#0C447C'];
  const HAIRS = ['#2C2C2C', '#412402', '#444444', '#633806', '#B3B3B3'];

  function draw(g, s, opts) {
    const ST = root.Ride.STATIONS;
    const now = opts.now || 0;
    const sway = Math.sin(now / 400) * 4;
    g.fillStyle = '#EFEFEF'; g.fillRect(0, 0, W, H);
    // 창문과 손잡이
    g.fillStyle = '#444444'; g.fillRect(0, 150, W, 90);
    g.strokeStyle = C.metal; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, 146); g.lineTo(W, 146); g.stroke();
    for (let x = 20; x < W; x += 44) {
      g.beginPath(); g.moveTo(x + sway, 146); g.lineTo(x + sway * 1.5, 176); g.stroke();
      g.beginPath(); g.arc(x + sway * 1.5, 184, 8, 0, Math.PI * 2); g.stroke();
    }
    // 꽉 찬 사람들 (뒤에서 앞으로)
    let i = 0;
    for (const [y, sc, n] of [[330, 0.6, 7], [400, 0.78, 6], [490, 0.98, 5], [600, 1.2, 4]]) {
      for (let k = 0; k < n; k++) {
        const x = (k + 0.5) * (W / n) + ((i % 2) ? 8 : -8) + sway * sc;
        drawPerson(g, x, y, sc, { hair: HAIRS[i % HAIRS.length], shirt: SHIRTS[(i * 5) % SHIRTS.length], hairStyle: i % 3, tall: 1 },
          { front: i % 3 === 0, phone: i % 4 === 1, backpack: i % 7 === 3 });
        i++;
      }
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
    const tx = sx(Math.min(s.pos, ST.length - 1));
    roundRect(g, tx - 10, 93, 20, 14, 4, C.player);
    // 전광판
    const next = ST[Math.min(ST.length - 1, s.arrived + 1)];
    roundRect(g, 40, 254, W - 80, 36, 6, '#2C2C2C');
    text(g, s.arrived >= ST.length - 1 ? '이번 역은 삼성, 내리실 문은 오른쪽' : `다음 역은 ${next}`, CX, 278, 15, '#FAC775', 'center', 500);

    hud(g, s.ctx.clockSec + s.gameAdded, s.mental, '차내');
    drawFlash(g, s);
    roundRect(g, CX - 80, H - 56, 160, 36, 10, 'rgba(255,255,255,0.85)');
    text(g, '누르면 빨리 가기', CX, H - 33, 13, C.text, 'center', 500);
  }

  root.RideRender = { draw, INTRO: {} };
})(typeof self !== 'undefined' ? self : this);
