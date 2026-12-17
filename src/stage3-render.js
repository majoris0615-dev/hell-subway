// 모듈 3 그리기: 규칙 상태(state)를 받아 캔버스에 그리기만 함
(function (root) {
  const W = 360, H = 640;              // 논리 해상도(세로 폰 화면)
  const CX = W / 2, HY = 150, PY = 610; // 소실점 x, 지평선 y, 플레이어 발 위치 y
  const ZC = 3.2;                      // 카메라 거리
  const LW = 60;                       // 플레이어 위치에서 레인 한 칸 폭(px)
  const EDGE = 2.75;                   // 승강장 끝(레인 단위)
  const C = {
    wall: '#B5D4F4', wallDark: '#85B7EB', ceiling: '#E6F1FB', floor: '#D1D1D1', floorLine: '#EFEFEF',
    yellow: '#FAC775', glass: '#E6F1FB', frame: '#378ADD', line2: '#3B6D11', line2Light: '#EAF3DE',
    skin: '#F5C4B3', text: '#2C2C2C', white: '#FFFFFF', danger: '#E24B4A', player: '#D85A30',
    metal: '#878787', drunk: 'rgba(99,153,34,0.28)', cap: '#E24B4A',
  };

  function proj(zRel, xLane) {
    const s = ZC / (Math.max(zRel, -ZC + 0.4) + ZC);
    return { x: CX + xLane * LW * s, y: HY + (PY - HY) * s, s };
  }
  function wallPt(zRel, xLane, hm) {
    const p = proj(zRel, xLane);
    return { x: p.x, y: p.y - hm * LW * 1.5 * p.s };
  }
  function quad(g, pts, fill) {
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  function roundRect(g, x, y, w, h, r, fill) {
    g.beginPath();
    if (g.roundRect) g.roundRect(x, y, w, h, Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)));
    else g.rect(x, y, w, h);
    g.fillStyle = fill;
    g.fill();
  }
  function text(g, str, x, y, size, color, align, weight) {
    g.fillStyle = color;
    g.font = `${weight || 400} ${Math.max(9, Math.round(size))}px sans-serif`;
    g.textAlign = align || 'center';
    g.fillText(str, x, y);
  }

  // ───── 승강장 배경 ─────
  function drawStation(g, pz) {
    g.fillStyle = C.ceiling;
    g.fillRect(0, 0, W, H);
    const FAR = 45, WALL_H = 2.2;
    quad(g, [proj(FAR, -EDGE), proj(FAR, EDGE), proj(-2, EDGE), proj(-2, -EDGE)], C.floor);
    for (const side of [-1, 1]) {
      quad(g, [proj(FAR, side * 2.42), proj(FAR, side * 2.56), proj(-2, side * 2.56), proj(-2, side * 2.42)], C.yellow);
    }
    g.strokeStyle = C.floorLine;
    g.lineWidth = 1;
    const tile = 2.5;
    for (let z = -((pz % tile) + tile); z < FAR; z += tile) {
      const a = proj(z, -EDGE), b = proj(z, EDGE);
      g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    for (const side of [-1, 1]) {
      quad(g, [wallPt(FAR, side * EDGE, 0), wallPt(FAR, side * EDGE, WALL_H), wallPt(-2, side * EDGE, WALL_H), wallPt(-2, side * EDGE, 0)], C.wall);
      const door = 4;
      for (let z = -((pz % door) + door); z < FAR; z += door) {
        const z1 = z + 0.35, z2 = z + door - 0.35;
        if (z2 < -1.5) continue;
        quad(g, [wallPt(z1, side * EDGE, 0.08), wallPt(z1, side * EDGE, 1.6), wallPt(z2, side * EDGE, 1.6), wallPt(z2, side * EDGE, 0.08)], C.glass);
        const m1 = wallPt(z + door / 2, side * EDGE, 0.08), m2 = wallPt(z + door / 2, side * EDGE, 1.6);
        g.strokeStyle = C.frame; g.lineWidth = Math.max(1, 2 * proj(z, 0).s);
        g.beginPath(); g.moveTo(m1.x, m1.y); g.lineTo(m2.x, m2.y); g.stroke();
      }
      const signGap = 14;
      for (let z = -(pz % signGap) + 6; z < FAR; z += signGap) {
        if (z < -1) continue;
        const a = wallPt(z, side * EDGE, 2.05), b = wallPt(z + 2.4, side * EDGE, 2.05);
        const c = wallPt(z + 2.4, side * EDGE, 1.78), d = wallPt(z, side * EDGE, 1.78);
        quad(g, [a, b, c, d], C.line2);
        const s = proj(z + 1.2, 0).s;
        if (s > 0.12) text(g, '삼성', (a.x + b.x) / 2, (a.y + d.y) / 2 + 6 * s, 20 * s, C.line2Light, 'center', 500);
      }
    }
  }

  function drawStairsGate(g, zRel) {
    if (zRel > 45) return;
    const half = 1.5, steps = 9;
    quad(g, [wallPt(zRel, -1.6, 0), wallPt(zRel, -1.6, 2.2), wallPt(zRel, 1.6, 2.2), wallPt(zRel, 1.6, 0)], C.wallDark);
    for (let i = 0; i < steps; i++) {
      const h1 = (i / steps) * 1.9, h2 = ((i + 1) / steps) * 1.9;
      quad(g, [wallPt(zRel, -half, h1), wallPt(zRel, half, h1), wallPt(zRel, half, h2), wallPt(zRel, -half, h2)], i % 2 ? '#D1D1D1' : '#B3B3B3');
    }
    const a = wallPt(zRel, -0.9, 2.15), b = wallPt(zRel, 0.9, 1.95);
    roundRect(g, a.x, a.y, b.x - a.x, b.y - a.y, 3, C.line2);
    const s = proj(zRel, 0).s;
    text(g, '출구 계단', (a.x + b.x) / 2, (a.y + b.y) / 2 + 7 * s, 22 * s, C.line2Light, 'center', 500);
  }

  // 난간, 공사 펜스
  function drawWall(g, w, pz) {
    const z0 = w.z0 - pz, z1 = Math.min(w.z1 - pz, 45);
    if (z1 < -2 || z0 > 45) return;
    const inner = Math.abs(w.x0) < Math.abs(w.x1) ? w.x0 : w.x1;
    if (w.kind === 'rail') {
      quad(g, [proj(Math.max(z0, -2), w.x0), proj(z1, w.x0), proj(z1, w.x1), proj(Math.max(z0, -2), w.x1)], 'rgba(135,135,135,0.25)');
      g.strokeStyle = C.metal;
      for (let z = Math.max(z0, -1.5); z <= z1; z += 1) {
        const a = wallPt(z, inner, 0), b = wallPt(z, inner, 0.75);
        g.lineWidth = Math.max(1, 4 * proj(z, 0).s);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const t0 = wallPt(Math.max(z0, -1.5), inner, 0.75), t1 = wallPt(z1, inner, 0.75);
      g.lineWidth = Math.max(1.5, 5 * proj(Math.max(z0, -1.5), 0).s);
      g.beginPath(); g.moveTo(t0.x, t0.y); g.lineTo(t1.x, t1.y); g.stroke();
    } else {
      if (z1 > -2) quad(g, [wallPt(Math.max(z0, -2), inner, 0), wallPt(z1, inner, 0), wallPt(z1, inner, 1.3), wallPt(Math.max(z0, -2), inner, 1.3)], '#EF9F27');
      if (z0 > -2) {
        quad(g, [wallPt(z0, w.x0, 0), wallPt(z0, w.x1, 0), wallPt(z0, w.x1, 1.3), wallPt(z0, w.x0, 1.3)], C.yellow);
        const s = proj(z0, 0).s;
        for (let i = 0; i < 5; i++) {
          const xa = w.x0 + (i / 5) * (w.x1 - w.x0), xb = xa + (w.x1 - w.x0) / 10;
          quad(g, [wallPt(z0, xa, 0.85), wallPt(z0, xb, 0.85), wallPt(z0, xb, 1.15), wallPt(z0, xa, 1.15)], C.text);
        }
        const m = wallPt(z0, (w.x0 + w.x1) / 2, 0.45);
        text(g, '공사 중', m.x, m.y, 20 * s, C.text, 'center', 500);
      }
    }
  }

  function bubble(g, x, y, s, str, color) {
    const r = 12 * s + 4;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = color; g.fill();
    text(g, str, x, y + r * 0.45, r * 1.25, C.white, 'center', 500);
  }

  // 사람 한 명 (opt.front면 얼굴이 보임)
  function drawPerson(g, x, yFeet, s, look, opt) {
    opt = opt || {};
    const k = s * (look.tall || 1);
    const bw = 44 * k, bh = 66 * k;
    const top = yFeet - 14 * k - bh;
    const headR = 14 * k;
    const headY = top - headR * (opt.phone ? 0.55 : 0.85);
    const alpha = Math.max(0.3, Math.min(1, 1.25 - (1 - s) * 0.9));
    g.save();
    g.globalAlpha = alpha;
    if (opt.drunk) {
      g.beginPath(); g.ellipse(x, top + bh * 0.3, bw * 1.6, bh * 0.9, 0, 0, Math.PI * 2); g.fillStyle = C.drunk; g.fill();
    }
    g.beginPath(); g.ellipse(x, yFeet, bw * 0.55, 5 * k, 0, 0, Math.PI * 2); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fill();
    if (look.hairStyle === 1 && !opt.front) roundRect(g, x - headR, headY, headR * 2, headR * 2.6, headR * 0.6, look.hair);
    roundRect(g, x - bw / 2, top, bw, bh, 12 * k, look.shirt);
    if (opt.backpack && !opt.front) {
      g.save();
      g.translate(x, top + bh * 0.45);
      if (opt.swing) g.rotate(opt.swingDir * 0.5);
      const ww = opt.swing ? 1.5 : 0.72;
      roundRect(g, -bw * ww / 2, -bh * 0.3, bw * ww, bh * 0.62, 9 * k, '#633806');
      roundRect(g, -bw * 0.22, -bh * 0.05, bw * 0.44, bh * 0.2, 5 * k, '#854F0B');
      g.restore();
    }
    g.beginPath(); g.arc(x, headY, headR, 0, Math.PI * 2);
    g.fillStyle = opt.front ? C.skin : look.hair; g.fill();
    if (opt.front) {
      g.beginPath(); g.arc(x, headY - headR * 0.3, headR * 1.02, Math.PI, 0); g.fillStyle = look.hair; g.fill();
      g.fillStyle = C.text;
      g.beginPath(); g.arc(x - headR * 0.35, headY + headR * 0.15, 1.8 * k + 0.5, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + headR * 0.35, headY + headR * 0.15, 1.8 * k + 0.5, 0, Math.PI * 2); g.fill();
    }
    if (look.hairStyle === 2 && !opt.front) { g.beginPath(); g.arc(x, headY - headR * 0.95, headR * 0.45, 0, Math.PI * 2); g.fillStyle = look.hair; g.fill(); }
    if (opt.drunk) { // 빨개진 귀
      g.fillStyle = '#E24B4A';
      g.beginPath(); g.arc(x - headR, headY, headR * 0.28, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + headR, headY, headR * 0.28, 0, Math.PI * 2); g.fill();
    }
    if (opt.tourist) { // 단체 모자
      g.beginPath(); g.arc(x, headY - headR * 0.2, headR * 1.05, Math.PI, 0); g.fillStyle = C.cap; g.fill();
      if (opt.leader) {
        g.strokeStyle = C.text; g.lineWidth = 2 * k;
        g.beginPath(); g.moveTo(x + bw * 0.55, top + bh * 0.4); g.lineTo(x + bw * 0.55, headY - headR * 3); g.stroke();
        quad(g, [{ x: x + bw * 0.55, y: headY - headR * 3 }, { x: x + bw * 0.55 + 22 * k, y: headY - headR * 2.6 }, { x: x + bw * 0.55, y: headY - headR * 2.2 }], C.cap);
      }
      if (opt.stopped) roundRect(g, x - headR * 1.4, headY - headR * 2.6, headR * 2.8, headR * 1.6, 2, '#FAEEDA');
    }
    if (opt.phone) {
      g.beginPath(); g.arc(x + headR * 0.2, headY + headR * 1.1, headR * 1.3, 0, Math.PI * 2);
      g.fillStyle = 'rgba(250,199,117,0.35)'; g.fill();
      roundRect(g, x + headR * 0.05, headY + headR * 0.9, headR * 0.5, headR * 0.7, 2, '#FAC775');
    }
    if (opt.caller) {
      roundRect(g, x - headR * 0.2, headY - headR * 0.2, headR * 0.35, headR * 0.9, 2, C.text);
      g.strokeStyle = C.danger; g.lineWidth = 1.5 * k + 0.5;
      for (let i = 1; i <= 2; i++) { g.beginPath(); g.arc(x, headY, headR * (1.3 + i * 0.5), -Math.PI * 0.35, Math.PI * 0.35); g.stroke(); }
      if (s > 0.25) {
        roundRect(g, x - 42 * k, headY - headR * 3.1, 84 * k, 22 * k, 8 * k, C.white);
        text(g, '여보세요?!!', x, headY - headR * 3.1 + 15 * k, 12 * k, C.danger, 'center', 500);
      }
    }
    if (opt.shover) {
      g.strokeStyle = C.danger; g.lineWidth = 2 * k;
      for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(x + i * 12 * k, yFeet + 6 * k); g.lineTo(x + i * 12 * k, yFeet + 26 * k); g.stroke(); }
    }
    if (opt.player) {
      g.strokeStyle = '#185FA5'; g.lineWidth = 3 * k;
      g.beginPath(); g.moveTo(x - bw * 0.25, top + 4 * k); g.lineTo(x, top + bh * 0.35); g.lineTo(x + bw * 0.25, top + 4 * k); g.stroke();
    }
    g.restore();
    return { headY, headR };
  }

  function drawCarrier(g, x, yFeet, s) {
    const w = 30 * s, h = 40 * s;
    roundRect(g, x - w / 2, yFeet - h, w, h, 5 * s, '#378ADD');
    roundRect(g, x - w / 2 + 4 * s, yFeet - h + 6 * s, w - 8 * s, 4 * s, 2, '#185FA5');
    g.strokeStyle = C.metal; g.lineWidth = 2 * s;
    g.beginPath(); g.moveTo(x, yFeet - h); g.lineTo(x, yFeet - h - 26 * s); g.stroke();
  }

  function clockText(sec) {
    sec = Math.floor(sec);
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), ss = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  function drawHud(g, st, opts) {
    roundRect(g, 10, 10, W - 20, 44, 12, C.white);
    const clock = st.ctx.clockSec + st.time * opts.timeScale + st.extraGameSec;
    text(g, clockText(clock), 22, 38, 17, clock >= 9 * 3600 ? C.danger : C.text, 'left', 500);
    text(g, '멘탈', 128, 37, 12, C.text, 'left');
    roundRect(g, 158, 27, 80, 12, 6, '#EFEFEF');
    const m = st.mental / 100;
    roundRect(g, 158, 27, Math.max(6, 80 * m), 12, 6, m > 0.5 ? '#1D9E75' : m > 0.25 ? '#EF9F27' : C.danger);
    let right = '';
    if (st.phase === 'alight') right = '하차 중';
    else if (st.phase === 'run') right = `계단 ${Math.max(0, Math.ceil(st.meters - st.player.z))}m`;
    else if (st.phase === 'esc') right = `출구까지 ${Math.max(0, Math.ceil(26 - st.esc.step))}칸`;
    else right = `계단 ${Math.min(st.stair.step, opts.stairSteps)}/${opts.stairSteps}`;
    text(g, right, W - 22, 38, 13, C.text, 'right', 500);
  }

  function drawFlash(g, st) {
    const f = st.flash;
    if (!f || st.time > f.until) return;
    g.font = '500 14px sans-serif';
    const w = Math.min(W - 30, g.measureText(f.text).width + 28);
    const color = f.kind === 'hit' ? C.danger : f.kind === 'aura' ? '#3B6D11' : f.kind === 'stuck' ? '#854F0B' : f.kind === 'push' ? '#993556' : '#185FA5';
    roundRect(g, (W - w) / 2, 64, w, 32, 10, color);
    text(g, f.text, W / 2, 85, 14, C.white, 'center', 500);
  }

  // ───── 하차 장면: 문 앞에 타려는 사람들 ─────
  function drawAlight(g, st) {
    const a = st.alight;
    g.fillStyle = '#444444'; g.fillRect(0, 0, W, H);
    // 문 밖 승강장
    const dx0 = 70, dx1 = 290, dy0 = 110;
    g.fillStyle = C.ceiling; g.fillRect(dx0, dy0, dx1 - dx0, H - dy0);
    g.fillStyle = C.floor; g.fillRect(dx0, 330, dx1 - dx0, H - 330);
    g.fillStyle = C.yellow; g.fillRect(dx0, 520, dx1 - dx0, 10);
    // 열린 문짝
    roundRect(g, dx0 - 46, dy0, 46, H - dy0, 4, '#B3B3B3');
    roundRect(g, dx1, dy0, 46, H - dy0, 4, '#B3B3B3');
    roundRect(g, dx0 - 38, dy0 + 30, 30, 160, 4, C.glass);
    roundRect(g, dx1 + 8, dy0 + 30, 30, 160, 4, C.glass);
    // 타려는 사람들: 게이지가 차면 양옆으로 갈라짐, 밀고 탈 때는 앞으로 다가옴
    const push = a.surging > 0 ? 1 : 0;
    const part = Math.min(1, a.gauge / 100);
    const rows = [
      { y: 470, s: 0.95 + push * 0.12, xs: [-62, 0, 62] },
      { y: 400, s: 0.75, xs: [-80, -27, 27, 80] },
      { y: 350, s: 0.6, xs: [-95, -48, 0, 48, 95] },
    ];
    let i = 0;
    for (let r = rows.length - 1; r >= 0; r--) {
      const row = rows[r];
      for (const ox of row.xs) {
        const spread = r === 0 ? Math.sign(ox || (i % 2 ? 1 : -1)) * part * 70 : 0;
        const look = { hair: ['#2C2C2C', '#412402', '#444444', '#633806'][i % 4], shirt: ['#185FA5', '#0F6E56', '#3C3489', '#993556', '#5E5E5E', '#2C2C2C'][i % 6], hairStyle: 0, tall: 1 };
        const head = drawPerson(g, CX + ox + spread, row.y + push * (r === 0 ? 30 : 0), row.s, look, { front: true });
        if (a.surgeWarn > 0 && r === 0) bubble(g, CX + ox + spread, head.headY - head.headR * 2.2, row.s, '!', C.danger);
        i++;
      }
    }
    if (push) text(g, '밀고 들어오는 중', CX, 300, 18, C.danger, 'center', 500);
    // 문 닫힘 타이머
    roundRect(g, 30, 64, W - 60, 30, 10, C.white);
    text(g, '문 닫힘까지', 42, 84, 12, C.text, 'left');
    roundRect(g, 118, 74, W - 160, 10, 5, '#EFEFEF');
    const tr = Math.max(0, a.timer / 7);
    roundRect(g, 118, 74, Math.max(5, (W - 160) * tr), 10, 5, tr > 0.35 ? '#EF9F27' : C.danger);
    // 내리기 게이지
    roundRect(g, 30, 560, W - 60, 60, 14, C.white);
    text(g, '연타해서 내리기', CX, 582, 14, C.text, 'center', 500);
    roundRect(g, 46, 594, W - 92, 14, 7, '#EFEFEF');
    roundRect(g, 46, 594, Math.max(7, (W - 92) * part), 14, 7, C.player);
  }

  // ───── 승강장 달리기 ─────
  function drawRun(g, st) {
    const p = st.player;
    drawStation(g, p.z);
    const stairsRel = st.meters - p.z + 1.2;
    const items = [];
    for (const n of st.npcs) {
      const zRel = n.z - p.z;
      if (zRel < -2.6 || zRel > 45 || zRel > stairsRel) continue;
      items.push({ kind: 'npc', n, zRel });
      if (n.type === 'carrier') items.push({ kind: 'carrier', n, zRel: zRel - 0.55 });
    }
    for (const w of st.walls) items.push({ kind: 'wall', w, zRel: w.z0 - p.z });
    items.push({ kind: 'stairs', zRel: stairsRel });
    items.sort((a, b) => b.zRel - a.zRel);

    for (const o of items) {
      if (o.kind === 'stairs') { drawStairsGate(g, o.zRel); continue; }
      if (o.kind === 'wall') { drawWall(g, o.w, p.z); continue; }
      const n = o.n;
      const pr = proj(o.zRel, n.x);
      if (o.kind === 'carrier') { drawCarrier(g, pr.x + 10 * pr.s, pr.y, pr.s); continue; }
      const stopped = n.type === 'tourist' && n.group.stopPhase === 'stop';
      const head = drawPerson(g, pr.x, pr.y, pr.s, n.look, {
        front: n.type === 'oncoming', phone: n.type === 'phone', drunk: n.type === 'drunk', caller: n.type === 'caller',
        tourist: n.type === 'tourist', leader: n.leader, stopped, shover: n.type === 'shover',
        backpack: n.type === 'backpack', swing: n.swingPhase === 'swing', swingDir: n.id % 2 ? 1 : -1,
      });
      if (n.type === 'stopper' && n.stopPhase === 'warn') bubble(g, pr.x, head.headY - head.headR * 2.2, pr.s, '!', C.danger);
      if (n.type === 'backpack' && n.swingPhase === 'warn') bubble(g, pr.x, head.headY - head.headR * 2.2, pr.s, '↻', '#BA7517');
    }

    // 플레이어(뒤에서 본 모습)
    const shake = st.time < st.refuseUntil ? Math.sin(st.time * 80) * 5 : 0;
    const pp = proj(0, p.x);
    const ph = drawPerson(g, pp.x + shake, pp.y, pp.s, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });
    if (st.stun > 0) {
      g.fillStyle = '#EF9F27';
      for (let i = 0; i < 3; i++) {
        const a = st.time * 6 + (i * Math.PI * 2) / 3;
        g.beginPath(); g.arc(pp.x + Math.cos(a) * 24, ph.headY - 22 + Math.sin(a) * 6, 5, 0, Math.PI * 2); g.fill();
      }
    } else if (p.stuck) {
      g.fillStyle = '#378ADD';
      g.beginPath(); g.ellipse(pp.x + 20, ph.headY - 8, 4, 7, 0, 0, Math.PI * 2); g.fill();
    }
    // 뒤에서 밀려오는 경고
    if (st.time < st.warnBehind) {
      g.fillStyle = 'rgba(226,75,74,0.85)';
      g.fillRect(0, H - 14, W, 14);
      roundRect(g, CX - 80, H - 62, 160, 34, 10, C.danger);
      text(g, '뒤에서 밀려옴!', CX, H - 39, 15, C.white, 'center', 500);
    }
  }

  // ───── 계단: 오른쪽은 오르는 줄, 왼쪽은 내려오는 쪽 ─────
  function drawClimb(g, st, total) {
    const t = st.stair;
    g.fillStyle = C.wall; g.fillRect(0, 0, W, H);
    const rows = 16;
    const yOf = (rel) => 600 - rel * 34 * (1 - rel * 0.025); // 상대 칸 → 화면 y
    const halfW = (rel) => 170 * (1 - rel * 0.03);
    for (let k = rows; k >= 0; k--) {
      const y0 = yOf(k + 1), y1 = yOf(k), hw = halfW(k);
      g.fillStyle = (k + t.step) % 2 ? '#D1D1D1' : '#B3B3B3';
      g.fillRect(CX - hw, y0, hw * 2, y1 - y0 + 1);
      g.fillStyle = C.yellow; g.fillRect(CX - hw, y1 - 3, hw * 2, 3);
    }
    // 가운데 난간
    g.strokeStyle = C.metal; g.lineWidth = 6;
    g.beginPath(); g.moveTo(CX, H); g.lineTo(CX, yOf(rows)); g.stroke();
    text(g, '내려오는 쪽', CX - 85, 150, 13, C.text, 'center', 500);
    text(g, '올라가는 쪽', CX + 85, 150, 13, C.text, 'center', 500);
    const colX = (col, rel) => CX + (col === 'down' ? -1 : 1) * 85 * (1 - rel * 0.03);
    const items = [];
    // 오르는 줄: 앞사람들
    for (let q = 0; q < 8; q++) {
      const rel = t.queue + q * 1.4 - t.step;
      if (rel > 0.3 && rel < rows) items.push({ rel, col: 'up', front: false, look: { hair: ['#412402', '#444444', '#2C2C2C', '#633806'][(q + Math.floor(t.queue)) % 4], shirt: ['#0F6E56', '#3C3489', '#5E5E5E', '#185FA5', '#993556'][(q + Math.floor(t.queue / 1.4)) % 5], hairStyle: q % 3, tall: 1 } });
    }
    for (const d of t.downers) {
      const rel = d.step - t.step;
      if (rel > -1 && rel < rows) items.push({ rel, col: 'down', front: true, look: d.look });
    }
    items.sort((a, b) => b.rel - a.rel);
    for (const it of items) {
      const sc = Math.max(0.35, 1 - it.rel * 0.05) * 0.9;
      drawPerson(g, colX(it.col, it.rel), yOf(it.rel), sc, it.look, { front: it.front });
    }
    drawPerson(g, colX(t.col, 0), 640, 1.05, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });
    if (st.stun > 0) text(g, '쿵', colX(t.col, 0), 470, 26, C.danger, 'center', 500);
  }

  // 출구 에스컬레이터: 왼쪽 걷는 줄, 오른쪽 서 있는 줄
  function drawEsc(g, st) {
    const e = st.esc;
    g.fillStyle = '#B5D4F4'; g.fillRect(0, 0, W, H);
    g.fillStyle = C.wall; g.fillRect(0, 150, W, H - 150);
    const rows = 16;
    const yOf = (rel) => 600 - rel * 30 * (1 - rel * 0.025);
    const halfW = (rel) => 150 * (1 - rel * 0.03);
    const frac = e.step % 1;
    for (let k = rows; k >= 0; k--) {
      const r0 = k - frac;
      const y0 = yOf(r0 + 1), y1 = yOf(r0), hw = halfW(Math.max(0, r0));
      g.fillStyle = '#5E5E5E'; g.fillRect(CX - hw, y0, hw * 2, y1 - y0 + 1);
      g.fillStyle = C.yellow; g.fillRect(CX - hw, y1 - 2, hw * 2, 2);
    }
    // 양쪽 손잡이 벨트
    g.strokeStyle = '#2C2C2C'; g.lineWidth = 10;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(CX + sd * 160, H); g.lineTo(CX + sd * halfW(rows) * 1.05, yOf(rows)); g.stroke(); }
    text(g, '걸어 올라가는 줄', CX - 75, 140, 13, C.text, 'center', 500);
    text(g, '서서 가는 줄', CX + 75, 140, 13, C.text, 'center', 500);
    const colX = (col, rel) => CX + (col === 'walk' ? -1 : 1) * 75 * (1 - rel * 0.03);
    const items = [];
    // 오른쪽은 한 칸씩 빽빽하게 서 있음
    for (let q = 1; q < rows; q += 1.3) {
      if (e.col === 'stand' || q > 0) items.push({ rel: q, col: 'stand', look: { hair: ['#412402', '#444444', '#2C2C2C'][Math.floor(q) % 3], shirt: ['#0F6E56', '#3C3489', '#5E5E5E', '#185FA5'][Math.floor(q) % 4], hairStyle: Math.floor(q) % 3, tall: 1 }, phone: Math.floor(q) % 2 === 0 });
    }
    for (const b of e.blockers) {
      const rel = b.step - e.step;
      if (rel > -1 && rel < rows) items.push({ rel, col: b.gone ? 'stand' : 'walk', look: { hair: '#633806', shirt: '#993556', hairStyle: 1, tall: 1 }, phone: true, blocker: !b.gone });
    }
    items.sort((a, b) => b.rel - a.rel);
    for (const it of items) {
      const sc = Math.max(0.35, 1 - it.rel * 0.05) * 0.9;
      const h = drawPerson(g, colX(it.col, it.rel), yOf(it.rel), sc, it.look, { phone: it.phone });
      if (it.blocker && it.rel < 6) bubble(g, colX(it.col, it.rel) + 20 * sc, h.headY - 10, sc, '!', C.danger);
    }
    drawPerson(g, colX(e.col, 0), 640, 1.05, { hair: '#2C2C2C', shirt: C.player, hairStyle: 0, tall: 1 }, { player: true });
  }

  // 손가락 아이콘 (누르는 위치 안내)
  function finger(g, x, y, s, pulse) {
    g.save();
    g.globalAlpha = 0.95;
    g.beginPath(); g.arc(x, y, 22 * s + pulse * 10, 0, Math.PI * 2); g.fillStyle = 'rgba(216,90,48,0.22)'; g.fill();
    roundRect(g, x - 7 * s, y - 4 * s, 14 * s, 34 * s, 7 * s, C.skin);
    roundRect(g, x - 15 * s, y + 18 * s, 30 * s, 26 * s, 9 * s, C.skin);
    g.restore();
  }

  // 화면 위 조작 버튼 표시 (실제 누르는 영역은 화면 왼쪽 절반 / 오른쪽 절반)
  function drawControls(g, st, now) {
    const pulse = (Math.sin(now / 120) + 1) / 2;
    if (st.phase === 'alight') {
      g.beginPath(); g.arc(CX, 505, 44 + pulse * 6, 0, Math.PI * 2); g.fillStyle = 'rgba(216,90,48,0.85)'; g.fill();
      text(g, '연타!', CX, 513, 22, C.white, 'center', 500);
      return;
    }
    if (st.phase === 'run') {
      for (const side of [-1, 1]) {
        const x = side < 0 ? 44 : W - 44;
        g.beginPath(); g.arc(x, H - 110, 30, 0, Math.PI * 2); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
        text(g, side < 0 ? '◀' : '▶', x, H - 102, 24, C.text, 'center', 500);
      }
      g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; g.setLineDash([6, 6]);
      for (const x of [W / 3, W * 2 / 3]) { g.beginPath(); g.moveTo(x, 70); g.lineTo(x, H - 150); g.stroke(); }
      g.setLineDash([]);
      // 가운데: 앞사람 밀기. 막혔을 때만 진하게
      const stuck = st.player.stuck;
      g.beginPath(); g.arc(CX, H - 110, 34 + (stuck ? pulse * 5 : 0), 0, Math.PI * 2);
      g.fillStyle = stuck ? 'rgba(216,90,48,0.9)' : 'rgba(255,255,255,0.45)'; g.fill();
      if (st.pushGauge > 0) {
        g.beginPath(); g.arc(CX, H - 110, 38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, st.pushGauge / 100));
        g.strokeStyle = '#FAC775'; g.lineWidth = 5; g.stroke();
      }
      text(g, '밀기', CX, H - 104, 17, stuck ? C.white : C.text, 'center', 500);
      if (st.pushCount) text(g, `밀친 사람 ${st.pushCount}명`, CX, H - 58, 12, C.white, 'center', 500);
      return;
    }
    if (st.phase === 'esc') {
      const walk = st.esc.col === 'walk';
      roundRect(g, 14, H - 70, 150, 52, 14, walk ? 'rgba(216,90,48,0.9)' : 'rgba(255,255,255,0.85)');
      text(g, walk ? '연타!' : '◀ 걷는 줄로', 89, H - 37, walk ? 22 : 15, walk ? C.white : C.text, 'center', 500);
      roundRect(g, W - 164, H - 70, 150, 52, 14, 'rgba(255,255,255,0.85)');
      text(g, walk ? '서는 줄로 ▶' : '서서 가는 중', W - 89, H - 37, 15, C.text, 'center', 500);
      return;
    }
    if (st.phase === 'stairs') {
      const up = st.stair.col === 'up';
      roundRect(g, 14, H - 70, 150, 52, 14, up ? 'rgba(255,255,255,0.85)' : 'rgba(216,90,48,0.9)');
      text(g, up ? '◀ 내려오는 쪽으로' : '연타!', 89, H - 37, up ? 15 : 22, up ? C.text : C.white, 'center', 500);
      roundRect(g, W - 164, H - 70, 150, 52, 14, up ? 'rgba(216,90,48,0.9)' : 'rgba(255,255,255,0.85)');
      text(g, up ? '연타!' : '올라가는 줄로 ▶', W - 89, H - 37, up ? 22 : 15, up ? C.white : C.text, 'center', 500);
    }
  }

  const INTRO = {
    alight: {
      title: '3. 삼성역 하차', tap: true,
      lines: ['문 앞에 타려는 사람들이 막고 있어요', '화면 아무 데나 빠르게 연타해서 내리세요', '7초 안에 못 내리면 다음 역까지 끌려감'],
    },
    run: {
      title: '4. 계단까지 뚫고 가기', left: '◀ 이동', mid: '밀기', right: '이동 ▶',
      lines: ['양옆을 누르면 한 칸 이동, 틈 없으면 3번 빠르게', '막히면 가운데 연타로 앞사람 밀고 지나가기', '술 취한 사람은 밀면 시비, 밀친 수는 기록됨'],
    },
    stairs: {
      title: '5. 계단 오르기', left: '◀ 끼어들기', right: '연타',
      lines: ['에스컬레이터 없는 계단, 오른쪽은 꽉 찬 줄', '왼쪽은 덜 붐비지만 내려오는 사람이 있음', '부딪히면 두 칸 밀려남'],
    },
    esc: {
      title: '6. 출구 에스컬레이터', left: '◀ 걷는 줄 연타', right: '서는 줄 ▶',
      lines: ['오른쪽은 서서 가고 왼쪽은 걸어 올라가는 줄', '왼쪽에 가만히 선 사람이 막으면 연타로 죄송합니다', '네 번이면 마지못해 비켜줌, 아니면 오른쪽에 서기'],
    },
  };

  // 구간 안내 카드 (다른 구간 그리기에서도 같이 씀)
  function drawIntroCard(g, info, now) {
    if (!info) return;
    g.fillStyle = 'rgba(44,44,44,0.55)'; g.fillRect(0, 0, W, H);
    roundRect(g, 24, 150, W - 48, 300, 18, C.white);
    text(g, info.title, CX, 196, 22, C.text, 'center', 500);
    info.lines.forEach((l, i) => text(g, l, CX, 240 + i * 30, 14, i === 2 ? '#993C1D' : C.text));
    const pulse = (Math.sin(now / 150) + 1) / 2;
    if (info.tap) finger(g, CX, 350, 1, pulse);
    else if (info.mid) {
      [[info.left, 70], [info.mid, CX], [info.right, W - 70]].forEach(([t, x], i) => {
        roundRect(g, x - 48, 336, 96, 44, 10, i === 1 ? '#FAECE7' : '#E6F1FB');
        text(g, t, x, 364, 14, i === 1 ? '#993C1D' : '#0C447C', 'center', 500);
      });
    } else {
      roundRect(g, 60, 336, 110, 44, 10, '#E6F1FB');
      roundRect(g, 190, 336, 110, 44, 10, '#E6F1FB');
      text(g, info.left, 115, 364, 14, '#0C447C', 'center', 500);
      text(g, info.right, 245, 364, 14, '#0C447C', 'center', 500);
    }
    roundRect(g, 80, 398, W - 160, 38, 12, C.player);
    text(g, '눌러서 시작', CX, 423, 16, C.white, 'center', 500);
  }

  // 공통 상단 표시: 시각, 멘탈, 오른쪽 글자
  function hud(g, clock, mental, right) {
    roundRect(g, 10, 10, W - 20, 44, 12, C.white);
    text(g, clockText(clock), 22, 38, 17, clock >= 9 * 3600 ? C.danger : C.text, 'left', 500);
    text(g, '멘탈', 128, 37, 12, C.text, 'left');
    roundRect(g, 158, 27, 80, 12, 6, '#EFEFEF');
    const m = mental / 100;
    roundRect(g, 158, 27, Math.max(6, 80 * m), 12, 6, m > 0.5 ? '#1D9E75' : m > 0.25 ? '#EF9F27' : C.danger);
    text(g, right, W - 22, 38, 13, C.text, 'right', 500);
  }

  function draw(g, st, opts) {
    const now = opts.now || 0;
    if (st.phase === 'alight') drawAlight(g, st);
    else if (st.phase === 'run') drawRun(g, st);
    else if (st.phase === 'esc') drawEsc(g, st);
    else drawClimb(g, st, opts.stairSteps);
    drawHud(g, st, opts);
    drawFlash(g, st);
    if (opts.intro) drawIntroCard(g, INTRO[opts.intro], now);
    else drawControls(g, st, now);
  }

  root.Stage3Render = {
    draw, W, H, clockText, INTRO,
    helpers: { C, roundRect, text, quad, drawPerson, bubble, finger, drawIntroCard, drawFlash, hud, clockText },
  };
})(typeof self !== 'undefined' ? self : this);
