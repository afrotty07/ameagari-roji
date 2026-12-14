// buildings.js — 古い日本家屋・塀・庭小物・庭木のプロシージャル生成
// 単位メートル。家・塀の正面は +Z。THREE と tex は引数で受け取る。

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function cloneTex(THREE, t, rx = 1, ry = 1) {
  if (!t) return null;
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

// テクスチャ付き標準マテリアル。rx,ry は繰り返し（実寸スケール調整用）
function tmat(THREE, tex, key, rx, ry, opts = {}) {
  const map = cloneTex(THREE, tex[key], rx, ry);
  return new THREE.MeshStandardMaterial(Object.assign(
    { map, roughness: 0.85, metalness: 0.0 }, opts));
}
function cmat(THREE, color, roughness = 0.85, metalness = 0.0, extra = {}) {
  return new THREE.MeshStandardMaterial(Object.assign(
    { color, roughness, metalness }, extra));
}

function box(THREE, w, h, d, mat, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
}
function cyl(THREE, r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
// 2点間を結ぶ棒（配管・フレーム・枝用）
function tube(THREE, a, b, r, mat, seg = 8) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
// 任意の四角形面（屋根面用）。UVは実寸/uvScale
function quad(THREE, a, b, c, d, mat, uvScale = 1) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([
    a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z,
    a.x, a.y, a.z, c.x, c.y, c.z, d.x, d.y, d.z]);
  const w = a.distanceTo(b) / uvScale, h = b.distanceTo(c) / uvScale;
  const uv = new Float32Array([0, 0, w, 0, w, h, 0, 0, w, h, 0, h]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
const V3 = (THREE, x, y, z) => new THREE.Vector3(x, y, z);

/* ================= 窓 ================= */
function makeWindow(THREE, tex, rng, w, h, kind) {
  // kind: 'glow' | 'dark' | 'curtain'
  const g = new THREE.Group();
  const frameMat = cmat(THREE, 0x4a4238, 0.7);
  const key = kind === 'glow' ? 'windowGlow' : kind === 'curtain' ? 'curtainWindow' : 'windowDark';
  const glassOpts = { roughness: 0.25, metalness: 0.1 };
  if (kind === 'glow') {
    glassOpts.emissive = new THREE.Color(0xffb45e);
    glassOpts.emissiveIntensity = 1.15;
    glassOpts.emissiveMap = cloneTex(THREE, tex.windowGlow, 1, 1);
  } else if (kind === 'curtain' && rng() < 0.6) {
    glassOpts.emissive = new THREE.Color(0xffc98a);
    glassOpts.emissiveIntensity = 0.55;
    glassOpts.emissiveMap = cloneTex(THREE, tex.curtainWindow, 1, 1);
  }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    tmat(THREE, tex, key, 1, 1, glassOpts));
  glass.position.z = 0.02;
  g.add(glass);
  // 枠
  const ft = 0.055, fd = 0.07;
  g.add(box(THREE, w + ft * 2, ft, fd, frameMat, 0, h / 2 + ft / 2, 0.02));
  g.add(box(THREE, w + ft * 2, ft, fd, frameMat, 0, -h / 2 - ft / 2, 0.02));
  g.add(box(THREE, ft, h, fd, frameMat, -w / 2 - ft / 2, 0, 0.02));
  g.add(box(THREE, ft, h, fd, frameMat, w / 2 + ft / 2, 0, 0.02));
  // 桟（縦横）
  g.add(box(THREE, 0.035, h, 0.045, frameMat, 0, 0, 0.035));
  if (w > 1.1) {
    g.add(box(THREE, 0.03, h, 0.04, frameMat, -w / 4, 0, 0.035));
    g.add(box(THREE, 0.03, h, 0.04, frameMat, w / 4, 0, 0.035));
  }
  g.add(box(THREE, w, 0.03, 0.04, frameMat, 0, h * 0.12, 0.035));
  // 窓台
  g.add(box(THREE, w + 0.18, 0.05, 0.14, cmat(THREE, 0x8a8578, 0.8), 0, -h / 2 - 0.08, 0.05));
  return g;
}

/* ================= 屋根 ================= */
function makeRoof(THREE, tex, rng, W, D, wallTop, variant) {
  const g = new THREE.Group();
  const eave = 0.55 + rng() * 0.25;               // 軒の出
  const rise = 1.15 + rng() * 0.55;
  const hw = W / 2 + eave, hd = D / 2 + eave;
  const y0 = wallTop, y1 = wallTop + rise;
  const tileKey = variant % 2 ? 'roofTileDark' : 'roofTile';
  // 濡れた瓦: ラフネス低めで夕空を反射
  const tileMat = tmat(THREE, tex, tileKey, 1, 1,
    { roughness: 0.38, metalness: 0.05, side: THREE.DoubleSide });
  const ridgeMat = cmat(THREE, 0x3c3f45, 0.5);
  const hip = variant % 3 !== 1; // 多くは寄棟、一部切妻

  if (hip) {
    const inset = Math.min(hw * 0.85, hd * 1.1);
    const rL = V3(THREE, -hw + inset, y1, 0), rR = V3(THREE, hw - inset, y1, 0);
    const c = [V3(THREE, -hw, y0, hd), V3(THREE, hw, y0, hd),
               V3(THREE, hw, y0, -hd), V3(THREE, -hw, y0, -hd)];
    g.add(quad(THREE, c[0], c[1], rR, rL, tileMat, 0.9));            // 前面
    g.add(quad(THREE, c[2], c[3], rL, rR, tileMat, 0.9));            // 背面
    g.add(quad(THREE, c[3], c[0], rL, rL, tileMat, 0.9));            // 左（三角形）
    g.add(quad(THREE, c[1], c[2], rR, rR, tileMat, 0.9));            // 右
    // 棟瓦
    const ridge = cyl(THREE, 0.11, 0.11, rR.x - rL.x + 0.25, ridgeMat, 0, y1 + 0.04, 0, 10);
    ridge.rotation.z = Math.PI / 2;
    g.add(ridge);
    for (const sx of [-1, 1]) { // 鬼瓦
      g.add(box(THREE, 0.16, 0.3, 0.22, ridgeMat, sx * (hw - inset + 0.05), y1 + 0.1, 0));
    }
  } else {
    // 切妻（棟は左右方向）
    const rL = V3(THREE, -hw, y1, 0), rR = V3(THREE, hw, y1, 0);
    g.add(quad(THREE, V3(THREE, -hw, y0, hd), V3(THREE, hw, y0, hd), rR, rL, tileMat, 0.9));
    g.add(quad(THREE, V3(THREE, hw, y0, -hd), V3(THREE, -hw, y0, -hd), rL, rR, tileMat, 0.9));
    const ridge = cyl(THREE, 0.11, 0.11, hw * 2 + 0.2, ridgeMat, 0, y1 + 0.04, 0, 10);
    ridge.rotation.z = Math.PI / 2;
    g.add(ridge);
    // 妻壁（三角形）
    const gableMat = tmat(THREE, tex, 'mortar', 2, 1, { roughness: 0.9, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const x = sx * (W / 2 - 0.01);
      g.add(quad(THREE,
        V3(THREE, x, y0, D / 2), V3(THREE, x, y0, -D / 2),
        V3(THREE, x, y1 - 0.02, 0), V3(THREE, x, y1 - 0.02, 0), gableMat, 1.4));
    }
  }
  // 軒裏・破風板
  const soffit = box(THREE, hw * 2, 0.06, hd * 2, cmat(THREE, 0x5a4a38, 0.9), 0, y0 - 0.03, 0);
  g.add(soffit);
  // 雨樋（前後）＋縦樋
  const gutterMat = cmat(THREE, 0x3a3d40, 0.45, 0.4);
  for (const sz of [-1, 1]) {
    const gut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, hw * 2 - 0.1, 10, 1, true, Math.PI, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0x3a3d40, roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide }));
    gut.rotation.z = Math.PI / 2;
    gut.position.set(0, y0 - 0.02, sz * (hd - 0.02));
    gut.castShadow = true;
    g.add(gut);
  }
  const pipeX = (rng() < 0.5 ? -1 : 1) * (W / 2 - 0.25);
  const down = cyl(THREE, 0.04, 0.04, y0, gutterMat, pipeX, y0 / 2, D / 2 + 0.09, 8);
  g.add(down);
  g.add(tube(THREE, V3(THREE, pipeX, y0 - 0.05, hd - 0.05),
    V3(THREE, pipeX, y0 - 0.35, D / 2 + 0.09), 0.04, gutterMat, 8));
  for (let i = 0; i < 3; i++) { // 縦樋バンド
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 14), gutterMat);
    band.rotation.x = Math.PI / 2;
    band.position.set(pipeX, 0.8 + i * (y0 - 1.4) / 2, D / 2 + 0.09);
    g.add(band);
  }
  return g;
}

/* ================= 室外機 ================= */
function makeAC(THREE, tex, rng) {
  const g = new THREE.Group();
  const bodyMat = cmat(THREE, 0xd8d4c8, 0.55, 0.15);
  g.add(box(THREE, 0.82, 0.58, 0.32, bodyMat, 0, 0.42, 0));
  // ファン
  const fanRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 8, 28),
    cmat(THREE, 0x9a968c, 0.6));
  fanRing.position.set(-0.12, 0.42, 0.165);
  g.add(fanRing);
  const fanDisc = new THREE.Mesh(new THREE.CircleGeometry(0.205, 24),
    cmat(THREE, 0x2e3033, 0.8));
  fanDisc.position.set(-0.12, 0.42, 0.16);
  g.add(fanDisc);
  for (let i = 0; i < 3; i++) {
    const blade = box(THREE, 0.34, 0.09, 0.012, cmat(THREE, 0x55585c, 0.6),
      -0.12, 0.42, 0.168, false, false);
    blade.rotation.z = i * Math.PI * 2 / 3 + rng();
    g.add(blade);
  }
  for (let i = 0; i < 5; i++) // グリル横線
    g.add(box(THREE, 0.44, 0.012, 0.01, cmat(THREE, 0xb8b4a8, 0.6),
      -0.12, 0.24 + i * 0.09, 0.172, false, false));
  // 側面ルーバー
  for (let i = 0; i < 4; i++)
    g.add(box(THREE, 0.16, 0.02, 0.02, cmat(THREE, 0xb0aca0, 0.65),
      0.28, 0.28 + i * 0.1, 0.165, false, false));
  // 脚と架台
  for (const sx of [-1, 1])
    g.add(box(THREE, 0.06, 0.14, 0.3, cmat(THREE, 0x7a766c, 0.7), sx * 0.32, 0.07, 0));
  g.add(box(THREE, 0.9, 0.05, 0.4, tmat(THREE, tex, 'concrete', 1, 1, { roughness: 0.95 }),
    0, 0.025, 0));
  // 配管（壁へ上がる）
  const pipeMat = cmat(THREE, 0xe2ded2, 0.7);
  g.add(tube(THREE, V3(THREE, 0.34, 0.55, -0.1), V3(THREE, 0.34, 1.5 + rng(), -0.16), 0.032, pipeMat));
  g.add(tube(THREE, V3(THREE, 0.26, 0.5, -0.1), V3(THREE, 0.26, 1.3 + rng(), -0.16), 0.02, pipeMat));
  return g;
}

/* ================= 家屋 ================= */
export function buildHouse(THREE, tex, opts = {}) {
  const { variant = 0, width = 7, depth = 6, seed = 1 } = opts;
  const rng = mulberry32(seed * 7919 + variant * 131);
  const g = new THREE.Group();
  const W = width, D = depth;
  const floorH = 2.75, wallTop = floorH * 2 + 0.35;

  // 外壁マテリアル（variantで切替）
  const wallDefs = [
    { key: 'mortar', tint: 0xffffff, rough: 0.92 },
    { key: 'mortar2', tint: 0xf2e8d8, rough: 0.92 },
    { key: 'woodPlank', tint: 0x9a7a5c, rough: 0.88 },
    { key: 'mortar', tint: 0xd8cfc0, rough: 0.94 },
    { key: 'woodPlank', tint: 0x6e5a48, rough: 0.9 },
    { key: 'mortar2', tint: 0xe8e2d4, rough: 0.92 },
  ];
  const wd = wallDefs[variant % 6];
  const wallMat = tmat(THREE, tex, wd.key, W / 1.6, wallTop / 1.6,
    { color: wd.tint, roughness: wd.rough });
  const wallMatSide = tmat(THREE, tex, wd.key, D / 1.6, wallTop / 1.6,
    { color: wd.tint, roughness: wd.rough });

  // 基礎
  g.add(box(THREE, W + 0.15, 0.45, D + 0.15,
    tmat(THREE, tex, 'concrete', W / 1.2, 0.4, { roughness: 0.95 }), 0, 0.22, 0));
  // 本体（前後・左右でテクスチャスケールを分けるため面ごとに箱を組む）
  const body = new THREE.Mesh(new THREE.BoxGeometry(W, wallTop - 0.3, D),
    [wallMatSide, wallMatSide, wallMat, wallMat, wallMat, wallMat]);
  body.position.y = 0.3 + (wallTop - 0.3) / 2;
  body.castShadow = true; body.receiveShadow = true;
  g.add(body);
  // 1階と2階の境の帯（胴差し）
  g.add(box(THREE, W + 0.06, 0.14, D + 0.06, cmat(THREE, 0x5c4c3a, 0.85), 0, floorH + 0.32, 0));
  // 隅柱
  for (const sx of [-1, 1]) for (const sz of [-1, 1])
    g.add(box(THREE, 0.14, wallTop - 0.3, 0.14, cmat(THREE, 0x4e4034, 0.85),
      sx * (W / 2 - 0.05), 0.3 + (wallTop - 0.3) / 2, sz * (D / 2 - 0.05)));

  g.add(makeRoof(THREE, tex, rng, W, D, wallTop, variant));

  const front = D / 2;
  const doorSide = rng() < 0.5 ? -1 : 1;
  const doorX = doorSide * (W / 2 - 1.15);

  /* --- 玄関 --- */
  const doorMat = variant % 2
    ? tmat(THREE, tex, 'woodPlank', 1, 2, { color: 0x7a5c40, roughness: 0.75 })
    : cmat(THREE, 0x4a5a5e, 0.5, 0.3);
  g.add(box(THREE, 1.06, 2.14, 0.1, cmat(THREE, 0x3c342c, 0.8), doorX, 1.32, front + 0.01));
  const door = box(THREE, 0.92, 2.0, 0.07, doorMat, doorX, 1.3, front + 0.05);
  g.add(door);
  // ドアの小窓（暖色に光る）
  const doorWin = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.7),
    tmat(THREE, tex, 'windowGlow', 1, 1, {
      roughness: 0.3, emissive: new THREE.Color(0xffb45e),
      emissiveIntensity: 0.9, emissiveMap: cloneTex(THREE, tex.windowGlow, 1, 1) }));
  doorWin.position.set(doorX, 1.75, front + 0.09);
  g.add(doorWin);
  g.add(box(THREE, 0.05, 0.28, 0.05, cmat(THREE, 0xc8b060, 0.35, 0.8),
    doorX + 0.34, 1.15, front + 0.11)); // 取っ手
  // 庇
  const canopy = box(THREE, 1.7, 0.06, 0.85,
    tmat(THREE, tex, variant % 2 ? 'roofTileDark' : 'roofTile', 2, 1, { roughness: 0.45 }),
    doorX, 2.55, front + 0.42);
  canopy.rotation.x = 0.22;
  g.add(canopy);
  for (const sx of [-1, 1])
    g.add(tube(THREE, V3(THREE, doorX + sx * 0.72, 2.1, front + 0.03),
      V3(THREE, doorX + sx * 0.72, 2.48, front + 0.72), 0.025, cmat(THREE, 0x4e4034, 0.8)));
  // 玄関灯（発光のみ）
  const lampShade = cyl(THREE, 0.05, 0.11, 0.12, cmat(THREE, 0x2e3438, 0.5, 0.4),
    doorX + 0.78, 2.3, front + 0.14, 12);
  g.add(lampShade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb45e, emissiveIntensity: 3.2 }));
  bulb.position.set(doorX + 0.78, 2.22, front + 0.14);
  g.add(bulb);
  // 表札・インターホン・郵便受け
  g.add(box(THREE, 0.16, 0.42, 0.03, cmat(THREE, 0x2c2620, 0.6), doorX - 0.72, 1.55, front + 0.04));
  g.add(box(THREE, 0.11, 0.34, 0.035, cmat(THREE, 0xe8e0cc, 0.7), doorX - 0.72, 1.55, front + 0.045));
  g.add(box(THREE, 0.1, 0.16, 0.05, cmat(THREE, 0xd8d4c8, 0.6), doorX + 0.66, 1.45, front + 0.05));
  const post = box(THREE, 0.36, 0.42, 0.18,
    tmat(THREE, tex, 'rustyMetal', 1, 1, { roughness: 0.6, metalness: 0.4 }),
    doorX - 1.05, 1.05, front + 0.12);
  g.add(post);
  // 玄関ステップ（濡れた石）
  g.add(box(THREE, 1.5, 0.16, 0.8,
    tmat(THREE, tex, 'concrete', 1.2, 0.6, { roughness: 0.35 }), doorX, 0.08, front + 0.45));

  /* --- 窓の配置 --- */
  const kinds = ['glow', 'curtain', 'dark', 'glow', 'curtain'];
  const pickKind = () => kinds[(rng() * kinds.length) | 0];
  // 1階: 玄関の反対側に大きな窓（雨戸付きの場合あり）
  const win1X = -doorSide * (W / 2 - 1.7);
  const w1 = makeWindow(THREE, tex, rng, 1.9, 1.35, pickKind());
  w1.position.set(win1X, 1.55, front + 0.03);
  g.add(w1);
  if (rng() < 0.7) { // 雨戸（片側に寄せた状態）
    const shutterMat = tmat(THREE, tex, 'woodPlank', 1, 2, { color: 0x8a8d90, roughness: 0.7 });
    for (let i = 0; i < 2; i++)
      g.add(box(THREE, 0.62, 1.5, 0.05, shutterMat,
        win1X + (1.35 + i * 0.1) * (win1X > 0 ? 1 : -1) * 0.9, 1.55, front + 0.09 + i * 0.045));
    g.add(box(THREE, 2.9, 0.07, 0.12, cmat(THREE, 0x6a6d70, 0.6, 0.3), win1X, 2.38, front + 0.1));
  }
  // 1階小窓（玄関横 or 端）
  if (W > 6.4) {
    const sw = makeWindow(THREE, tex, rng, 0.7, 0.9, pickKind());
    sw.position.set(doorSide * 0.4, 1.7, front + 0.03);
    g.add(sw);
    // 格子
    for (let i = -1; i <= 1; i++)
      g.add(box(THREE, 0.03, 0.95, 0.03, cmat(THREE, 0x4e4034, 0.8),
        doorSide * 0.4 + i * 0.22, 1.7, front + 0.09));
  }
  // 2階: 窓2〜3個
  const n2 = W > 7 ? 3 : 2;
  for (let i = 0; i < n2; i++) {
    const x = n2 === 2 ? (i === 0 ? -W / 4.2 : W / 4.2) : (i - 1) * W / 3.4;
    const w = makeWindow(THREE, tex, rng, 1.45, 1.25, pickKind());
    w.position.set(x, floorH + 1.55, front + 0.03);
    g.add(w);
  }
  // 側面の小窓
  for (const sx of [-1, 1]) {
    for (let f = 0; f < 2; f++) {
      if (rng() < 0.35) continue;
      const w = makeWindow(THREE, tex, rng, 0.75, 0.95, pickKind());
      w.position.set(sx * (W / 2 + 0.03), 1.6 + f * floorH, (rng() - 0.5) * D * 0.4);
      w.rotation.y = sx * Math.PI / 2;
      g.add(w);
    }
  }

  /* --- ベランダ＋洗濯物（variant偶数） --- */
  if (variant % 2 === 0) {
    const balW = Math.min(W - 1.2, 4.6), balX = -doorSide * 0.4;
    g.add(box(THREE, balW, 0.1, 0.95, cmat(THREE, 0x9a948a, 0.8),
      balX, floorH + 0.42, front + 0.48));
    const railMat = cmat(THREE, 0x6a6e72, 0.45, 0.6);
    g.add(box(THREE, balW, 0.05, 0.05, railMat, balX, floorH + 1.32, front + 0.92));
    g.add(box(THREE, balW, 0.04, 0.04, railMat, balX, floorH + 0.9, front + 0.92));
    const nBar = Math.floor(balW / 0.16);
    for (let i = 0; i <= nBar; i++)
      g.add(box(THREE, 0.025, 0.88, 0.025, railMat,
        balX - balW / 2 + i * 0.16, floorH + 0.9, front + 0.92, false, false));
    // 物干し竿＋洗濯物シルエット
    const pole = cyl(THREE, 0.02, 0.02, balW - 0.2, railMat, balX, floorH + 1.78, front + 0.75, 8);
    pole.rotation.z = Math.PI / 2;
    g.add(pole);
    const clothCols = [0xe8e4da, 0xb8c8d8, 0xd8c8c0, 0xa8b8a0, 0xe0d8c8];
    let cx = balX - balW / 2 + 0.45;
    while (cx < balX + balW / 2 - 0.5) {
      const cw = 0.42 + rng() * 0.4, ch = 0.55 + rng() * 0.5;
      const geo = new THREE.PlaneGeometry(cw, ch, 6, 4);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const px = p.getX(i), py = p.getY(i);
        p.setZ(i, Math.sin(px * 7 + rng() * 2) * 0.035 * (0.5 - py / ch));
      }
      geo.computeVertexNormals();
      const cloth = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        color: clothCols[(rng() * clothCols.length) | 0],
        roughness: 0.95, side: THREE.DoubleSide }));
      cloth.position.set(cx + cw / 2, floorH + 1.78 - ch / 2, front + 0.75);
      cloth.castShadow = true;
      g.add(cloth);
      cx += cw + 0.14 + rng() * 0.2;
    }
  }

  /* --- 室外機・換気扇・配管 --- */
  const ac = makeAC(THREE, tex, rng);
  ac.position.set(-doorSide * (W / 2 - 0.75), 0, front + 0.28);
  g.add(ac);
  if (rng() < 0.6) { // 2台目（2階用、壁掛け架台）
    const ac2 = makeAC(THREE, tex, rng);
    ac2.position.set(doorSide * (W / 2 - 0.75), floorH + 0.15, front + 0.3);
    g.add(ac2);
    for (const sx of [-1, 1])
      g.add(tube(THREE, V3(THREE, doorSide * (W / 2 - 0.75) + sx * 0.35, floorH + 0.15, front + 0.55),
        V3(THREE, doorSide * (W / 2 - 0.75) + sx * 0.35, floorH - 0.35, front + 0.03),
        0.022, cmat(THREE, 0x7a766c, 0.6, 0.4)));
  }
  // 換気扇フード
  const ventX = doorSide * (W / 2 - 1.9);
  g.add(box(THREE, 0.34, 0.34, 0.16, cmat(THREE, 0xcac6ba, 0.6, 0.2), ventX, 2.35, front + 0.09));
  const ventTop = box(THREE, 0.42, 0.05, 0.26, cmat(THREE, 0xb8b4a8, 0.6), ventX, 2.56, front + 0.12);
  ventTop.rotation.x = 0.35;
  g.add(ventTop);
  for (let i = 0; i < 3; i++)
    g.add(box(THREE, 0.28, 0.025, 0.02, cmat(THREE, 0x8a867c, 0.7), ventX, 2.26 + i * 0.09, front + 0.175, false, false));
  // ガスメーター＋配管
  const meterX = -doorSide * (W / 2 - 0.45);
  g.add(box(THREE, 0.3, 0.42, 0.2, cmat(THREE, 0xb8bcc0, 0.55, 0.3), meterX, 0.95, front + 0.13));
  g.add(cyl(THREE, 0.028, 0.028, 0.95, cmat(THREE, 0x9aa0a4, 0.5, 0.5), meterX + 0.2, 0.48, front + 0.1, 8));
  // 給湯器（壁掛け）
  if (rng() < 0.75) {
    const hx = doorSide * (W / 2 - 0.55);
    g.add(box(THREE, 0.44, 0.62, 0.2, cmat(THREE, 0xd0ccc0, 0.55, 0.2), hx, 1.7, front + 0.12));
    g.add(cyl(THREE, 0.055, 0.055, 0.1, cmat(THREE, 0x8a8e92, 0.5, 0.5), hx, 2.05, front + 0.12, 10));
    g.add(tube(THREE, V3(THREE, hx, 1.4, front + 0.1), V3(THREE, hx, 0.1, front + 0.1),
      0.022, cmat(THREE, 0xb8b4a8, 0.6)));
  }

  /* --- アンテナ --- */
  if (rng() < 0.8) {
    const ax = (rng() - 0.5) * W * 0.5;
    const baseY = wallTop + 1.0;
    g.add(cyl(THREE, 0.022, 0.03, 1.7, cmat(THREE, 0x8a8e92, 0.45, 0.7), ax, baseY + 0.6, 0, 8));
    for (let i = 0; i < 4; i++) {
      const bar = cyl(THREE, 0.01, 0.01, 1.15 - i * 0.16, cmat(THREE, 0x9aa0a4, 0.45, 0.7),
        ax, baseY + 0.75 + i * 0.24, 0, 6);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
    }
    // 引き込み線の碍子
    g.add(cyl(THREE, 0.035, 0.045, 0.12, cmat(THREE, 0xe8e4da, 0.4),
      doorSide * (W / 2 - 0.3), wallTop - 0.5, front + 0.08, 10));
  }

  /* --- のれん・看板（variant 5 は小商い風） --- */
  if (variant === 5) {
    const noren = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.55, 8, 1),
      tmat(THREE, tex, 'norenSign', 1, 1, { roughness: 0.95, side: THREE.DoubleSide }));
    const p = noren.geometry.attributes.position;
    for (let i = 0; i < p.count; i++)
      p.setZ(i, Math.sin(p.getX(i) * 5) * 0.04 * (0.5 - p.getY(i) / 0.55));
    noren.geometry.computeVertexNormals();
    noren.position.set(win1X, 2.15, front + 0.32);
    noren.castShadow = true;
    g.add(noren);
    const rodN = cyl(THREE, 0.018, 0.018, 1.7, cmat(THREE, 0x6a563e, 0.8), win1X, 2.44, front + 0.32, 8);
    rodN.rotation.z = Math.PI / 2;
    g.add(rodN);
  }
  return g;
}

/* ================= 塀・門 ================= */
export function buildFence(THREE, tex, opts = {}) {
  const { length = 6, variant = 0, seed = 1 } = opts;
  const rng = mulberry32(seed * 104729 + variant * 37);
  const g = new THREE.Group();
  const L = length;
  const gateW = 1.15;
  const gateX = (rng() - 0.5) * Math.max(0, L - gateW - 2.2);
  const wallH = 1.25 + rng() * 0.35;

  const seg = (x0, x1) => {
    const len = x1 - x0;
    if (len < 0.15) return;
    const cx = (x0 + x1) / 2;
    if (variant % 3 === 1) {
      // 木製塀（縦板）
      const plankMat = tmat(THREE, tex, 'woodPlank', len / 0.9, 1,
        { color: 0x8a6f52, roughness: 0.92 });
      g.add(box(THREE, len, wallH, 0.07, plankMat, cx, wallH / 2 + 0.12, 0));
      g.add(box(THREE, len, 0.09, 0.11, cmat(THREE, 0x5c4a36, 0.9), cx, wallH + 0.16, 0));
      const nPost = Math.max(2, Math.round(len / 1.5));
      for (let i = 0; i <= nPost; i++)
        g.add(box(THREE, 0.11, wallH + 0.22, 0.11, cmat(THREE, 0x4e4034, 0.9),
          x0 + (len / nPost) * i, (wallH + 0.22) / 2, -0.06));
      g.add(box(THREE, len, 0.24, 0.16,
        tmat(THREE, tex, 'concrete', len / 1.2, 0.25, { roughness: 0.95 }), cx, 0.12, 0));
    } else {
      // ブロック塀
      const blockMat = tmat(THREE, tex, 'concreteBlock', len / 0.8, wallH / 0.8,
        { roughness: 0.9 });
      g.add(box(THREE, len, wallH, 0.15, blockMat, cx, wallH / 2 + 0.1, 0));
      // 笠木（濡れて光る）
      g.add(box(THREE, len + 0.04, 0.07, 0.24,
        tmat(THREE, tex, 'concrete', len / 1.2, 0.3, { roughness: 0.4 }), cx, wallH + 0.14, 0));
      g.add(box(THREE, len, 0.2, 0.22,
        tmat(THREE, tex, 'concrete', len / 1.2, 0.25, { roughness: 0.95 }), cx, 0.1, 0));
      if (variant % 3 === 2) { // 上に格子フェンス
        const railMat = cmat(THREE, 0x5a5e62, 0.45, 0.6);
        g.add(box(THREE, len, 0.04, 0.04, railMat, cx, wallH + 0.62, 0));
        const n = Math.floor(len / 0.14);
        for (let i = 0; i <= n; i++)
          g.add(box(THREE, 0.022, 0.45, 0.022, railMat,
            x0 + (len / n) * i, wallH + 0.4, 0, false, false));
      }
    }
  };
  seg(-L / 2, gateX - gateW / 2 - 0.28);
  seg(gateX + gateW / 2 + 0.28, L / 2);

  /* 門柱 */
  const pillarMat = variant % 3 === 1
    ? tmat(THREE, tex, 'woodPlank', 1, 2, { color: 0x6e5844, roughness: 0.9 })
    : tmat(THREE, tex, 'concreteBlock', 0.6, 2, { roughness: 0.88 });
  for (const sx of [-1, 1]) {
    const px = gateX + sx * (gateW / 2 + 0.14);
    g.add(box(THREE, 0.3, 1.72, 0.3, pillarMat, px, 0.86, 0));
    g.add(box(THREE, 0.4, 0.09, 0.4,
      tmat(THREE, tex, 'concrete', 0.5, 0.5, { roughness: 0.4 }), px, 1.76, 0));
    const capBall = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10),
      cmat(THREE, 0x8a8578, 0.55));
    capBall.position.set(px, 1.88, 0);
    capBall.castShadow = true;
    g.add(capBall);
  }
  // 門灯（発光のみ）
  const gateLamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb45e, emissiveIntensity: 2.6 }));
  gateLamp.position.set(gateX - gateW / 2 - 0.14, 1.98, 0);
  g.add(gateLamp);
  g.add(cyl(THREE, 0.02, 0.02, 0.1, cmat(THREE, 0x3a3d40, 0.5, 0.5),
    gateX - gateW / 2 - 0.14, 1.9, 0, 8));

  /* 門扉 */
  const gate = new THREE.Group();
  if (variant % 2 === 0) {
    // 金属格子門
    const gm = cmat(THREE, 0x3f4448, 0.4, 0.7);
    gate.add(box(THREE, gateW, 0.05, 0.04, gm, 0, 1.32, 0));
    gate.add(box(THREE, gateW, 0.05, 0.04, gm, 0, 0.22, 0));
    gate.add(box(THREE, 0.05, 1.15, 0.04, gm, -gateW / 2 + 0.03, 0.77, 0));
    gate.add(box(THREE, 0.05, 1.15, 0.04, gm, gateW / 2 - 0.03, 0.77, 0));
    const n = 7;
    for (let i = 1; i < n; i++)
      gate.add(box(THREE, 0.028, 1.1, 0.028, gm, -gateW / 2 + (gateW / n) * i, 0.77, 0, false, false));
    gate.add(box(THREE, gateW - 0.06, 0.035, 0.03, gm, 0, 0.78, 0));
  } else {
    // 木製板門
    const gm = tmat(THREE, tex, 'woodPlank', 1.2, 1.6, { color: 0x7d6248, roughness: 0.9 });
    gate.add(box(THREE, gateW, 1.28, 0.05, gm, 0, 0.78, 0));
    gate.add(box(THREE, gateW, 0.09, 0.07, cmat(THREE, 0x5c4a36, 0.9), 0, 1.32, 0.01));
    gate.add(box(THREE, gateW, 0.09, 0.07, cmat(THREE, 0x5c4a36, 0.9), 0, 0.26, 0.01));
  }
  gate.add(box(THREE, 0.16, 0.04, 0.05, cmat(THREE, 0xc8b060, 0.35, 0.8), gateW / 2 - 0.18, 0.95, 0.06));
  gate.position.set(gateX, 0, 0);
  gate.rotation.y = (rng() - 0.5) * 0.1;
  g.add(gate);

  /* 表札・番地プレート・郵便受け・インターホン */
  const plateX = gateX + gateW / 2 + 0.14;
  g.add(box(THREE, 0.2, 0.5, 0.03, cmat(THREE, 0x2c2620, 0.55), plateX, 1.32, 0.17));
  g.add(box(THREE, 0.14, 0.4, 0.035, cmat(THREE, 0xf0e8d4, 0.65), plateX, 1.32, 0.175));
  // 番地プレート（青い小板）
  g.add(box(THREE, 0.24, 0.13, 0.02, cmat(THREE, 0x2a4a7a, 0.4, 0.2),
    gateX - gateW / 2 - 0.14, 1.45, 0.16));
  g.add(box(THREE, 0.19, 0.08, 0.022, cmat(THREE, 0xeef2f6, 0.5),
    gateX - gateW / 2 - 0.14, 1.45, 0.162));
  const mailbox = box(THREE, 0.34, 0.4, 0.16,
    tmat(THREE, tex, 'rustyMetal', 1, 1, { roughness: 0.55, metalness: 0.45 }),
    plateX + 0.05, 0.85, 0.2);
  g.add(mailbox);
  g.add(box(THREE, 0.26, 0.03, 0.02, cmat(THREE, 0x2e3033, 0.6), plateX + 0.05, 0.98, 0.29));
  g.add(box(THREE, 0.09, 0.15, 0.05, cmat(THREE, 0xd8d4c8, 0.6), plateX - 0.02, 1.08, 0.18));
  return g;
}

/* ================= 庭小物 ================= */
function foliageCluster(THREE, tex, rng, size, tint) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    map: cloneTex(THREE, tex.foliage, 1, 1), transparent: true, alphaTest: 0.42,
    side: THREE.DoubleSide, roughness: 0.95, color: tint });
  for (let i = 0; i < 3; i++) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size * 0.82), mat);
    p.rotation.y = i * Math.PI / 3 + rng() * 0.5;
    p.rotation.z = (rng() - 0.5) * 0.25;
    p.castShadow = true;
    g.add(p);
  }
  return g;
}

function makePot(THREE, tex, rng, scale = 1) {
  const g = new THREE.Group();
  const terra = rng() < 0.6;
  const potMat = terra
    ? cmat(THREE, 0xa85f3e, 0.85)
    : cmat(THREE, [0x4a5a68, 0x6a7a5a, 0x8a8078][(rng() * 3) | 0], 0.7);
  const pot = cyl(THREE, 0.21 * scale, 0.15 * scale, 0.34 * scale, potMat, 0, 0.17 * scale, 0, 14);
  g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.205 * scale, 0.028 * scale, 8, 20), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.34 * scale;
  rim.castShadow = true;
  g.add(rim);
  g.add(cyl(THREE, 0.19 * scale, 0.19 * scale, 0.03, cmat(THREE, 0x3a2e22, 1), 0, 0.33 * scale, 0, 14));
  // 葉
  const tint = new THREE.Color().setHSL(0.29 + rng() * 0.06, 0.42, 0.32 + rng() * 0.14);
  const leaf = foliageCluster(THREE, tex, rng, 0.62 * scale, tint);
  leaf.position.y = 0.62 * scale;
  g.add(leaf);
  if (rng() < 0.4) { // 小花
    for (let i = 0; i < 6; i++) {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 6),
        cmat(THREE, [0xe88aa8, 0xf2e2a0, 0xe8e8f0][(rng() * 3) | 0], 0.8));
      const a = rng() * Math.PI * 2;
      f.position.set(Math.cos(a) * 0.2 * scale, (0.55 + rng() * 0.3) * scale, Math.sin(a) * 0.2 * scale);
      g.add(f);
    }
  }
  return g;
}

function makeBicycle(THREE, tex, rng) {
  const g = new THREE.Group();
  const frameMat = cmat(THREE, [0x7a3a3a, 0x3a4a6a, 0x4a5a4a, 0x8a8a8a][(rng() * 4) | 0], 0.35, 0.7);
  const tireMat = cmat(THREE, 0x22242a, 0.9);
  const spokeMat = cmat(THREE, 0xb8bcc0, 0.4, 0.8);
  const wheel = (x) => {
    const w = new THREE.Group();
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.028, 10, 36), tireMat);
    tire.castShadow = true;
    w.add(tire);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.012, 8, 36), spokeMat);
    w.add(rim);
    for (let i = 0; i < 6; i++) {
      const s = cyl(THREE, 0.004, 0.004, 0.62, spokeMat, 0, 0, 0, 4);
      s.rotation.z = i * Math.PI / 6;
      s.castShadow = false;
      w.add(s);
    }
    // 泥除け
    const fender = new THREE.Mesh(
      new THREE.TorusGeometry(0.375, 0.02, 6, 24, Math.PI * 0.85), frameMat);
    fender.rotation.z = Math.PI * 0.08;
    w.add(fender);
    w.position.set(x, 0.35, 0);
    return w;
  };
  g.add(wheel(-0.52));
  g.add(wheel(0.52));
  const rear = V3(THREE, -0.52, 0.35, 0), front = V3(THREE, 0.52, 0.35, 0);
  const bb = V3(THREE, -0.05, 0.32, 0), seat = V3(THREE, -0.22, 0.92, 0);
  const head = V3(THREE, 0.42, 0.88, 0);
  g.add(tube(THREE, rear, bb, 0.02, frameMat));
  g.add(tube(THREE, rear, seat, 0.018, frameMat));
  g.add(tube(THREE, bb, seat, 0.024, frameMat));
  g.add(tube(THREE, bb, head, 0.026, frameMat));       // ダウンチューブ
  g.add(tube(THREE, seat, head, 0.024, frameMat));     // トップチューブ
  g.add(tube(THREE, head, front, 0.02, frameMat));     // フォーク
  g.add(tube(THREE, head, V3(THREE, 0.38, 1.02, 0), 0.018, spokeMat));
  // ハンドル
  const hb = cyl(THREE, 0.014, 0.014, 0.44, spokeMat, 0.37, 1.04, 0, 8);
  hb.rotation.x = Math.PI / 2;
  g.add(hb);
  for (const sz of [-1, 1])
    g.add(tube(THREE, V3(THREE, 0.37, 1.04, sz * 0.2), V3(THREE, 0.3, 1.03, sz * 0.24),
      0.016, tireMat));
  // サドル
  const saddle = box(THREE, 0.26, 0.06, 0.17, cmat(THREE, 0x4a3428, 0.8), -0.24, 0.96, 0);
  saddle.rotation.z = -0.06;
  g.add(saddle);
  // ペダル・チェーンカバー
  g.add(cyl(THREE, 0.09, 0.09, 0.03, spokeMat, -0.05, 0.32, 0.05, 16)).children;
  const crank = g.children[g.children.length - 1];
  crank.rotation.x = Math.PI / 2;
  g.add(box(THREE, 0.42, 0.13, 0.02, frameMat, -0.28, 0.34, 0.045));
  // 前かご
  const basket = new THREE.Group();
  const wireMat = cmat(THREE, 0x6a6e72, 0.45, 0.6);
  basket.add(box(THREE, 0.34, 0.03, 0.26, wireMat, 0, 0, 0));
  for (let i = 0; i < 5; i++) {
    basket.add(box(THREE, 0.015, 0.26, 0.015, wireMat, -0.16 + i * 0.08, 0.13, 0.125, false, false));
    basket.add(box(THREE, 0.015, 0.26, 0.015, wireMat, -0.16 + i * 0.08, 0.13, -0.125, false, false));
  }
  basket.add(box(THREE, 0.36, 0.03, 0.28, wireMat, 0, 0.27, 0));
  basket.position.set(0.55, 0.72, 0);
  g.add(basket);
  // 後ろ荷台＋スタンド
  g.add(box(THREE, 0.34, 0.025, 0.2, wireMat, -0.5, 0.78, 0));
  g.add(tube(THREE, V3(THREE, -0.42, 0.35, 0.04), V3(THREE, -0.55, 0.02, 0.16), 0.014, spokeMat));
  g.rotation.z = 0.045; // スタンドで少し傾く
  return g;
}

export function buildGardenProps(THREE, tex, seed = 1) {
  const rng = mulberry32(seed * 31 + 7);
  const g = new THREE.Group();

  // 植木鉢の列
  const nPot = 3 + ((rng() * 3) | 0);
  for (let i = 0; i < nPot; i++) {
    const pot = makePot(THREE, tex, rng, 0.75 + rng() * 0.6);
    pot.position.set(-1.1 + i * 0.52 + (rng() - 0.5) * 0.15, 0, (rng() - 0.5) * 0.3);
    g.add(pot);
  }
  // 植え込み（玉仕立て風の茂み）
  for (let i = 0; i < 3; i++) {
    const tint = new THREE.Color().setHSL(0.3 + rng() * 0.05, 0.45, 0.26 + rng() * 0.1);
    const bush = foliageCluster(THREE, tex, rng, 1.05 + rng() * 0.5, tint);
    bush.position.set(1.15 + i * 0.72, 0.48 + rng() * 0.15, -0.25 + (rng() - 0.5) * 0.3);
    g.add(bush);
    g.add(cyl(THREE, 0.035, 0.05, 0.4, cmat(THREE, 0x4a3a2c, 0.95),
      bush.position.x, 0.2, bush.position.z, 7));
  }
  // 自転車
  if (rng() < 0.85) {
    const bike = makeBicycle(THREE, tex, rng);
    bike.position.set(-0.35 + (rng() - 0.5), 0, 0.95);
    bike.rotation.y = (rng() - 0.5) * 0.5;
    g.add(bike);
  }
  // ゴミ箱（ポリバケツ2個）
  for (let i = 0; i < 2; i++) {
    const binMat = cmat(THREE, [0x5a6a72, 0x7a7a6a][i % 2], 0.65);
    const bin = cyl(THREE, 0.21, 0.17, 0.52, binMat, 1.75 + i * 0.48, 0.26, 0.62, 14);
    g.add(bin);
    g.add(cyl(THREE, 0.23, 0.23, 0.06, binMat, 1.75 + i * 0.48, 0.55, 0.62, 14));
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.014, 6, 18, Math.PI), binMat);
    handle.position.set(1.75 + i * 0.48, 0.58, 0.62);
    g.add(handle);
  }
  // 傘立て＋傘
  const stand = cyl(THREE, 0.14, 0.12, 0.48,
    tmat(THREE, tex, 'rustyMetal', 1, 1, { roughness: 0.6, metalness: 0.4 }), -1.75, 0.24, 0.55, 14);
  g.add(stand);
  for (let i = 0; i < 2; i++) {
    const um = new THREE.Group();
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.72, 10),
      cmat(THREE, [0x8a3a4a, 0x3a4a6a][i], 0.55));
    canopy.position.y = 0.36;
    canopy.castShadow = true;
    um.add(canopy);
    um.add(cyl(THREE, 0.01, 0.01, 0.85, cmat(THREE, 0x8a8e92, 0.4, 0.7), 0, 0.42, 0, 6));
    um.position.set(-1.78 + i * 0.09, 0.3, 0.55 + (rng() - 0.5) * 0.06);
    um.rotation.z = (rng() - 0.5) * 0.22;
    g.add(um);
  }
  // 段ボール箱（濡れて少しへたれた）
  const cardMat = cmat(THREE, 0xa8845c, 0.95);
  const card1 = box(THREE, 0.52, 0.4, 0.42, cardMat, 0.85, 0.2, 1.0);
  card1.rotation.y = 0.24;
  g.add(card1);
  const card2 = box(THREE, 0.42, 0.32, 0.36, cmat(THREE, 0x9a7a54, 0.95), 0.8, 0.56, 0.98);
  card2.rotation.y = -0.12;
  card2.rotation.z = 0.03;
  g.add(card2);
  g.add(box(THREE, 0.53, 0.02, 0.09, cmat(THREE, 0xc8b898, 0.9), 0.85, 0.405, 1.0)).children;
  g.children[g.children.length - 1].rotation.y = 0.24;
  // 水道・蛇口＋ホース
  g.add(box(THREE, 0.16, 0.55, 0.16, tmat(THREE, tex, 'concrete', 0.5, 1, { roughness: 0.9 }),
    -1.35, 0.28, -0.35));
  g.add(tube(THREE, V3(THREE, -1.35, 0.52, -0.35), V3(THREE, -1.35, 0.52, -0.18),
    0.022, cmat(THREE, 0xb8bcc0, 0.35, 0.8)));
  const hose = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.028, 8, 28),
    cmat(THREE, 0x3a6a4a, 0.7));
  hose.rotation.x = Math.PI / 2 - 0.25;
  hose.position.set(-1.05, 0.1, -0.15);
  hose.castShadow = true;
  g.add(hose);
  // 砂利の小道パッチ
  const gravel = new THREE.Mesh(new THREE.CircleGeometry(1.15, 20),
    tmat(THREE, tex, 'gravel', 3, 3, { roughness: 0.55 }));
  gravel.rotation.x = -Math.PI / 2;
  gravel.position.set(0.2, 0.012, 0.35);
  gravel.receiveShadow = true;
  g.add(gravel);
  return g;
}

/* ================= 庭木 ================= */
export function buildTree(THREE, tex, opts = {}) {
  const { kind = 'broadleaf', height = 6.5, seed = 1 } = opts;
  const rng = mulberry32(seed * 6151 + (kind === 'pine' ? 17 : 29));
  const g = new THREE.Group();
  const barkMat = tmat(THREE, tex, 'woodPlank', 1, 3, { color: 0x5e4a38, roughness: 0.98 });
  const lean = (rng() - 0.5) * 0.14;
  const leanDir = rng() * Math.PI * 2;

  // 曲がった幹（セグメント連結）
  const pts = [V3(THREE, 0, 0, 0)];
  let p = V3(THREE, 0, 0, 0);
  const trunkH = height * (kind === 'pine' ? 0.72 : 0.55);
  const nSeg = 5;
  for (let i = 1; i <= nSeg; i++) {
    const t = i / nSeg;
    p = V3(THREE,
      Math.cos(leanDir) * lean * trunkH * t * t + Math.sin(t * 4 + seed) * 0.09,
      trunkH * t,
      Math.sin(leanDir) * lean * trunkH * t * t + Math.cos(t * 3.4 + seed) * 0.09);
    pts.push(p.clone());
  }
  for (let i = 0; i < nSeg; i++) {
    const r0 = 0.30 * (1 - i / nSeg * 0.62) * (height / 6.5);
    const r1 = 0.30 * (1 - (i + 1) / nSeg * 0.62) * (height / 6.5);
    const seg = tube(THREE, pts[i], pts[i + 1], (r0 + r1) / 2, barkMat, 9);
    g.add(seg);
  }
  // 根張り
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + rng();
    g.add(tube(THREE, V3(THREE, 0, 0.32, 0),
      V3(THREE, Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55), 0.07, barkMat, 7));
  }

  const clusterAt = (pos, size, flat) => {
    const tint = kind === 'pine'
      ? new THREE.Color().setHSL(0.33 + rng() * 0.03, 0.4, 0.2 + rng() * 0.08)
      : new THREE.Color().setHSL(0.27 + rng() * 0.07, 0.45, 0.27 + rng() * 0.13);
    const c = foliageCluster(THREE, tex, rng, size, tint);
    c.position.copy(pos);
    if (flat) c.scale.y = 0.45;
    g.add(c);
  };

  if (kind === 'pine') {
    // 段々に張り出す枝＋平たい葉層（路地へせり出す）
    const nBranch = 7;
    for (let i = 0; i < nBranch; i++) {
      const t = 0.45 + (i / nBranch) * 0.55;
      const base = pts[Math.min(nSeg, Math.floor(t * nSeg))].clone();
      base.y = trunkH * t;
      const a = rng() * Math.PI * 2;
      const len = (2.6 - t * 1.5) * (height / 6.5) * (0.8 + rng() * 0.45);
      const mid = base.clone().add(V3(THREE, Math.cos(a) * len * 0.55, len * 0.16, Math.sin(a) * len * 0.55));
      const end = base.clone().add(V3(THREE, Math.cos(a) * len, len * 0.3, Math.sin(a) * len));
      g.add(tube(THREE, base, mid, 0.075, barkMat, 7));
      g.add(tube(THREE, mid, end, 0.045, barkMat, 7));
      clusterAt(end, 1.7 + rng() * 0.7, true);
      clusterAt(mid.clone().add(V3(THREE, 0, 0.22, 0)), 1.25 + rng() * 0.5, true);
    }
    clusterAt(pts[nSeg].clone().add(V3(THREE, 0, height * 0.16, 0)), 1.9, true);
  } else {
    // 広葉樹: 枝分かれ＋球状の樹冠を多層に
    const crownC = pts[nSeg].clone().add(V3(THREE, 0, height * 0.24, 0));
    const nBranch = 6;
    for (let i = 0; i < nBranch; i++) {
      const a = i / nBranch * Math.PI * 2 + rng() * 0.7;
      const base = pts[nSeg - 1].clone();
      const end = crownC.clone().add(V3(THREE,
        Math.cos(a) * height * 0.3, (rng() - 0.35) * height * 0.22, Math.sin(a) * height * 0.3));
      const mid = base.clone().lerp(end, 0.5).add(V3(THREE, 0, 0.3, 0));
      g.add(tube(THREE, base, mid, 0.09, barkMat, 7));
      g.add(tube(THREE, mid, end, 0.05, barkMat, 7));
      clusterAt(end, height * (0.34 + rng() * 0.14), false);
      clusterAt(mid.clone().lerp(end, 0.55).add(V3(THREE, 0, 0.35, 0)),
        height * (0.28 + rng() * 0.1), false);
    }
    clusterAt(crownC.clone().add(V3(THREE, 0, height * 0.14, 0)), height * 0.46, false);
    clusterAt(crownC, height * 0.52, false);
  }
  return g;
}
