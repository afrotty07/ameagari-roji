// props.js — 雨上がりの路地: 電柱・電線・街灯・車両・標識類のプロップモジュール
// 単位: メートル / 路地は -Z 方向 / THREE と tex は引数で受け取る

// ---------- 決定的乱数 ----------
function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// テクスチャが無い場合に備えた安全な参照
function tx(tex, key) { return tex && tex[key] ? tex[key] : null; }

// 繰り返し用にテクスチャを複製して repeat を設定（元を汚さない）
function rep(THREE, tex, key, rx, ry) {
  const t = tx(tex, key);
  if (!t) return null;
  if (rx === 1 && ry === 1) return t;
  const c = t.clone();
  c.wrapS = c.wrapT = THREE.RepeatWrapping;
  c.repeat.set(rx, ry);
  c.needsUpdate = true;
  return c;
}

// 共通マテリアル生成ヘルパー
function std(THREE, o) { return new THREE.MeshStandardMaterial(o); }

function mesh(THREE, geo, mat, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}

function box(THREE, w, h, d, mat, x, y, z) {
  return mesh(THREE, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
}
function cyl(THREE, rTop, rBot, h, seg, mat, x, y, z) {
  return mesh(THREE, new THREE.CylinderGeometry(rTop, rBot, h, seg), mat, x, y, z);
}

// 角丸ボックス（車体用）: BoxGeometry の頂点を押し出して丸める簡易版
function roundedBoxGeo(THREE, w, h, d, r, seg = 3) {
  const geo = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2);
  const pos = geo.attributes.position;
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const cx = Math.max(-hx, Math.min(hx, v.x));
    const cy = Math.max(-hy, Math.min(hy, v.y));
    const cz = Math.max(-hz, Math.min(hz, v.z));
    const dx = v.x - cx, dy = v.y - cy, dz = v.z - cz;
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-6) {
      const s = r / len;
      pos.setXYZ(i, cx + dx * s, cy + dy * s, cz + dz * s);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

// ============================================================
// 1. コンクリート電柱
// ============================================================
export function buildUtilityPole(THREE, tex, opts = {}) {
  const height = opts.height ?? 11;
  const rng = mulberry32(opts.seed ?? 7);
  const g = new THREE.Group();
  g.name = 'utilityPole';

  const concreteMat = std(THREE, {
    map: rep(THREE, tex, 'concrete', 2, 6),
    color: 0xb8b4ac, roughness: 0.92, metalness: 0.0,
  });
  const steelMat = std(THREE, { color: 0x5a5e60, roughness: 0.55, metalness: 0.85 });
  const darkSteel = std(THREE, { color: 0x3c3f42, roughness: 0.6, metalness: 0.8 });
  const porcelainMat = std(THREE, { color: 0xe8e4da, roughness: 0.25, metalness: 0.0 });
  const rustMat = std(THREE, {
    map: tx(tex, 'rustyMetal'), color: 0x9a7a62, roughness: 0.8, metalness: 0.45,
  });

  // --- 柱本体（テーパー、埋設分を少し下へ） ---
  const buried = 1.6;
  const poleH = height + buried;
  const rBase = 0.19, rTop = 0.11;
  const pole = cyl(THREE, rTop, rBase, poleH, 18, concreteMat, 0, height - poleH / 2, 0);
  g.add(pole);
  // 柱頭キャップ
  g.add(cyl(THREE, rTop * 0.92, rTop * 1.02, 0.07, 18, darkSteel, 0, height + 0.02, 0));
  // 根巻きコンクリート
  g.add(cyl(THREE, 0.34, 0.42, 0.28, 18, concreteMat, 0, 0.1, 0));

  const anchors = [];

  // --- 腕金（クロスアーム）2〜3段＋碍子 ---
  const armLevels = [
    { y: height - 0.55, len: 2.4, pins: [-1.05, -0.38, 0.38, 1.05] },  // 高圧3線+予備
    { y: height - 1.45, len: 1.9, pins: [-0.82, -0.3, 0.3, 0.82] },   // 低圧
  ];
  if (rng() > 0.45) {
    armLevels.push({ y: height - 2.3, len: 1.5, pins: [-0.62, 0.0, 0.62] }); // 通信線
  }
  const armYaw = (rng() - 0.5) * 0.06;

  for (const lvl of armLevels) {
    const arm = new THREE.Group();
    arm.position.y = lvl.y;
    arm.rotation.y = armYaw;
    // 腕金本体（等辺山形鋼風に2枚）
    arm.add(box(THREE, lvl.len, 0.075, 0.075, steelMat, 0, 0, 0));
    arm.add(box(THREE, lvl.len, 0.02, 0.11, steelMat, 0, -0.045, 0));
    // 柱への抱き金具
    const rAtY = rBase + (rTop - rBase) * ((lvl.y + buried) / poleH);
    arm.add(cyl(THREE, rAtY + 0.015, rAtY + 0.015, 0.1, 18, darkSteel, 0, 0, 0));
    // 斜め支え（両側）
    for (const s of [-1, 1]) {
      const braceLen = Math.hypot(lvl.len * 0.36, 0.55);
      const brace = box(THREE, braceLen, 0.035, 0.035, steelMat,
        s * lvl.len * 0.18, -0.28, 0);
      brace.rotation.z = s * Math.atan2(0.55, lvl.len * 0.36);
      arm.add(brace);
    }
    // 碍子ピン＋碍子（傘状に重ねた小円柱）
    for (const px of lvl.pins) {
      arm.add(cyl(THREE, 0.014, 0.014, 0.12, 8, darkSteel, px, 0.09, 0));
      const ins = new THREE.Group();
      ins.position.set(px, 0.15, 0);
      ins.add(cyl(THREE, 0.032, 0.045, 0.045, 12, porcelainMat, 0, 0.0, 0));
      ins.add(cyl(THREE, 0.045, 0.032, 0.04, 12, porcelainMat, 0, 0.045, 0));
      ins.add(cyl(THREE, 0.026, 0.038, 0.04, 12, porcelainMat, 0, 0.085, 0));
      ins.add(mesh(THREE, new THREE.SphereGeometry(0.026, 12, 8), porcelainMat, 0, 0.11, 0));
      arm.add(ins);
      // アンカー（腕金の向きを反映したローカル座標）
      const local = new THREE.Vector3(px, lvl.y + 0.3, 0);
      local.applyAxisAngle(new THREE.Vector3(0, 1, 0), armYaw);
      anchors.push(local);
    }
    g.add(arm);
  }

  // --- 変圧器（柱上トランス） ---
  if (rng() > 0.25) {
    const tr = new THREE.Group();
    const ty = height - 3.1;
    tr.position.set(0.52, ty, 0.1);
    tr.rotation.y = armYaw + (rng() - 0.5) * 0.2;
    const tankMat = std(THREE, {
      map: tx(tex, 'rustyMetal'), color: 0x8b9094, roughness: 0.5, metalness: 0.75,
    });
    // タンク本体
    tr.add(cyl(THREE, 0.34, 0.34, 0.95, 24, tankMat, 0, 0, 0));
    tr.add(cyl(THREE, 0.36, 0.35, 0.07, 24, darkSteel, 0, 0.51, 0));   // 蓋
    tr.add(cyl(THREE, 0.3, 0.34, 0.1, 24, tankMat, 0, -0.52, 0));      // 底
    // 放熱フィン（縦板を放射状に）
    const finGeo = new THREE.BoxGeometry(0.02, 0.78, 0.13);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const fin = mesh(THREE, finGeo, tankMat, Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38);
      fin.rotation.y = -a;
      tr.add(fin);
    }
    // ブッシング（碍子3本）
    for (let i = -1; i <= 1; i++) {
      const b = new THREE.Group();
      b.position.set(i * 0.18, 0.55, 0);
      b.add(cyl(THREE, 0.03, 0.05, 0.16, 10, porcelainMat, 0, 0.08, 0));
      b.add(cyl(THREE, 0.05, 0.035, 0.05, 10, porcelainMat, 0, 0.1, 0));
      b.add(cyl(THREE, 0.012, 0.012, 0.09, 8, steelMat, 0, 0.2, 0));
      tr.add(b);
    }
    // 取付腕（柱へ渡す2本のレール）
    for (const dy of [-0.38, 0.38]) {
      tr.add(box(THREE, 0.62, 0.06, 0.06, steelMat, -0.42, dy, 0.14));
      tr.add(box(THREE, 0.62, 0.06, 0.06, steelMat, -0.42, dy, -0.14));
    }
    g.add(tr);
  }

  // --- 支線ワイヤー（斜めに地面へ）＋支線ガード ---
  if (rng() > 0.35) {
    const dir = rng() > 0.5 ? 1 : -1;
    const top = new THREE.Vector3(0, height - 1.1, 0);
    const foot = new THREE.Vector3(dir * (2.6 + rng() * 0.8), 0.05, (rng() - 0.5) * 1.2);
    const len = top.distanceTo(foot);
    const wire = cyl(THREE, 0.011, 0.011, len, 6, darkSteel, 0, 0, 0);
    wire.position.copy(top).add(foot).multiplyScalar(0.5);
    wire.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      foot.clone().sub(top).normalize());
    g.add(wire);
    // 黄黒の支線ガード（下部）
    const guardMat = std(THREE, { color: 0xd8a820, roughness: 0.6, metalness: 0.2 });
    const gTop = top.clone().lerp(foot, 0.78);
    const guard = cyl(THREE, 0.028, 0.028, 1.7, 10, guardMat, 0, 0, 0);
    guard.position.copy(gTop).lerp(foot, 0.5);
    guard.quaternion.copy(wire.quaternion);
    g.add(guard);
    // アンカーブロック
    g.add(box(THREE, 0.4, 0.18, 0.4, concreteMat, foot.x, 0.06, foot.z));
  }

  // --- 足場ボルト（昇降用ステップ） ---
  for (let y = 2.6; y < height - 2.6; y += 0.45) {
    const rAtY = rBase + (rTop - rBase) * ((y + buried) / poleH);
    const step = cyl(THREE, 0.013, 0.013, 0.24, 8, darkSteel, 0, y, rAtY + 0.09);
    step.rotation.x = Math.PI / 2;
    g.add(step);
    const tip = cyl(THREE, 0.013, 0.013, 0.07, 8, darkSteel, 0, y + 0.03, rAtY + 0.2);
    g.add(tip);
  }

  // --- 標識プレート（番号札・注意札） ---
  const plateMat = std(THREE, { color: 0xe6e2d4, roughness: 0.45, metalness: 0.3 });
  const plate = box(THREE, 0.16, 0.42, 0.015, plateMat, 0, 2.05, rBase + 0.005);
  g.add(plate);
  const stripeMat = std(THREE, { color: 0xc03028, roughness: 0.5 });
  g.add(box(THREE, 0.16, 0.07, 0.017, stripeMat, 0, 2.2, rBase + 0.006));
  // 巻き付け反射テープ
  const tapeMat = std(THREE, {
    color: 0xd8d4c8, roughness: 0.35, emissive: 0x22221c, emissiveIntensity: 0.4,
  });
  g.add(cyl(THREE, rBase + 0.004, rBase + 0.006, 0.22, 18, tapeMat, 0, 1.15, 0));

  // --- 引き込み線の接続点（低めの位置にも数点） ---
  const dropY = height - 2.9;
  for (const px of [-0.45, 0.45]) {
    anchors.push(new THREE.Vector3(px, dropY, 0.12));
  }

  g.userData.anchors = anchors;
  g.userData.height = height;
  return g;
}

// ============================================================
// 2. 電線（たるみ付きチューブ）
// ============================================================
export function buildWires(THREE, pointsA, pointsB, opts = {}) {
  const g = new THREE.Group();
  g.name = 'wires';
  const sagBase = opts.sag ?? null; // null なら距離比例
  const radius = opts.radius ?? 0.014;
  const mat = std(THREE, { color: 0x14161a, roughness: 0.85, metalness: 0.15 });
  const n = Math.min(pointsA.length, pointsB.length);

  for (let i = 0; i < n; i++) {
    const a = pointsA[i], b = pointsB[i];
    const dist = a.distanceTo(b);
    if (dist < 0.05) continue;
    const sag = sagBase !== null ? sagBase : Math.min(1.1, dist * 0.035 + 0.08);
    // 懸垂曲線を二次ベジェで近似（中点を sag だけ下げる）
    const mid = a.clone().add(b).multiplyScalar(0.5);
    mid.y -= sag * 2; // ベジェ中点は制御点の半分までしか下がらない
    const curve = new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
    const segs = Math.max(10, Math.min(40, Math.round(dist * 2.2)));
    const geo = new THREE.TubeGeometry(curve, segs, radius, 5, false);
    const wire = new THREE.Mesh(geo, mat);
    wire.castShadow = true;
    wire.receiveShadow = false;
    g.add(wire);
  }
  return g;
}

// ============================================================
// 3. レトロな街灯
// ============================================================
export function buildStreetLamp(THREE, tex, opts = {}) {
  const rng = mulberry32(opts.seed ?? 3);
  const g = new THREE.Group();
  g.name = 'streetLamp';
  const H = 4.5;

  const ironMat = std(THREE, {
    map: tx(tex, 'rustyMetal'), color: 0x3a4148, roughness: 0.55, metalness: 0.8,
  });
  const concreteMat = std(THREE, {
    map: rep(THREE, tex, 'concrete', 1, 1), color: 0xaaa69c, roughness: 0.95,
  });

  // 基礎
  g.add(cyl(THREE, 0.3, 0.38, 0.32, 16, concreteMat, 0, 0.16, 0));
  // 柱（テーパー＋装飾リング）
  g.add(cyl(THREE, 0.055, 0.095, H - 0.55, 14, ironMat, 0, (H - 0.55) / 2 + 0.25, 0));
  for (const [ry, rr] of [[0.55, 0.115], [1.15, 0.09], [H - 1.15, 0.075]]) {
    g.add(cyl(THREE, rr, rr, 0.07, 14, ironMat, 0, ry, 0));
  }
  // 点検口
  g.add(box(THREE, 0.13, 0.34, 0.02, ironMat, 0, 0.85, 0.085));

  // アーム（路地側 +X へ湾曲）
  const armCurve = new THREE.CubicBezierCurve3(
    new THREE.Vector3(0, H - 0.62, 0),
    new THREE.Vector3(0.06, H - 0.28, 0),
    new THREE.Vector3(0.62, H - 0.18, 0),
    new THREE.Vector3(0.92, H - 0.34, 0));
  const arm = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 16, 0.035, 10), ironMat);
  arm.castShadow = true;
  g.add(arm);

  const lampX = 0.92, lampY = H - 0.34;
  // 吊り下げ金具
  g.add(cyl(THREE, 0.018, 0.018, 0.16, 8, ironMat, lampX, lampY - 0.06, 0));
  // 笠（ホーロー傘: 外は深緑、内は白）
  const shadeOut = std(THREE, {
    color: 0x24443c, roughness: 0.4, metalness: 0.55, side: THREE.DoubleSide,
  });
  const shade = mesh(THREE,
    new THREE.CylinderGeometry(0.07, 0.34, 0.22, 24, 1, true),
    shadeOut, lampX, lampY - 0.2, 0);
  g.add(shade);
  const shadeRim = mesh(THREE, new THREE.TorusGeometry(0.34, 0.014, 8, 28), ironMat,
    lampX, lampY - 0.31, 0);
  shadeRim.rotation.x = Math.PI / 2;
  g.add(shadeRim);
  g.add(mesh(THREE, new THREE.SphereGeometry(0.045, 12, 8), ironMat, lampX, lampY - 0.07, 0));

  // 発光球（ブルームが乗る強さ）＋ガラスカバー
  const warm = 0xffb45e;
  const bulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff2d8, emissive: warm, emissiveIntensity: 5.2, roughness: 0.4,
  });
  const bulb = mesh(THREE, new THREE.SphereGeometry(0.105, 20, 14), bulbMat,
    lampX, lampY - 0.38, 0, false, false);
  bulb.scale.y = 1.18;
  g.add(bulb);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe9c4, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.28,
    emissive: warm, emissiveIntensity: 0.55,
  });
  const cover = mesh(THREE, new THREE.SphereGeometry(0.145, 20, 14), glassMat,
    lampX, lampY - 0.4, 0, false, false);
  cover.scale.y = 1.22;
  g.add(cover);
  // ガード格子（縦ワイヤー）
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bar = cyl(THREE, 0.006, 0.006, 0.34, 6, ironMat,
      lampX + Math.cos(a) * 0.155, lampY - 0.42, Math.sin(a) * 0.155);
    g.add(bar);
  }
  const guardRing = mesh(THREE, new THREE.TorusGeometry(0.155, 0.007, 6, 24), ironMat,
    lampX, lampY - 0.57, 0);
  guardRing.rotation.x = Math.PI / 2;
  g.add(guardRing);

  // 小さな町名プレート
  const plateMat = std(THREE, { color: 0x2c4a72, roughness: 0.45, metalness: 0.3 });
  const plate = box(THREE, 0.3, 0.11, 0.015, plateMat, 0, 2.35, 0.075);
  plate.rotation.y = (rng() - 0.5) * 0.1;
  g.add(plate);

  g.userData.lampPos = new THREE.Vector3(lampX, lampY - 0.38, 0);
  g.userData.height = H;
  return g;
}

// ============================================================
// 4. 車（軽自動車風・正面 +Z）
// ============================================================
export function buildCar(THREE, tex, opts = {}) {
  const g = new THREE.Group();
  g.name = 'car';
  const bodyColor = opts.color ?? 0xd8d5cc;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor, roughness: 0.32, metalness: 0.15,
    clearcoat: 0.7, clearcoatRoughness: 0.25, envMapIntensity: 1.1,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x1a2733, roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6,
    clearcoat: 1.0, clearcoatRoughness: 0.06,
  });
  const blackMat = std(THREE, { color: 0x17181a, roughness: 0.85 });
  const trimMat = std(THREE, { color: 0x2a2c2e, roughness: 0.6, metalness: 0.3 });
  const chromeMat = std(THREE, { color: 0xc9ced2, roughness: 0.18, metalness: 1.0 });

  // 寸法: 軽自動車 全長3.4 / 全幅1.48 / 全高1.62
  const L = 3.4, W = 1.48;

  // --- 下部ボディ ---
  const lower = mesh(THREE, roundedBoxGeo(THREE, W, 0.72, L, 0.13), paintMat, 0, 0.55, 0);
  g.add(lower);
  // ボンネット上面の傾斜を出すくさび
  const hood = mesh(THREE, roundedBoxGeo(THREE, W - 0.1, 0.16, 0.85, 0.07), paintMat, 0, 0.88, 1.18);
  hood.rotation.x = 0.1;
  g.add(hood);
  // バンパー前後
  g.add(mesh(THREE, roundedBoxGeo(THREE, W - 0.04, 0.3, 0.22, 0.09), paintMat, 0, 0.38, L / 2 - 0.02));
  g.add(mesh(THREE, roundedBoxGeo(THREE, W - 0.04, 0.3, 0.22, 0.09), paintMat, 0, 0.38, -L / 2 + 0.02));
  // ロッカーパネル（黒い下回り）
  g.add(box(THREE, W - 0.16, 0.2, L - 0.7, blackMat, 0, 0.2, 0));

  // --- キャビン（ガラスハウス＋ピラー＋ルーフ） ---
  const cabin = new THREE.Group();
  const glassHouse = mesh(THREE, roundedBoxGeo(THREE, W - 0.14, 0.62, 1.95, 0.16), glassMat, 0, 1.2, -0.18);
  cabin.add(glassHouse);
  // ルーフ
  cabin.add(mesh(THREE, roundedBoxGeo(THREE, W - 0.2, 0.09, 1.8, 0.045), paintMat, 0, 1.55, -0.2));
  // Aピラー（斜め）/ B・Cピラー
  for (const s of [-1, 1]) {
    const a = box(THREE, 0.07, 0.78, 0.09, paintMat, s * (W / 2 - 0.1), 1.22, 0.72);
    a.rotation.x = -0.52;
    cabin.add(a);
    cabin.add(box(THREE, 0.06, 0.6, 0.08, blackMat, s * (W / 2 - 0.08), 1.2, -0.12));
    const c = box(THREE, 0.08, 0.72, 0.12, paintMat, s * (W / 2 - 0.1), 1.22, -1.08);
    c.rotation.x = 0.34;
    cabin.add(c);
    // ドアの取っ手・モール
    cabin.add(box(THREE, 0.03, 0.035, 0.17, trimMat, s * (W / 2 - 0.005), 0.86, 0.28));
    cabin.add(box(THREE, 0.03, 0.035, 0.17, trimMat, s * (W / 2 - 0.005), 0.86, -0.62));
  }
  // フロントガラス下のカウル＋ワイパー
  cabin.add(box(THREE, W - 0.24, 0.05, 0.22, blackMat, 0, 0.94, 0.82));
  for (const s of [-1, 1]) {
    const wiper = new THREE.Group();
    wiper.position.set(s * 0.34, 0.97, 0.9);
    wiper.rotation.x = -0.52;
    const blade = box(THREE, 0.5, 0.018, 0.03, blackMat, s * 0.1, 0.02, 0.01);
    blade.rotation.z = s * 0.12;
    wiper.add(blade);
    const armW = box(THREE, 0.3, 0.012, 0.02, trimMat, -s * 0.12, 0.0, 0.005);
    armW.rotation.z = s * 0.35;
    wiper.add(armW);
    cabin.add(wiper);
  }
  // リアワイパー
  const rw = box(THREE, 0.42, 0.018, 0.03, blackMat, 0.12, 1.02, -1.17);
  rw.rotation.x = 0.34; rw.rotation.z = 0.15;
  cabin.add(rw);
  g.add(cabin);

  // --- フロントフェイス ---
  // グリル
  g.add(mesh(THREE, roundedBoxGeo(THREE, 0.72, 0.17, 0.06, 0.05), trimMat, 0, 0.66, L / 2 + 0.06));
  for (let i = 0; i < 3; i++) {
    g.add(box(THREE, 0.64, 0.022, 0.02, chromeMat, 0, 0.6 + i * 0.055, L / 2 + 0.095));
  }
  // エンブレム
  const emblem = cyl(THREE, 0.045, 0.045, 0.02, 20, chromeMat, 0, 0.67, L / 2 + 0.1);
  emblem.rotation.x = Math.PI / 2;
  g.add(emblem);
  // 下部インテーク
  g.add(box(THREE, 0.95, 0.13, 0.04, blackMat, 0, 0.34, L / 2 + 0.09));

  // ヘッドライト（レンズ＋内部リフレクター＋発光）
  const headlightPos = [];
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff6e0, emissive: 0xffdf9e, emissiveIntensity: 6.5, roughness: 0.15,
  });
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffd9a0, transparent: true, opacity: 0.1,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  for (const s of [-1, 1]) {
    const hx = s * 0.52, hy = 0.72, hz = L / 2 + 0.04;
    // ハウジング
    const housing = mesh(THREE, roundedBoxGeo(THREE, 0.34, 0.2, 0.14, 0.06), trimMat, hx, hy, hz - 0.05);
    housing.rotation.y = -s * 0.14;
    g.add(housing);
    // レンズ
    const lens = mesh(THREE, roundedBoxGeo(THREE, 0.3, 0.16, 0.05, 0.05), lensMat, hx, hy, hz + 0.02, false, false);
    lens.rotation.y = -s * 0.14;
    g.add(lens);
    // プロジェクター円
    const proj = cyl(THREE, 0.055, 0.055, 0.03, 18,
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe9bb, emissiveIntensity: 9 }),
      hx - s * 0.05, hy, hz + 0.05);
    proj.rotation.x = Math.PI / 2;
    g.add(proj);
    // ウインカー（橙）
    const ind = box(THREE, 0.09, 0.05, 0.03,
      new THREE.MeshStandardMaterial({ color: 0xd87a20, emissive: 0x8a4a08, emissiveIntensity: 0.8 }),
      hx + s * 0.11, hy - 0.02, hz + 0.045);
    g.add(ind);
    // 光の円錐（前方 +Z へ、やや下向き）
    const coneLen = 7.5;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(1.15, coneLen, 24, 1, true), coneMat);
    cone.rotation.x = -Math.PI / 2 - 0.045; // 頂点をライト側へ
    cone.position.set(hx, hy - 0.16, hz + coneLen / 2);
    cone.renderOrder = 5;
    g.add(cone);
    headlightPos.push(new THREE.Vector3(hx, hy, hz + 0.06));
  }

  // テールランプ
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x7a0f14, emissive: 0xd01822, emissiveIntensity: 2.6, roughness: 0.25,
  });
  for (const s of [-1, 1]) {
    const tl = mesh(THREE, roundedBoxGeo(THREE, 0.3, 0.15, 0.05, 0.04), tailMat,
      s * 0.52, 0.78, -L / 2 - 0.03, false, false);
    tl.rotation.y = s * 0.1;
    g.add(tl);
  }
  // ハイマウントストップランプ
  g.add(box(THREE, 0.34, 0.04, 0.03, tailMat, 0, 1.46, -1.12));

  // ナンバープレート（前後・白地に緑帯風）
  const plateMat = std(THREE, { color: 0xf2f0e6, roughness: 0.4 });
  const plateStripe = std(THREE, { color: 0x2e6b46, roughness: 0.5 });
  for (const [pz, ry] of [[L / 2 + 0.1, 0], [-L / 2 - 0.08, Math.PI]]) {
    const p = new THREE.Group();
    p.position.set(0, 0.42, pz);
    p.rotation.y = ry;
    p.add(box(THREE, 0.33, 0.165, 0.015, plateMat, 0, 0, 0));
    p.add(box(THREE, 0.33, 0.045, 0.017, plateStripe, 0, 0.055, 0));
    for (let i = 0; i < 4; i++) {
      p.add(box(THREE, 0.045, 0.07, 0.017, plateStripe, -0.105 + i * 0.07, -0.03, 0));
    }
    g.add(p);
  }

  // ミラー
  for (const s of [-1, 1]) {
    const stalk = box(THREE, 0.12, 0.035, 0.05, paintMat, s * (W / 2 + 0.04), 1.02, 0.66);
    g.add(stalk);
    const mir = mesh(THREE, roundedBoxGeo(THREE, 0.09, 0.15, 0.2, 0.035), paintMat,
      s * (W / 2 + 0.12), 1.05, 0.64);
    g.add(mir);
    const mirGlass = box(THREE, 0.015, 0.12, 0.16, chromeMat, s * (W / 2 + 0.12), 1.05, 0.535);
    g.add(mirGlass);
  }

  // --- タイヤ＋ホイール ---
  const tireMat = std(THREE, { color: 0x131415, roughness: 0.95 });
  const wheelMat = std(THREE, { color: 0xb9bdc0, roughness: 0.3, metalness: 0.9 });
  const tireR = 0.29, tireW = 0.19;
  const wheelPos = [
    [-W / 2 + 0.02, 1.08], [W / 2 - 0.02, 1.08],
    [-W / 2 + 0.02, -1.08], [W / 2 - 0.02, -1.08],
  ];
  for (const [wx, wz] of wheelPos) {
    const wheel = new THREE.Group();
    wheel.position.set(wx, tireR, wz);
    const tire = mesh(THREE, new THREE.CylinderGeometry(tireR, tireR, tireW, 28), tireMat);
    tire.rotation.z = Math.PI / 2;
    wheel.add(tire);
    // サイドウォールの丸み
    const side = mesh(THREE, new THREE.TorusGeometry(tireR - 0.045, 0.05, 10, 28), tireMat);
    side.rotation.y = Math.PI / 2;
    wheel.add(side);
    // ホイールリム＋スポーク
    const rim = mesh(THREE, new THREE.CylinderGeometry(0.165, 0.165, tireW + 0.01, 20), wheelMat);
    rim.rotation.z = Math.PI / 2;
    wheel.add(rim);
    for (let i = 0; i < 5; i++) {
      const spoke = box(THREE, tireW + 0.02, 0.055, 0.26, trimMat, 0, 0, 0);
      spoke.rotation.x = (i / 5) * Math.PI;
      wheel.add(spoke);
    }
    const hub = mesh(THREE, new THREE.CylinderGeometry(0.05, 0.05, tireW + 0.03, 14), wheelMat);
    hub.rotation.z = Math.PI / 2;
    wheel.add(hub);
    g.add(wheel);
    // ホイールアーチ（黒い縁）
    const arch = mesh(THREE, new THREE.TorusGeometry(tireR + 0.055, 0.045, 8, 20, Math.PI), blackMat,
      wx + Math.sign(wx) * 0.06, tireR + 0.02, wz);
    arch.rotation.y = Math.PI / 2;
    g.add(arch);
  }

  // アンテナ（シャークフィン）・排気管
  const fin = mesh(THREE, roundedBoxGeo(THREE, 0.035, 0.09, 0.2, 0.015), paintMat, 0, 1.63, -0.95);
  g.add(fin);
  const muffler = cyl(THREE, 0.035, 0.04, 0.16, 12, chromeMat, -0.45, 0.22, -L / 2 - 0.04);
  muffler.rotation.x = Math.PI / 2;
  g.add(muffler);

  g.userData.headlightPos = headlightPos;
  return g;
}

// ============================================================
// 5. 標識・カーブミラー・自販機・グレーチング
// ============================================================
export function buildSignage(THREE, tex, seed = 5) {
  const rng = mulberry32(seed);
  const steelMat = std(THREE, { color: 0x8a8f93, roughness: 0.45, metalness: 0.85 });
  const darkSteel = std(THREE, { color: 0x3c3f42, roughness: 0.6, metalness: 0.8 });
  const concreteMat = std(THREE, {
    map: rep(THREE, tex, 'concrete', 1, 1), color: 0xaaa69c, roughness: 0.95,
  });

  // ---- 道路標識（止まれ八角形＋徐行の円形を1本に） ----
  const sign = new THREE.Group();
  sign.name = 'roadSign';
  sign.add(cyl(THREE, 0.26, 0.32, 0.24, 14, concreteMat, 0, 0.12, 0));
  sign.add(cyl(THREE, 0.032, 0.04, 2.6, 12, steelMat, 0, 1.42, 0));
  // 止まれ（赤い八角形、白縁）
  const stopMat = std(THREE, {
    color: 0xc2241c, roughness: 0.35, emissive: 0x3a0705, emissiveIntensity: 0.5,
  });
  const whiteMat = std(THREE, { color: 0xf4f2ea, roughness: 0.4 });
  const stopBack = mesh(THREE, new THREE.CylinderGeometry(0.42, 0.42, 0.025, 8), whiteMat, 0, 2.42, 0);
  stopBack.rotation.x = Math.PI / 2;
  stopBack.rotation.y = Math.PI / 8;
  sign.add(stopBack);
  const stopFace = mesh(THREE, new THREE.CylinderGeometry(0.375, 0.375, 0.03, 8), stopMat, 0, 2.42, 0.004);
  stopFace.rotation.x = Math.PI / 2;
  stopFace.rotation.y = Math.PI / 8;
  sign.add(stopFace);
  // 「止まれ」の白帯（文字の代替として3本の横線で雰囲気を出す）
  for (let i = 0; i < 3; i++) {
    sign.add(box(THREE, 0.44 - i * 0.05, 0.075, 0.012, whiteMat, 0, 2.56 - i * 0.15, 0.024));
  }
  // 徐行（青い円形＋白三角）
  const slowMat = std(THREE, {
    color: 0x1c4f9c, roughness: 0.35, emissive: 0x061a38, emissiveIntensity: 0.5,
  });
  const slow = mesh(THREE, new THREE.CylinderGeometry(0.3, 0.3, 0.025, 28), slowMat, 0, 1.68, 0);
  slow.rotation.x = Math.PI / 2;
  sign.add(slow);
  const slowRim = mesh(THREE, new THREE.TorusGeometry(0.3, 0.018, 8, 32), whiteMat, 0, 1.68, 0.014);
  sign.add(slowRim);
  const triShape = new THREE.Shape();
  triShape.moveTo(0, 0.17); triShape.lineTo(0.16, -0.12); triShape.lineTo(-0.16, -0.12);
  triShape.closePath();
  const tri = mesh(THREE, new THREE.ShapeGeometry(triShape), whiteMat, 0, 1.68, 0.02, false, false);
  sign.add(tri);
  // 補助板
  sign.add(box(THREE, 0.52, 0.16, 0.02, whiteMat, 0, 1.22, 0));
  sign.add(box(THREE, 0.4, 0.035, 0.022, darkSteel, 0, 1.25, 0));
  sign.add(box(THREE, 0.32, 0.035, 0.022, darkSteel, 0, 1.17, 0));

  // ---- カーブミラー ----
  const mirror = new THREE.Group();
  mirror.name = 'curveMirror';
  mirror.add(cyl(THREE, 0.24, 0.3, 0.22, 14, concreteMat, 0, 0.11, 0));
  const mPole = cyl(THREE, 0.04, 0.05, 2.9, 12,
    std(THREE, { color: 0xd86a1e, roughness: 0.5, metalness: 0.4 }), 0, 1.56, 0);
  mirror.add(mPole);
  const head = new THREE.Group();
  head.position.set(0, 3.05, 0);
  head.rotation.x = 0.1;
  const frameMat = std(THREE, { color: 0xe06a14, roughness: 0.45, metalness: 0.3 });
  const frame = mesh(THREE, new THREE.CylinderGeometry(0.52, 0.52, 0.07, 36), frameMat, 0, 0, 0);
  frame.rotation.x = Math.PI / 2;
  head.add(frame);
  // 凸面鏡（球面の一部で膨らみを表現、強い環境反射）
  const mirrorMat = new THREE.MeshStandardMaterial({
    color: 0xdfe8ee, roughness: 0.04, metalness: 1.0, envMapIntensity: 1.8,
  });
  const dome = mesh(THREE,
    new THREE.SphereGeometry(1.35, 36, 18, 0, Math.PI * 2, 0, 0.37),
    mirrorMat, 0, 0, -1.28, false, false);
  dome.rotation.x = Math.PI / 2;
  head.add(dome);
  // フード（上部の庇）
  const hoodM = mesh(THREE,
    new THREE.CylinderGeometry(0.56, 0.56, 0.3, 36, 1, true, Math.PI * 0.08, Math.PI * 0.84),
    std(THREE, { color: 0xe06a14, roughness: 0.5, side: THREE.DoubleSide }), 0, 0.02, 0.1);
  hoodM.rotation.x = Math.PI / 2;
  head.add(hoodM);
  mirror.add(head);
  mirror.userData.head = head;

  // ---- 自動販売機 ----
  const vendingMachine = new THREE.Group();
  vendingMachine.name = 'vendingMachine';
  const vmBodyMat = std(THREE, { color: 0xb02a30, roughness: 0.42, metalness: 0.35 });
  const vmDark = std(THREE, { color: 0x1e2022, roughness: 0.7 });
  // 筐体 1.0w x 1.83h x 0.65d、正面 +Z
  vendingMachine.add(mesh(THREE, roundedBoxGeo(THREE, 1.0, 1.83, 0.65, 0.03), vmBodyMat, 0, 0.96, 0));
  vendingMachine.add(box(THREE, 0.92, 0.1, 0.56, vmDark, 0, 0.05, 0)); // 脚部
  // 前面発光パネル（展示窓）
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8ff, emissive: 0xdceeff, emissiveIntensity: 1.9, roughness: 0.3,
  });
  vendingMachine.add(box(THREE, 0.62, 1.06, 0.03, panelMat, -0.14, 1.28, 0.325));
  // 飲料の列（色付き小箱＋缶）
  const drinkColors = [0xd83a2e, 0x2e6fd8, 0x2ea85a, 0xf0a020, 0x7a3ad8, 0xe8e4da, 0x20b8c8, 0xd84a8a];
  for (let row = 0; row < 4; row++) {
    const ry = 0.92 + row * 0.26;
    vendingMachine.add(box(THREE, 0.58, 0.02, 0.02, vmDark, -0.14, ry - 0.09, 0.345));
    for (let col = 0; col < 6; col++) {
      const c = drinkColors[(rng() * drinkColors.length) | 0];
      const canMat = std(THREE, { color: c, roughness: 0.3, metalness: 0.5 });
      const cx = -0.375 + col * 0.095;
      if (rng() > 0.4) {
        vendingMachine.add(cyl(THREE, 0.032, 0.032, 0.14, 12, canMat, cx, ry, 0.345));
      } else {
        vendingMachine.add(box(THREE, 0.06, 0.17, 0.05, canMat, cx, ry + 0.015, 0.345));
      }
      // 値札
      vendingMachine.add(box(THREE, 0.055, 0.028, 0.01, whiteMat, cx, ry - 0.115, 0.35));
    }
  }
  // ガラス面
  const vmGlass = mesh(THREE, new THREE.PlaneGeometry(0.62, 1.06),
    new THREE.MeshPhysicalMaterial({
      color: 0xcfe0ea, roughness: 0.05, transparent: true, opacity: 0.16, envMapIntensity: 1.4,
    }), -0.14, 1.28, 0.385, false, false);
  vendingMachine.add(vmGlass);
  // 右側操作部: 硬貨投入口・ボタン列・返却口
  vendingMachine.add(box(THREE, 0.2, 1.06, 0.02, vmDark, 0.34, 1.28, 0.33));
  vendingMachine.add(box(THREE, 0.1, 0.16, 0.03, steelMat, 0.34, 1.62, 0.345));
  vendingMachine.add(box(THREE, 0.015, 0.07, 0.035, vmDark, 0.34, 1.64, 0.35));
  const btnMat = new THREE.MeshStandardMaterial({
    color: 0xffe9b0, emissive: 0xffc860, emissiveIntensity: 1.4, roughness: 0.4,
  });
  for (let i = 0; i < 5; i++) {
    const b = cyl(THREE, 0.021, 0.021, 0.02, 14, btnMat, 0.34, 1.4 - i * 0.13, 0.35);
    b.rotation.x = Math.PI / 2;
    vendingMachine.add(b);
  }
  vendingMachine.add(box(THREE, 0.13, 0.09, 0.03, vmDark, 0.34, 0.66, 0.345));
  // 取り出し口
  vendingMachine.add(box(THREE, 0.66, 0.3, 0.04, vmDark, -0.1, 0.42, 0.32));
  const flap = box(THREE, 0.58, 0.2, 0.015,
    std(THREE, { color: 0x3a3e42, roughness: 0.35, metalness: 0.4 }), -0.1, 0.44, 0.345);
  flap.rotation.x = 0.12;
  vendingMachine.add(flap);
  // 上部サインパネル（発光）
  const vmSignMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xfff3d8, emissiveIntensity: 2.4, roughness: 0.4,
  });
  vendingMachine.add(box(THREE, 0.92, 0.17, 0.03, vmSignMat, 0, 1.76, 0.325));
  vendingMachine.add(box(THREE, 0.5, 0.07, 0.035,
    std(THREE, { color: 0xb02a30, roughness: 0.5 }), -0.12, 1.76, 0.33));
  // 側面の放熱スリット
  for (let i = 0; i < 6; i++) {
    vendingMachine.add(box(THREE, 0.015, 0.02, 0.4, vmDark, 0.5, 0.35 + i * 0.06, 0));
  }
  vendingMachine.userData.panelPos = new THREE.Vector3(-0.14, 1.28, 0.42);

  // ---- 側溝グレーチング蓋（数枚セット） ----
  const grate = new THREE.Group();
  grate.name = 'grate';
  const grateMat = std(THREE, {
    map: tx(tex, 'rustyMetal'), color: 0x4a4d4f, roughness: 0.55, metalness: 0.8,
  });
  const frameMatG = std(THREE, { color: 0x5c5f61, roughness: 0.6, metalness: 0.7 });
  for (let p = 0; p < 3; p++) {
    const plate = new THREE.Group();
    plate.position.set(0, 0, p * 0.62);
    // 外枠
    plate.add(box(THREE, 0.5, 0.035, 0.05, frameMatG, 0, 0.018, -0.275));
    plate.add(box(THREE, 0.5, 0.035, 0.05, frameMatG, 0, 0.018, 0.275));
    plate.add(box(THREE, 0.05, 0.035, 0.6, frameMatG, -0.225, 0.018, 0));
    plate.add(box(THREE, 0.05, 0.035, 0.6, frameMatG, 0.225, 0.018, 0));
    // 格子バー（縦横）
    for (let i = 0; i < 7; i++) {
      plate.add(box(THREE, 0.028, 0.03, 0.52, grateMat, -0.18 + i * 0.06, 0.02, 0));
    }
    for (let i = 0; i < 5; i++) {
      plate.add(box(THREE, 0.42, 0.026, 0.028, grateMat, 0, 0.016, -0.2 + i * 0.1));
    }
    grate.add(plate);
  }
  // 消火栓の蓋（丸型・赤文字帯風）を1枚添える
  const hydrantMat = std(THREE, {
    map: tx(tex, 'manhole'), color: 0x6a6d6f, roughness: 0.6, metalness: 0.7,
  });
  const hydrant = cyl(THREE, 0.3, 0.3, 0.035, 28, hydrantMat, 0.85, 0.018, 0.62);
  grate.add(hydrant);
  const hydrantRing = mesh(THREE, new THREE.TorusGeometry(0.24, 0.016, 8, 32),
    std(THREE, { color: 0xa8231c, roughness: 0.55 }), 0.85, 0.038, 0.62);
  hydrantRing.rotation.x = Math.PI / 2;
  grate.add(hydrantRing);
  grate.add(box(THREE, 0.3, 0.012, 0.07,
    std(THREE, { color: 0xa8231c, roughness: 0.55 }), 0.85, 0.04, 0.62));

  return { sign, mirror, vendingMachine, grate };
}
