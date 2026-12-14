// sky.js — 雨上がりの夕暮れ: 空シェーダー / 積雲 / 環境反射シーン / 雨上がりの大気
// 路地は -Z 方向に伸び、奥 (-Z) の地平線少し上に夕日がある想定。
// THREE は引数で受け取る（トップレベルでは参照しない）。

// ---------- ユーティリティ ----------

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 夕空のパレット（実写寄り、彩度は盛りすぎない）
const PALETTE = {
  zenith:   0x1d2c56, // 深い青
  upper:    0x3d4a86, // 青紫
  mid:      0x7d5a8c, // 紫〜モーヴ
  low:      0xc96a72, // くすんだピンク
  horizon:  0xf59a5c, // オレンジ
  horizonHot: 0xffc07a, // 夕日側の地平線
  sunCore:  0xfff2d8,
  sunGlow:  0xff9a4d,
  below:    0x2a2e3a, // 地平線下（暗い青灰）
};

// ---------- 1. 空 ----------

export function buildSky(THREE, radius = 400) {
  const c = (hex) => new THREE.Color(hex); // ColorManagement により線形空間へ変換される
  const uniforms = {
    sunDirection: { value: new THREE.Vector3(-0.16, 0.055, -1).normalize() },
    colZenith:    { value: c(PALETTE.zenith) },
    colUpper:     { value: c(PALETTE.upper) },
    colMid:       { value: c(PALETTE.mid) },
    colLow:       { value: c(PALETTE.low) },
    colHorizon:   { value: c(PALETTE.horizon) },
    colHorizonHot:{ value: c(PALETTE.horizonHot) },
    colSunCore:   { value: c(PALETTE.sunCore) },
    colSunGlow:   { value: c(PALETTE.sunGlow) },
    colBelow:     { value: c(PALETTE.below) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform vec3 sunDirection;
      uniform vec3 colZenith, colUpper, colMid, colLow;
      uniform vec3 colHorizon, colHorizonHot;
      uniform vec3 colSunCore, colSunGlow, colBelow;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;                       // -1..1 の仰角成分
        vec3 sun = normalize(sunDirection);
        float sunAmount = max(dot(dir, sun), 0.0);

        // --- 基本グラデーション（仰角で多段ミックス） ---
        vec3 col = colZenith;
        col = mix(colUpper, col, smoothstep(0.18, 0.62, h));
        col = mix(colMid,   col, smoothstep(0.045, 0.30, h));
        col = mix(colLow,   col, smoothstep(0.012, 0.14, h));
        col = mix(colHorizon, col, smoothstep(-0.004, 0.055, h));

        // 地平線下は暗い青灰へ沈める（建物でほぼ隠れるが反射用に）
        col = mix(colBelow, col, smoothstep(-0.22, 0.0, h));

        // --- 夕日側の地平線が熱く光る ---
        vec2 dirXZ = normalize(dir.xz + vec2(1e-5));
        vec2 sunXZ = normalize(sun.xz);
        float azimuth = max(dot(dirXZ, sunXZ), 0.0);
        float horizonBand = exp(-abs(h - 0.008) * 13.0);
        col = mix(col, colHorizonHot, pow(azimuth, 3.0) * horizonBand * 0.85);
        // 夕日と反対側は冷たい青紫に寄せる（地球影のニュアンス）
        float anti = pow(max(dot(dirXZ, -sunXZ), 0.0), 2.0) * exp(-abs(h - 0.03) * 7.0);
        col = mix(col, colMid * 0.72, anti * 0.45);

        // --- 太陽のグロー: 広いにじみ → 中間 → 芯 ---
        col += colSunGlow * pow(sunAmount, 3.0)  * 0.28;   // 空全体の暖色のにじみ
        col += colSunGlow * pow(sunAmount, 18.0) * 0.55;   // 中間のハロー
        col += colSunGlow * pow(sunAmount, 90.0) * 1.15;   // 内側の強いグロー
        float disc = smoothstep(0.9993, 0.9997, sunAmount);
        col += colSunCore * disc * 6.0;                    // 太陽の円盤（HDR）
        col += colSunCore * pow(sunAmount, 700.0) * 2.2;   // 円盤まわりの縁光

        // --- バンディング防止のディザ ---
        col += (hash(gl_FragCoord.xy) - 0.5) * (1.6 / 255.0);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const sky = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), material);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.userData.uniforms = uniforms;
  return sky;
}

// ---------- 2. 積雲 ----------

// 柔らかい雲パフのテクスチャ（複数ブロブの重ね描き）
function makePuffTexture(THREE, rng, { size = 256, blobs = 26, flatten = 0.72 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  for (let i = 0; i < blobs; i++) {
    // 中心寄りに分布させ、縁ほど薄く
    const ang = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 1.6) * size * 0.30;
    const x = size / 2 + Math.cos(ang) * dist;
    const y = size / 2 + Math.sin(ang) * dist * flatten;
    const r = size * (0.13 + rng() * 0.20) * (1 - dist / (size * 0.55));
    const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(r, 4));
    const a = 0.16 + rng() * 0.20;
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, 4), 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 雲塊ひとつ: 底は紫の影、上面と夕日側（-Z側・左寄り）の縁が染まる
function buildCloudCluster(THREE, rng, textures, opts) {
  const {
    center, width, height, depth, puffCount,
    baseColor, midColor, litColor, hotColor,
    opacity = 0.85, flatten = 0.62, tower = 0,
  } = opts;
  const group = new THREE.Group();
  const tmp = new THREE.Color();

  for (let i = 0; i < puffCount; i++) {
    // 楕円体分布 + 塔状の盛り上がり（入道雲）
    const u = rng() * 2 - 1;
    const v = rng() * 2 - 1;
    const inTower = rng() < tower;
    let lx, ly, lz;
    if (inTower) {
      lx = (rng() * 2 - 1) * width * 0.16;
      ly = Math.pow(rng(), 0.8) * height;               // 上へ伸びる
      lz = (rng() * 2 - 1) * depth * 0.18;
    } else {
      lx = u * width * 0.5;
      const dome = Math.sqrt(Math.max(0, 1 - u * u));    // 中央ほど高いドーム
      ly = (v * 0.5 + 0.5) * height * (0.35 + 0.65 * dome) - height * 0.18;
      lz = (rng() * 2 - 1) * depth * 0.5;
    }
    const x = center.x + lx;
    const y = center.y + ly;
    const z = center.z + lz;

    // 色: 高さ（底→上）と夕日方向（-Z 側が手前＝光を受ける縁）で決める
    const hNorm = THREE.MathUtils.clamp((ly + height * 0.18) / (height * 1.05), 0, 1);
    const sunFacing = THREE.MathUtils.clamp(0.5 - (lz / Math.max(depth, 1)) * 0.9
      - (lx / Math.max(width, 1)) * 0.25, 0, 1); // -Z側と左側が明るい
    const light = THREE.MathUtils.clamp(hNorm * 0.72 + sunFacing * 0.42 - 0.08, 0, 1);
    if (light < 0.5) tmp.copy(baseColor).lerp(midColor, light * 2);
    else tmp.copy(midColor).lerp(litColor, (light - 0.5) * 2);
    if (light > 0.86) tmp.lerp(hotColor, (light - 0.86) / 0.14 * 0.8);

    const scale = (width * 0.30) * (0.55 + rng() * 0.9) * (inTower ? 0.8 : 1);
    const mat = new THREE.SpriteMaterial({
      map: textures[(rng() * textures.length) | 0],
      color: tmp.clone(),
      transparent: true,
      opacity: opacity * (0.55 + rng() * 0.45),
      depthWrite: false,
      fog: false,
      rotation: rng() * Math.PI * 2,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.set(scale, scale * flatten * (0.85 + rng() * 0.3), 1);
    sprite.renderOrder = -5;
    group.add(sprite);
  }
  return group;
}

export function buildClouds(THREE, seed = 1) {
  const rng = mulberry32(seed * 7919 + 13);
  const textures = [
    makePuffTexture(THREE, rng, { blobs: 30 }),
    makePuffTexture(THREE, rng, { blobs: 22, flatten: 0.6 }),
    makePuffTexture(THREE, rng, { blobs: 38, flatten: 0.82 }),
  ];

  const C = (hex) => new THREE.Color(hex);
  // 夕暮れ積雲の色階調
  const shadow = C(0x4a4066); // 底の紫影
  const mid    = C(0x8a5f83); // モーヴ
  const lit    = C(0xe88a72); // 夕日に染まる面
  const hot    = C(0xffc48f); // 縁のハイライト
  const duskShadow = C(0x3c3a5e);
  const duskMid    = C(0x6d5578);
  const duskLit    = C(0xc97a76);

  const group = new THREE.Group();

  // --- 奥の空の大雲塊（入道雲、-Z 方向・高度 40〜130） ---
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(-95, 52, -300), width: 190, height: 95, depth: 60,
    puffCount: 64, baseColor: shadow, midColor: mid, litColor: lit, hotColor: hot,
    opacity: 0.92, tower: 0.42,
  }));
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(85, 46, -330), width: 230, height: 80, depth: 70,
    puffCount: 58, baseColor: shadow, midColor: mid, litColor: lit, hotColor: hot,
    opacity: 0.9, tower: 0.3,
  }));
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(-8, 34, -270), width: 150, height: 52, depth: 46,
    puffCount: 44, baseColor: shadow, midColor: mid, litColor: lit, hotColor: hot,
    opacity: 0.88, tower: 0.22,
  }));
  // 夕日のすぐ脇を横切る低く暗い雲帯（シルエット）
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(-40, 17, -250), width: 210, height: 20, depth: 30,
    puffCount: 34, baseColor: C(0x3a3350), midColor: C(0x6b4a63),
    litColor: C(0xd97e63), hotColor: hot, opacity: 0.94, flatten: 0.4,
  }));

  // --- 側方の雲（路地を振り返っても空が寂しくないように） ---
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(-260, 70, -90), width: 200, height: 70, depth: 60,
    puffCount: 40, baseColor: duskShadow, midColor: duskMid, litColor: duskLit,
    hotColor: lit, opacity: 0.85, tower: 0.25,
  }));
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(270, 62, -60), width: 210, height: 64, depth: 60,
    puffCount: 40, baseColor: duskShadow, midColor: duskMid, litColor: duskLit,
    hotColor: lit, opacity: 0.85, tower: 0.2,
  }));
  group.add(buildCloudCluster(THREE, rng, textures, {
    center: new THREE.Vector3(30, 58, 300), width: 240, height: 66, depth: 60,
    puffCount: 38, baseColor: duskShadow, midColor: duskMid, litColor: C(0xb06a74),
    hotColor: duskLit, opacity: 0.82, tower: 0.18,
  }));

  // --- 頭上近くの薄い雲（高層の筋雲っぽく、横に長く薄く） ---
  for (let i = 0; i < 7; i++) {
    group.add(buildCloudCluster(THREE, rng, textures, {
      center: new THREE.Vector3(
        (rng() * 2 - 1) * 130,
        95 + rng() * 45,
        -150 + rng() * 230,
      ),
      width: 120 + rng() * 110, height: 9 + rng() * 8, depth: 26,
      puffCount: 13,
      baseColor: C(0x5a4f78), midColor: C(0x9a6d8a),
      litColor: C(0xe89a7e), hotColor: hot,
      opacity: 0.34 + rng() * 0.16, flatten: 0.24,
    }));
  }

  return group;
}

// ---------- 3. 環境反射用シーン（PMREM） ----------

export function buildEnvironmentScene(THREE) {
  const scene = new THREE.Scene();

  // 空（PMREM の far=100 に収まるよう縮小）
  const sky = buildSky(THREE, 400);
  sky.scale.setScalar(0.1);
  scene.add(sky);

  // 地面: 暗い濡れアスファルト（反射の下半分を締める）
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(38, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0x22252d) }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -1.6;
  scene.add(ground);

  // 両側の家並みシルエット（反射に暗い帯を作る）
  const houseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x191c24) });
  const houseMat2 = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x232028) });
  const houses = [
    [-11, 2.2, -8, 7, 7.5, 16], [11, 2.4, -6, 7, 8, 18],
    [-12, 2.0, 9, 8, 7, 14], [12, 2.2, 10, 8, 7.5, 15],
    [-9, 1.8, -22, 9, 7, 12], [10, 1.9, -24, 9, 7.2, 12],
  ];
  houses.forEach(([x, y, z, w, h, d], i) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), i % 2 ? houseMat2 : houseMat);
    m.position.set(x, y, z);
    scene.add(m);
  });

  // 暖色の光源の塊（街灯・窓明かり・玄関灯の代わり）
  // 色を 1 より大きくして HDR の映り込みにする
  const glow = (x, y, z, r, hex, intensity) => {
    const col = new THREE.Color(hex).multiplyScalar(intensity);
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(r, 16, 12),
      new THREE.MeshBasicMaterial({ color: col }),
    );
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };
  // 夕日の芯（奥 -Z、地平線少し上）
  glow(-5.5, 2.2, -34, 3.2, 0xffa050, 7.0);
  glow(-5.5, 2.2, -34, 7.5, 0xff8a4a, 1.6);
  // 街灯（両側、路地に沿って）
  glow(-6.5, 3.4, -14, 0.55, 0xffc27a, 9.0);
  glow(6.5, 3.4, -20, 0.55, 0xffc27a, 9.0);
  glow(-6.5, 3.4, 2, 0.5, 0xffb96e, 7.0);
  glow(6.5, 3.4, 8, 0.5, 0xffb96e, 7.0);
  // 窓・玄関の明かり（低め・小さめ・多数）
  glow(-8.5, 1.4, -4, 0.7, 0xffd9a0, 4.5);
  glow(8.5, 1.6, -10, 0.8, 0xffcf92, 4.5);
  glow(-8.5, 2.6, 5, 0.6, 0xffe2b0, 3.8);
  glow(8.5, 1.3, 3, 0.65, 0xffd9a0, 4.2);
  glow(-8.0, 1.2, -18, 0.6, 0xffcf92, 4.0);
  glow(8.0, 2.8, -16, 0.55, 0xffe2b0, 3.5);
  // 車のヘッドライト（奥、低い位置の白い点）
  glow(-1.1, 0.55, -30, 0.32, 0xfff3da, 10.0);
  glow(0.7, 0.55, -30, 0.32, 0xfff3da, 10.0);
  // 背後（+Z）の冷たい空の照り返し
  glow(0, 9, 30, 9, 0x4a5f96, 1.1);

  return scene;
}

// ---------- 4. 雨上がりの大気 ----------

function makeDotTexture(THREE) {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeMistTexture(THREE, rng) {
  const w = 512, h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  for (let i = 0; i < 46; i++) {
    const x = rng() * w;
    const y = h * (0.3 + rng() * 0.4);
    const r = 40 + rng() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.05 + rng() * 0.09;
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.32); // 横に伸ばす
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // 上下端をフェード
  const fade = ctx.createLinearGradient(0, 0, 0, h);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.35, 'rgba(0,0,0,0)');
  fade.addColorStop(0.7, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

export function buildRainAftermath(THREE, seed = 1) {
  const rng = mulberry32(seed * 104729 + 7);
  const group = new THREE.Group();

  // --- 軒先から落ちる水滴 ---
  const DROP_COUNT = 260;
  const dropPos = new Float32Array(DROP_COUNT * 3);
  const drops = [];
  for (let i = 0; i < DROP_COUNT; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const x = side * (2.1 + rng() * 1.5);          // 軒先のライン付近
    const z = 8 - rng() * 68;                       // 路地に沿って
    const y0 = 2.5 + rng() * 2.3;                   // 軒の高さ
    drops.push({
      x, z, y0,
      y: y0,
      vy: 0,
      wait: rng() * 9,                              // 落ちるまでの待ち時間（ばらつき）
      period: 3.5 + rng() * 8,                      // 周期
    });
    dropPos[i * 3] = x; dropPos[i * 3 + 1] = -10; dropPos[i * 3 + 2] = z;
  }
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const dropPoints = new THREE.Points(dropGeo, new THREE.PointsMaterial({
    map: makeDotTexture(THREE),
    color: 0xd6e6f7,
    size: 0.045,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  }));
  dropPoints.renderOrder = 6;
  dropPoints.frustumCulled = false;
  group.add(dropPoints);

  // --- 薄い霧の層（路地の奥） ---
  const mistTex = makeMistTexture(THREE, rng);
  const mists = [];
  const mistDefs = [
    { z: -16, y: 1.05, w: 13, h: 2.6, opacity: 0.16 },
    { z: -27, y: 1.25, w: 15, h: 3.1, opacity: 0.20 },
    { z: -42, y: 1.45, w: 17, h: 3.8, opacity: 0.24 },
    { z: -60, y: 1.7, w: 20, h: 4.6, opacity: 0.28 },
  ];
  for (const def of mistDefs) {
    const tex = mistTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1.6, 1);
    tex.offset.x = rng();
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xaebdd6,
      transparent: true,
      opacity: def.opacity,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(def.w, def.h), mat);
    plane.position.set(0, def.y, def.z);
    plane.renderOrder = 5;
    group.add(plane);
    mists.push({ plane, tex, baseOpacity: def.opacity, phase: rng() * Math.PI * 2, speed: 0.008 + rng() * 0.012 });
  }

  // --- 水たまりの波紋リング ---
  const RIPPLE_COUNT = 30;
  const rippleGeo = new THREE.RingGeometry(0.88, 1.0, 40);
  const ripples = [];
  for (let i = 0; i < RIPPLE_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe4edf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(rippleGeo, mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set((rng() * 2 - 1) * 2.1, 0.015 + i * 0.0004, 6 - rng() * 48);
    ring.renderOrder = 4;
    group.add(ring);
    ripples.push({
      ring,
      period: 2.4 + rng() * 4.5,
      phase: rng(),
      maxR: 0.16 + rng() * 0.30,
      strength: 0.25 + rng() * 0.4,
    });
  }

  // --- アニメーション ---
  let elapsed = 0;
  group.userData.update = (t, dt) => {
    const step = Math.min(dt ?? 0.016, 0.05);
    elapsed += step;
    const time = typeof t === 'number' ? t : elapsed;

    // 水滴: 待機 → 重力で落下 → 地面で消えて再待機
    for (let i = 0; i < DROP_COUNT; i++) {
      const d = drops[i];
      if (d.wait > 0) {
        d.wait -= step;
        dropPos[i * 3 + 1] = -10;
        if (d.wait <= 0) { d.y = d.y0; d.vy = 0; }
      } else {
        d.vy += 9.8 * step * 0.85;   // 空気抵抗ぶん少し弱め
        d.y -= d.vy * step;
        if (d.y <= 0.02) {
          d.wait = d.period * (0.5 + Math.random());
          dropPos[i * 3 + 1] = -10;
        } else {
          dropPos[i * 3 + 1] = d.y;
        }
      }
    }
    dropGeo.attributes.position.needsUpdate = true;

    // 霧: ゆっくり横へ流れ、濃さが呼吸する
    for (const m of mists) {
      m.tex.offset.x += m.speed * step;
      m.plane.material.opacity = m.baseOpacity * (0.85 + 0.15 * Math.sin(time * 0.16 + m.phase));
      m.plane.position.x = Math.sin(time * 0.05 + m.phase) * 0.7;
    }

    // 波紋: 広がりながら薄れる（雨上がりの名残の滴り）
    for (const r of ripples) {
      const k = ((time / r.period) + r.phase) % 1;
      const ease = 1 - Math.pow(1 - k, 2.2);
      const s = 0.02 + ease * r.maxR;
      r.ring.scale.set(s, s, 1);
      r.ring.material.opacity = (k < 0.08 ? k / 0.08 : 1) * Math.pow(1 - k, 1.6) * r.strength;
    }
  };

  return group;
}
