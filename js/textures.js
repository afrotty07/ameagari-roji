// textures.js — 雨上がりの路地: canvas手続き生成テクスチャ群
// 外部画像は使わず、すべてcanvas 2Dで描画する。

// ---- 決定的乱数（mulberry32）----
function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- canvas生成ヘルパー ----
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

// 粒状ノイズを敷く
function speckle(ctx, w, h, rng, count, colors, minR, maxR, alpha) {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = colors[(rng() * colors.length) | 0];
    const r = minR + rng() * (maxR - minR);
    ctx.beginPath();
    ctx.arc(rng() * w, rng() * h, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// 大きなムラ（低周波の汚れ）
function blotches(ctx, w, h, rng, count, color, alpha, minR, maxR) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w, y = rng() * h, r = minR + rng() * (maxR - minR);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * (0.5 + rng() * 0.5);
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
}

// ひび割れ（ランダムウォークの細線）
function cracks(ctx, w, h, rng, count, color, alpha, maxLen) {
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    let x = rng() * w, y = rng() * h;
    let ang = rng() * Math.PI * 2;
    const steps = 8 + (rng() * 20) | 0;
    ctx.globalAlpha = alpha * (0.5 + rng() * 0.5);
    ctx.lineWidth = 0.6 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < steps; s++) {
      ang += (rng() - 0.5) * 1.1;
      const len = (maxLen / steps) * (0.5 + rng());
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
      // 枝分かれ
      if (rng() < 0.18) {
        const bx = x + Math.cos(ang + (rng() - 0.5) * 2) * len * 2.5;
        const by = y + Math.sin(ang + (rng() - 0.5) * 2) * len * 2.5;
        ctx.moveTo(x, y); ctx.lineTo(bx, by); ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// 雨だれ（縦筋）
function rainStreaks(ctx, w, h, rng, count, color, alpha) {
  for (let i = 0; i < count; i++) {
    const x = rng() * w;
    const y0 = rng() * h * 0.5;
    const len = h * (0.25 + rng() * 0.75);
    const wid = 2 + rng() * 14;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = g;
    ctx.fillRect(x - wid / 2, y0, wid, len);
  }
  ctx.globalAlpha = 1;
}

// 水たまり形状（アスファルト3マップで共有）
function makePuddles(rng, w, h, count) {
  const puddles = [];
  for (let i = 0; i < count; i++) {
    const cx = rng() * w, cy = rng() * h;
    const rx = 60 + rng() * 170, ry = rx * (0.35 + rng() * 0.4);
    const rot = (rng() - 0.5) * 0.9;
    // 輪郭の揺らぎ
    const pts = [];
    const n = 14;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const m = 0.72 + rng() * 0.5;
      pts.push([Math.cos(a) * rx * m, Math.sin(a) * ry * m]);
    }
    puddles.push({ cx, cy, rx, ry, rot, pts });
  }
  return puddles;
}

function puddlePath(ctx, p, scale) {
  ctx.save();
  ctx.translate(p.cx, p.cy);
  ctx.rotate(p.rot);
  ctx.beginPath();
  const pts = p.pts;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [nx, ny] = pts[(i + 1) % pts.length];
    const mx = ((x + nx) / 2) * scale, my = ((y + ny) / 2) * scale;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.quadraticCurveTo(x * scale, y * scale, mx, my);
  }
  ctx.closePath();
  ctx.restore();
}

export function makeTextures(THREE) {
  const out = {};

  function tex(canvas, srgb) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  // ============================================================
  // アスファルト（色 / ラフネス / 水たまりアルファ）
  // ============================================================
  {
    const S = 1024;
    const rng = makeRng(1013);
    const puddles = makePuddles(rng, S, S, 9);

    // --- 色マップ ---
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#33353a';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, rng, 40, '#23252a', 0.55, 80, 320);   // 濡れた暗部
    blotches(ctx, S, S, rng, 26, '#4a4d52', 0.4, 60, 240);    // 乾きかけ
    blotches(ctx, S, S, rng, 14, '#1c1e22', 0.5, 50, 180);
    // 骨材の粒
    speckle(ctx, S, S, rng, 26000, ['#55585e', '#6a6d72', '#2a2c30', '#7d7f7a', '#45484d'], 0.5, 1.9, 0.85);
    speckle(ctx, S, S, rng, 2600, ['#8a8c86', '#5c5e58'], 1.2, 2.8, 0.5);
    // 補修パッチ（矩形の色違い＋継ぎ目のタール線）
    for (let i = 0; i < 4; i++) {
      const x = rng() * S * 0.8, y = rng() * S * 0.8;
      const pw = 140 + rng() * 260, ph = 100 + rng() * 200;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = rng() < 0.5 ? '#26282d' : '#3e4046';
      ctx.fillRect(x, y, pw, ph);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#141518';
      ctx.lineWidth = 5;
      ctx.strokeRect(x, y, pw, ph);
      ctx.globalAlpha = 1;
      speckle(ctx, pw, ph, rng, 0, [], 0, 0, 0); // noop（粒は全体で足す）
    }
    speckle(ctx, S, S, rng, 9000, ['#4c4f55', '#2e3036'], 0.5, 1.6, 0.6);
    // ひび割れ
    cracks(ctx, S, S, rng, 26, '#17181c', 0.8, 340);
    cracks(ctx, S, S, rng, 14, '#101114', 0.9, 200);
    // 摩耗した白線（路側帯風、縦方向）
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = '#cfd0c8';
    ctx.fillRect(S * 0.06, 0, 14, S);
    ctx.restore();
    // 白線の摩耗（アスファルト色で削る）
    for (let i = 0; i < 2600; i++) {
      ctx.globalAlpha = 0.25 + rng() * 0.6;
      ctx.fillStyle = ['#33353a', '#2a2c30', '#41434a'][(rng() * 3) | 0];
      ctx.fillRect(S * 0.06 + rng() * 14, rng() * S, 1 + rng() * 3, 1 + rng() * 5);
    }
    ctx.globalAlpha = 1;
    // 水たまり部を暗く沈める
    for (const p of puddles) {
      puddlePath(ctx, p, 1.06);
      ctx.fillStyle = 'rgba(16,18,22,0.55)';
      ctx.fill();
      puddlePath(ctx, p, 1.0);
      const g = ctx.createRadialGradient(p.cx, p.cy, 0, p.cx, p.cy, p.rx);
      g.addColorStop(0, 'rgba(24,28,36,0.92)');
      g.addColorStop(0.8, 'rgba(20,23,30,0.88)');
      g.addColorStop(1, 'rgba(18,20,26,0.55)');
      ctx.fillStyle = g;
      ctx.fill();
    }
    // 泥・落ち葉の汚れ
    speckle(ctx, S, S, rng, 700, ['#4a4034', '#5a4c38', '#3a3428'], 1, 4, 0.35);
    out.asphalt = tex(c, true);

    // --- ラフネスマップ（黒=つるつる / 白=ざらざら）---
    const [rc, rctx] = makeCanvas(S, S);
    rctx.fillStyle = '#8c8c8c'; // 中程度（濡れた舗装）
    rctx.fillRect(0, 0, S, S);
    blotches(rctx, S, S, rng, 30, '#c8c8c8', 0.55, 70, 300); // 乾きかけ=粗い
    blotches(rctx, S, S, rng, 24, '#565656', 0.5, 60, 260);  // しっかり濡れた=滑らか
    speckle(rctx, S, S, rng, 16000, ['#a8a8a8', '#6e6e6e', '#bcbcbc'], 0.5, 2, 0.5);
    cracks(rctx, S, S, rng, 18, '#d8d8d8', 0.5, 300);
    // 水たまり = ほぼ黒（鏡面）
    for (const p of puddles) {
      puddlePath(rctx, p, 1.05);
      rctx.fillStyle = 'rgba(40,40,40,0.85)';
      rctx.fill();
      puddlePath(rctx, p, 1.0);
      rctx.fillStyle = '#0a0a0a';
      rctx.fill();
    }
    out.asphaltRough = tex(rc, false);

    // --- 水たまりアルファ（水たまり=黒=透明、それ以外=白）---
    const [ac, actx] = makeCanvas(S, S);
    actx.fillStyle = '#ffffff';
    actx.fillRect(0, 0, S, S);
    for (const p of puddles) {
      // 縁をぼかすため多段描画
      for (let s = 1.08; s >= 0.96; s -= 0.03) {
        puddlePath(actx, p, s);
        actx.fillStyle = 'rgba(0,0,0,0.45)';
        actx.fill();
      }
      puddlePath(actx, p, 0.97);
      actx.fillStyle = '#000000';
      actx.fill();
    }
    out.puddleAlpha = tex(ac, false);
  }

  // ============================================================
  // モルタル壁（2色）
  // ============================================================
  function mortarTex(seed, base, dark, light) {
    const S = 512;
    const rng = makeRng(seed);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, rng, 34, dark, 0.35, 40, 190);
    blotches(ctx, S, S, rng, 22, light, 0.3, 40, 160);
    // 左官のコテ跡（横方向のうねり）
    for (let i = 0; i < 46; i++) {
      const y = rng() * S;
      ctx.globalAlpha = 0.05 + rng() * 0.08;
      ctx.strokeStyle = rng() < 0.5 ? dark : light;
      ctx.lineWidth = 6 + rng() * 22;
      ctx.beginPath();
      ctx.moveTo(-20, y);
      for (let x = 0; x <= S + 20; x += 64) {
        ctx.lineTo(x, y + Math.sin(x * 0.02 + i) * 7 + (rng() - 0.5) * 6);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    speckle(ctx, S, S, rng, 15000, [dark, light, '#00000022'], 0.4, 1.4, 0.35);
    rainStreaks(ctx, S, S, rng, 34, 'rgba(52,48,40,1)', 0.32); // 雨だれ
    rainStreaks(ctx, S, S, rng, 12, 'rgba(38,44,34,1)', 0.22); // 苔っぽい筋
    cracks(ctx, S, S, rng, 9, 'rgba(40,36,30,1)', 0.55, 220);
    // 下部の跳ね返り汚れ
    const g = ctx.createLinearGradient(0, S * 0.72, 0, S);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(46,42,34,0.5)');
    ctx.fillStyle = g;
    ctx.fillRect(0, S * 0.72, S, S * 0.28);
    speckle(ctx, S, S, rng, 900, ['#4c4638', '#5c5644'], 0.6, 2.4, 0.3);
    return tex(c, true);
  }
  out.mortar = mortarTex(2201, '#b3a892', '#8d8271', '#c9bfa9');
  out.mortar2 = mortarTex(2202, '#d8cbb2', '#b3a487', '#ece0c8');

  // ============================================================
  // 板張り外壁（縦板）
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(3307);
    const [c, ctx] = makeCanvas(S, S);
    const boards = 6;
    const bw = S / boards;
    for (let b = 0; b < boards; b++) {
      const tone = 0.82 + rng() * 0.36;
      const base = [Math.round(122 * tone), Math.round(98 * tone), Math.round(74 * tone)];
      ctx.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      ctx.fillRect(b * bw, 0, bw, S);
      // 木目（縦のうねる線）
      for (let i = 0; i < 26; i++) {
        const gx = b * bw + rng() * bw;
        ctx.globalAlpha = 0.1 + rng() * 0.22;
        ctx.strokeStyle = rng() < 0.6 ? '#4e3a28' : '#9a7c5c';
        ctx.lineWidth = 0.7 + rng() * 2;
        ctx.beginPath();
        ctx.moveTo(gx, -10);
        for (let y = 0; y <= S + 10; y += 42) {
          ctx.lineTo(gx + Math.sin(y * 0.02 + i * 1.7) * 3.5, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // 節
      if (rng() < 0.8) {
        const kx = b * bw + bw * (0.25 + rng() * 0.5), ky = rng() * S;
        for (let r = 9; r > 1; r -= 2) {
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = '#453222';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(kx, ky, r * 0.75, r * 1.25, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      // 板の継ぎ目と影
      const grad = ctx.createLinearGradient(b * bw, 0, b * bw + bw, 0);
      grad.addColorStop(0, 'rgba(20,14,8,0.55)');
      grad.addColorStop(0.12, 'rgba(20,14,8,0)');
      grad.addColorStop(0.88, 'rgba(255,240,220,0.06)');
      grad.addColorStop(1, 'rgba(20,14,8,0.5)');
      ctx.fillStyle = grad;
      ctx.fillRect(b * bw, 0, bw, S);
      // 釘
      for (const ny of [40, S - 40]) {
        ctx.fillStyle = '#2c2622';
        ctx.beginPath();
        ctx.arc(b * bw + bw / 2, ny, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(120,70,40,0.5)'; // 錆だれ
        ctx.fillRect(b * bw + bw / 2 - 1.5, ny, 3, 16 + rng() * 22);
      }
    }
    // 風化（灰色がかり）と汚れ
    blotches(ctx, S, S, rng, 26, '#8a8d88', 0.28, 50, 200);
    blotches(ctx, S, S, rng, 18, '#3c2f22', 0.3, 40, 170);
    rainStreaks(ctx, S, S, rng, 20, 'rgba(40,34,26,1)', 0.3);
    const g = ctx.createLinearGradient(0, S * 0.7, 0, S);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(38,36,28,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(0, S * 0.7, S, S * 0.3);
    out.woodPlank = tex(c, true);
  }

  // ============================================================
  // 瓦屋根（和瓦 / 黒瓦）
  // ============================================================
  function roofTex(seed, palette, mossy) {
    const S = 512;
    const rng = makeRng(seed);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = palette.shadow;
    ctx.fillRect(0, 0, S, S);
    const cols = 8, rows = 6;
    const tw = S / cols, th = S / rows;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = col * tw, y = r * th;
        // 桟瓦のうねり（横方向グラデーション）
        const g = ctx.createLinearGradient(x, 0, x + tw, 0);
        g.addColorStop(0, palette.dark);
        g.addColorStop(0.28, palette.mid);
        g.addColorStop(0.5, palette.light);
        g.addColorStop(0.72, palette.mid);
        g.addColorStop(1, palette.dark);
        ctx.fillStyle = g;
        ctx.fillRect(x, y, tw, th);
        // 瓦の重なり影（下端）
        const sg = ctx.createLinearGradient(0, y + th * 0.55, 0, y + th);
        sg.addColorStop(0, 'rgba(0,0,0,0)');
        sg.addColorStop(0.82, 'rgba(0,0,0,0.18)');
        sg.addColorStop(0.94, 'rgba(0,0,0,0.62)');
        sg.addColorStop(1, 'rgba(255,255,255,0.10)');
        ctx.fillStyle = sg;
        ctx.fillRect(x, y, tw, th);
        // 個体差
        ctx.globalAlpha = rng() * 0.16;
        ctx.fillStyle = rng() < 0.5 ? '#000' : '#fff';
        ctx.fillRect(x, y, tw, th);
        ctx.globalAlpha = 1;
      }
    }
    speckle(ctx, S, S, rng, 9000, [palette.dark, palette.light], 0.4, 1.4, 0.3);
    if (mossy) {
      blotches(ctx, S, S, rng, 30, '#4d6038', 0.4, 24, 110);
      blotches(ctx, S, S, rng, 16, '#67784a', 0.3, 16, 70);
      speckle(ctx, S, S, rng, 1600, ['#55663e', '#71824f', '#43522f'], 0.6, 2.6, 0.45);
    }
    rainStreaks(ctx, S, S, rng, 14, 'rgba(20,22,20,1)', 0.25);
    return tex(c, true);
  }
  out.roofTile = roofTex(4409,
    { shadow: '#3c4148', dark: '#565d66', mid: '#7c848e', light: '#a7aeb6' }, true);
  out.roofTileDark = roofTex(4410,
    { shadow: '#1d1f24', dark: '#2b2e35', mid: '#3d4149', light: '#5a606b' }, false);

  // ============================================================
  // ブロック塀
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(5511);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#7e7c76'; // 目地
    ctx.fillRect(0, 0, S, S);
    const cols = 3, rows = 5;
    const bw = S / cols, bh = S / rows, joint = 7;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * bw * 0.5;
      for (let col = -1; col < cols + 1; col++) {
        const x = col * bw + offset, y = r * bh;
        const tone = 0.88 + rng() * 0.24;
        ctx.fillStyle = `rgb(${Math.round(168 * tone)},${Math.round(164 * tone)},${Math.round(154 * tone)})`;
        ctx.fillRect(x + joint / 2, y + joint / 2, bw - joint, bh - joint);
        // ブロック表面の凹凸
        speckle(ctx, bw, bh, rng, 0, [], 0, 0, 0);
        for (let i = 0; i < 420; i++) {
          ctx.globalAlpha = 0.16 + rng() * 0.3;
          ctx.fillStyle = rng() < 0.5 ? '#8f8c82' : '#c4c0b4';
          ctx.fillRect(x + joint / 2 + rng() * (bw - joint),
                       y + joint / 2 + rng() * (bh - joint),
                       1 + rng() * 2.4, 1 + rng() * 2.4);
        }
        ctx.globalAlpha = 1;
        // 上面ハイライト・下面影
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x + joint / 2, y + joint / 2, bw - joint, 3);
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.fillRect(x + joint / 2, y + bh - joint / 2 - 4, bw - joint, 4);
      }
    }
    blotches(ctx, S, S, rng, 24, '#5e5c52', 0.32, 40, 180);
    rainStreaks(ctx, S, S, rng, 26, 'rgba(48,50,42,1)', 0.34);
    // 苔（下部中心）
    blotches(ctx, S, S, rng, 20, '#4e5e3a', 0.4, 26, 110);
    for (let i = 0; i < 2200; i++) {
      const y = S * (0.45 + Math.pow(rng(), 0.6) * 0.55);
      ctx.globalAlpha = 0.2 + rng() * 0.45;
      ctx.fillStyle = ['#55663e', '#6a7a4c', '#42522e'][(rng() * 3) | 0];
      ctx.beginPath();
      ctx.arc(rng() * S, y, 0.8 + rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    cracks(ctx, S, S, rng, 6, 'rgba(44,42,36,1)', 0.5, 180);
    out.concreteBlock = tex(c, true);
  }

  // ============================================================
  // コンクリート（電柱・側溝）
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(6613);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#9b9890';
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, rng, 30, '#7c7a72', 0.35, 40, 200);
    blotches(ctx, S, S, rng, 20, '#b5b2a8', 0.3, 40, 170);
    speckle(ctx, S, S, rng, 20000, ['#83817a', '#adaaa0', '#6e6c64', '#c0bdb2'], 0.4, 1.6, 0.45);
    // 型枠跡（水平線＋セパレーター穴）
    for (let i = 1; i < 4; i++) {
      const y = (S / 4) * i;
      ctx.fillStyle = 'rgba(60,58,52,0.4)';
      ctx.fillRect(0, y - 1.5, S, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(0, y + 1.5, S, 2);
      for (let k = 0; k < 3; k++) {
        const x = S * (0.2 + k * 0.3);
        ctx.fillStyle = 'rgba(52,50,46,0.65)';
        ctx.beginPath(); ctx.arc(x, y - S / 8, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        ctx.beginPath(); ctx.arc(x - 1.5, y - S / 8 - 1.5, 2, 0, Math.PI * 2); ctx.fill();
      }
    }
    rainStreaks(ctx, S, S, rng, 30, 'rgba(56,54,48,1)', 0.3);
    cracks(ctx, S, S, rng, 8, 'rgba(50,48,44,1)', 0.5, 200);
    // 錆び汁
    rainStreaks(ctx, S, S, rng, 7, 'rgba(122,74,42,1)', 0.35);
    out.concrete = tex(c, true);
  }

  // ============================================================
  // 錆びたトタン・金属
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(7717);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#7d838a';
    ctx.fillRect(0, 0, S, S);
    // 波板のうねり（縦）
    const waves = 12;
    for (let i = 0; i < waves; i++) {
      const x = (S / waves) * i, w = S / waves;
      const g = ctx.createLinearGradient(x, 0, x + w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0.38)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.16)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.02)');
      g.addColorStop(1, 'rgba(0,0,0,0.38)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, w, S);
    }
    blotches(ctx, S, S, rng, 22, '#5d646c', 0.4, 40, 180);
    // 錆
    blotches(ctx, S, S, rng, 34, '#8a4f2a', 0.55, 18, 120);
    blotches(ctx, S, S, rng, 24, '#6e3c1e', 0.55, 12, 80);
    blotches(ctx, S, S, rng, 14, '#a86a38', 0.45, 10, 60);
    speckle(ctx, S, S, rng, 6000, ['#7c4526', '#96562e', '#5c3319', '#b47a44'], 0.5, 2.6, 0.55);
    rainStreaks(ctx, S, S, rng, 22, 'rgba(110,62,32,1)', 0.4);
    // ネジと錆だれ
    for (let r = 0; r < 3; r++) {
      for (let i = 0; i < 6; i++) {
        const x = S * (0.08 + i * 0.168), y = S * (0.12 + r * 0.38);
        ctx.fillStyle = '#3c3f44';
        ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(130,72,36,0.55)';
        ctx.fillRect(x - 2.5, y, 5, 26 + rng() * 40);
      }
    }
    const g2 = ctx.createLinearGradient(0, S * 0.75, 0, S);
    g2.addColorStop(0, 'rgba(0,0,0,0)');
    g2.addColorStop(1, 'rgba(84,46,24,0.6)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, S * 0.75, S, S * 0.25);
    out.rustyMetal = tex(c, true);
  }

  // ============================================================
  // 番地プレート・表札
  // ============================================================
  {
    const W = 256, H = 256;
    const rng = makeRng(8819);
    const [c, ctx] = makeCanvas(W, H);
    // 木の表札
    ctx.fillStyle = '#6d5136';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 60; i++) {
      const y = rng() * H;
      ctx.globalAlpha = 0.12 + rng() * 0.2;
      ctx.strokeStyle = rng() < 0.6 ? '#4a3520' : '#8d6c48';
      ctx.lineWidth = 0.8 + rng() * 2.4;
      ctx.beginPath();
      ctx.moveTo(-6, y);
      for (let x = 0; x <= W + 6; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.03 + i) * 2.5);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // 枠の彫り
    ctx.strokeStyle = 'rgba(38,26,16,0.85)';
    ctx.lineWidth = 5;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.strokeStyle = 'rgba(230,205,170,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(19, 19, W - 38, H - 38);
    // 文字（縦書き風）
    ctx.fillStyle = '#2e2013';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 62px "Hiragino Mincho ProN", "Yu Mincho", serif';
    const name = '佐藤';
    ctx.fillText(name[0], W / 2, H * 0.34);
    ctx.fillText(name[1], W / 2, H * 0.62);
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#3a2a18';
    ctx.fillText('3-14', W / 2, H * 0.86);
    blotches(ctx, W, H, rng, 10, '#3c2c1c', 0.3, 20, 90);
    rainStreaks(ctx, W, H, rng, 8, 'rgba(40,30,20,1)', 0.25);
    out.norenSign = tex(c, true);
  }

  // ============================================================
  // 窓（点灯・消灯・カーテン）
  // ============================================================
  {
    const W = 256, H = 384;
    const rng = makeRng(9923);

    // --- 点灯（障子・カーテン越しの暖色光）---
    const [c, ctx] = makeCanvas(W, H);
    const g = ctx.createRadialGradient(W / 2, H * 0.46, 10, W / 2, H * 0.5, W * 0.95);
    g.addColorStop(0, '#ffe9bd');
    g.addColorStop(0.45, '#f7c877');
    g.addColorStop(0.8, '#d98f45');
    g.addColorStop(1, '#a8642e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // 室内の影（家具・人影風のぼんやりした形）
    ctx.fillStyle = 'rgba(120,64,28,0.35)';
    ctx.beginPath(); ctx.ellipse(W * 0.3, H * 0.78, W * 0.26, H * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(110,58,26,0.3)';
    ctx.fillRect(W * 0.66, H * 0.3, W * 0.2, H * 0.55);
    ctx.beginPath(); ctx.arc(W * 0.76, H * 0.26, W * 0.09, 0, Math.PI * 2); ctx.fill();
    // 障子の格子影
    ctx.fillStyle = 'rgba(84,46,22,0.85)';
    const cols = 3, rows = 6;
    for (let i = 0; i <= cols; i++) ctx.fillRect((W / cols) * i - 3, 0, 6, H);
    for (let i = 0; i <= rows; i++) ctx.fillRect(0, (H / rows) * i - 3, W, 6);
    // 桟のハイライト
    ctx.fillStyle = 'rgba(255,226,170,0.35)';
    for (let i = 0; i <= cols; i++) ctx.fillRect((W / cols) * i + 3, 0, 2, H);
    speckle(ctx, W, H, rng, 900, ['#e8a858', '#ffdf9e'], 0.5, 1.6, 0.3);
    out.windowGlow = tex(c, true);

    // --- 消灯（夕空の反射）---
    const [c2, ctx2] = makeCanvas(W, H);
    const g2 = ctx2.createLinearGradient(0, 0, W * 0.4, H);
    g2.addColorStop(0, '#5d6f96');
    g2.addColorStop(0.35, '#8d7d8e');
    g2.addColorStop(0.62, '#c98a6d');
    g2.addColorStop(0.85, '#4a4c58');
    g2.addColorStop(1, '#2e3038');
    ctx2.fillStyle = g2;
    ctx2.fillRect(0, 0, W, H);
    // 電線・屋根の反射シルエット
    ctx2.strokeStyle = 'rgba(24,26,34,0.55)';
    ctx2.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      ctx2.beginPath();
      ctx2.moveTo(-10, H * (0.16 + i * 0.09));
      ctx2.quadraticCurveTo(W / 2, H * (0.24 + i * 0.09), W + 10, H * (0.12 + i * 0.09));
      ctx2.stroke();
    }
    ctx2.fillStyle = 'rgba(30,32,40,0.5)';
    ctx2.beginPath();
    ctx2.moveTo(0, H * 0.72); ctx2.lineTo(W * 0.45, H * 0.58);
    ctx2.lineTo(W, H * 0.7); ctx2.lineTo(W, H); ctx2.lineTo(0, H);
    ctx2.closePath(); ctx2.fill();
    // ガラスの汚れ・水滴跡
    blotches(ctx2, W, H, rng, 14, '#22242c', 0.3, 20, 90);
    speckle(ctx2, W, H, rng, 1200, ['#aeb8cc', '#6d7690'], 0.4, 1.3, 0.35);
    rainStreaks(ctx2, W, H, rng, 12, 'rgba(30,32,40,1)', 0.25);
    // サッシ枠
    ctx2.strokeStyle = 'rgba(38,36,34,0.95)';
    ctx2.lineWidth = 12;
    ctx2.strokeRect(6, 6, W - 12, H - 12);
    ctx2.lineWidth = 7;
    ctx2.beginPath(); ctx2.moveTo(W / 2, 0); ctx2.lineTo(W / 2, H); ctx2.stroke();
    out.windowDark = tex(c2, true);

    // --- カーテンの窓 ---
    const [c3, ctx3] = makeCanvas(W, H);
    const g3 = ctx3.createLinearGradient(0, 0, 0, H);
    g3.addColorStop(0, '#e9dfc9');
    g3.addColorStop(0.6, '#d9cbae');
    g3.addColorStop(1, '#bfae8d');
    ctx3.fillStyle = g3;
    ctx3.fillRect(0, 0, W, H);
    // ドレープの縦うねり
    const folds = 9;
    for (let i = 0; i < folds; i++) {
      const x = (W / folds) * i, w = W / folds;
      const fg = ctx3.createLinearGradient(x, 0, x + w, 0);
      fg.addColorStop(0, 'rgba(96,80,56,0.5)');
      fg.addColorStop(0.4, 'rgba(255,250,236,0.35)');
      fg.addColorStop(0.65, 'rgba(255,250,236,0.05)');
      fg.addColorStop(1, 'rgba(96,80,56,0.5)');
      ctx3.fillStyle = fg;
      ctx3.fillRect(x, 0, w, H);
    }
    // 花柄の薄い模様
    for (let i = 0; i < 60; i++) {
      const x = rng() * W, y = rng() * H;
      ctx3.globalAlpha = 0.16;
      ctx3.fillStyle = '#a8766a';
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx3.beginPath();
        ctx3.arc(x + Math.cos(a) * 4, y + Math.sin(a) * 4, 3, 0, Math.PI * 2);
        ctx3.fill();
      }
      ctx3.globalAlpha = 0.2;
      ctx3.fillStyle = '#7d8460';
      ctx3.beginPath(); ctx3.arc(x + 7, y + 6, 2.6, 0, Math.PI * 2); ctx3.fill();
    }
    ctx3.globalAlpha = 1;
    // 中央の合わせ目と透ける光
    const cg = ctx3.createLinearGradient(W / 2 - 26, 0, W / 2 + 26, 0);
    cg.addColorStop(0, 'rgba(255,214,150,0)');
    cg.addColorStop(0.5, 'rgba(255,214,150,0.55)');
    cg.addColorStop(1, 'rgba(255,214,150,0)');
    ctx3.fillStyle = cg;
    ctx3.fillRect(W / 2 - 26, 0, 52, H);
    ctx3.fillStyle = 'rgba(80,66,46,0.7)';
    ctx3.fillRect(W / 2 - 1.5, 0, 3, H);
    // 裾の影
    const bg = ctx3.createLinearGradient(0, H * 0.85, 0, H);
    bg.addColorStop(0, 'rgba(0,0,0,0)');
    bg.addColorStop(1, 'rgba(70,58,40,0.45)');
    ctx3.fillStyle = bg;
    ctx3.fillRect(0, H * 0.85, W, H * 0.15);
    out.curtainWindow = tex(c3, true);
  }

  // ============================================================
  // 葉群（アルファ付き）
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(11027);
    const [c, ctx] = makeCanvas(S, S);
    ctx.clearRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2;
    // 葉の塊を多数の小楕円で描く（中心ほど密、外周は疎）
    const greens = ['#2e4423', '#3a552b', '#486636', '#5a7a42', '#6d8c4e', '#243a1e'];
    const warm = ['#7a8c4a', '#93a254'];
    for (let i = 0; i < 5200; i++) {
      // 円形分布（中心寄り）
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.62) * S * 0.48;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r * 0.92;
      const edge = r / (S * 0.48);
      if (edge > 0.82 && rng() < (edge - 0.82) * 4.2) continue; // 外周を散らす
      const size = 4 + rng() * 11 * (1 - edge * 0.35);
      const lit = rng();
      ctx.globalAlpha = 0.75 + rng() * 0.25;
      ctx.fillStyle = lit > 0.88
        ? warm[(rng() * warm.length) | 0]
        : greens[(rng() * greens.length) | 0];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rng() * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, size, size * (0.42 + rng() * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // 松葉風の細い束を混ぜる
    ctx.lineCap = 'round';
    for (let i = 0; i < 700; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.7) * S * 0.45;
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.92;
      ctx.globalAlpha = 0.5 + rng() * 0.5;
      ctx.strokeStyle = greens[(rng() * 3) | 0];
      ctx.lineWidth = 1 + rng() * 1.4;
      const dir = rng() * Math.PI * 2;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(dir + k * 0.24) * (9 + rng() * 8),
                   y + Math.sin(dir + k * 0.24) * (9 + rng() * 8));
        ctx.stroke();
      }
    }
    // 夕日の縁取り（上側・右側に暖色のハイライト）
    for (let i = 0; i < 900; i++) {
      const a = -Math.PI * (0.05 + rng() * 0.75); // 上半分寄り
      const r = S * (0.3 + rng() * 0.18);
      const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.92;
      ctx.globalAlpha = 0.25 + rng() * 0.5;
      ctx.fillStyle = rng() < 0.5 ? '#c9a45c' : '#a8b45e';
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + rng() * 6, 2 + rng() * 3.4, rng() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    out.foliage = tex(c, true);
  }

  // ============================================================
  // 砂利・土
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(12031);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#4c443a'; // 濡れた土
    ctx.fillRect(0, 0, S, S);
    blotches(ctx, S, S, rng, 28, '#38312a', 0.5, 40, 190);
    blotches(ctx, S, S, rng, 18, '#5e5546', 0.4, 40, 160);
    // 砂利の粒（影付き楕円）
    const stones = ['#8d8a82', '#a39e92', '#76726a', '#b5aea0', '#655f55', '#948a78'];
    for (let i = 0; i < 2600; i++) {
      const x = rng() * S, y = rng() * S;
      const rx = 2.5 + rng() * 7, ry = rx * (0.6 + rng() * 0.4);
      const rot = rng() * Math.PI;
      ctx.fillStyle = 'rgba(20,18,14,0.5)';
      ctx.beginPath(); ctx.ellipse(x + 1.5, y + 2, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = stones[(rng() * stones.length) | 0];
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.ellipse(x - rx * 0.3, y - ry * 0.35, rx * 0.45, ry * 0.4, rot, 0, Math.PI * 2); ctx.fill();
    }
    speckle(ctx, S, S, rng, 5000, ['#6b6254', '#3e382e', '#7d7462'], 0.4, 1.6, 0.5);
    // 雑草の芽
    ctx.lineCap = 'round';
    for (let i = 0; i < 130; i++) {
      const x = rng() * S, y = rng() * S;
      ctx.strokeStyle = rng() < 0.5 ? '#4c6038' : '#5e7244';
      ctx.globalAlpha = 0.6 + rng() * 0.4;
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) {
        const a = -Math.PI / 2 + (rng() - 0.5) * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + Math.cos(a) * 5, y + Math.sin(a) * 6,
                             x + Math.cos(a) * (7 + rng() * 7), y + Math.sin(a) * (9 + rng() * 8));
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    out.gravel = tex(c, true);
  }

  // ============================================================
  // マンホール蓋
  // ============================================================
  {
    const S = 512;
    const rng = makeRng(13037);
    const [c, ctx] = makeCanvas(S, S);
    ctx.fillStyle = '#2c2e30';
    ctx.fillRect(0, 0, S, S);
    const cx = S / 2, cy = S / 2;
    // 外周リング
    const ring = (r, color, wdt) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = wdt;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    };
    const disc = ctx.createRadialGradient(cx - 60, cy - 60, 40, cx, cy, S * 0.5);
    disc.addColorStop(0, '#55585c');
    disc.addColorStop(0.7, '#3f4246');
    disc.addColorStop(1, '#2e3034');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.49, 0, Math.PI * 2); ctx.fill();
    ring(S * 0.475, '#1e2023', 10);
    ring(S * 0.44, '#5e6166', 5);
    ring(S * 0.415, '#26282c', 6);
    // 放射状の滑り止め突起
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const r0 = S * 0.36, r1 = S * 0.405;
      ctx.strokeStyle = '#585c61';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0 + 3, cy + Math.sin(a) * r0 + 3);
      ctx.lineTo(cx + Math.cos(a) * r1 + 3, cy + Math.sin(a) * r1 + 3);
      ctx.stroke();
    }
    ring(S * 0.335, '#4c4f54', 6);
    // 中央の市章風紋様（花びら）
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const px = cx + Math.cos(a) * S * 0.17, py = cy + Math.sin(a) * S * 0.17;
      ctx.fillStyle = '#4e5157';
      ctx.beginPath();
      ctx.ellipse(px, py, S * 0.085, S * 0.045, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(16,17,20,0.7)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath();
      ctx.ellipse(px - 4, py - 5, S * 0.055, S * 0.026, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#565a5f';
    ctx.beginPath(); ctx.arc(cx, cy, S * 0.075, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(16,17,20,0.7)';
    ctx.lineWidth = 4; ctx.stroke();
    // 文字（おすい）
    ctx.fillStyle = '#6a6e74';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('お す い', cx, cy + S * 0.285);
    // 錆と汚れ、水の溜まり
    blotches(ctx, S, S, rng, 18, '#6e4526', 0.4, 16, 90);
    speckle(ctx, S, S, rng, 4000, ['#33363a', '#60646a', '#7c4c2a'], 0.5, 2, 0.45);
    blotches(ctx, S, S, rng, 8, '#1c2129', 0.5, 30, 110);
    out.manhole = tex(c, true);
  }

  return out;
}
