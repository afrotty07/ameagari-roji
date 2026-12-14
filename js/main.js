import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeTextures } from './textures.js';
import { buildHouse, buildFence, buildGardenProps, buildTree } from './buildings.js';
import { buildUtilityPole, buildWires, buildStreetLamp, buildCar, buildSignage } from './props.js';
import { buildSky, buildClouds, buildEnvironmentScene, buildRainAftermath } from './sky.js';

/* ============ 基本セットアップ ============ */
const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x443b63, 0.0095);

const camera = new THREE.PerspectiveCamera(68, innerWidth/innerHeight, 0.08, 600);
const EYE = 1.62;

const tex = makeTextures(THREE);
const centerX = z => Math.sin(z*0.045)*2.2;
const tangentYaw = z => Math.atan2(centerX(z-1)-centerX(z+1), 2); // 路地の向き
let seed = 12345;
const rnd = (a=1,b) => { seed = (seed*1664525+1013904223)>>>0; const r = seed/4294967296;
  return b===undefined ? r*a : a+r*(b-a); };
const pick = arr => arr[(rnd(arr.length))|0];

/* ============ 空・雲・環境光（GI代わり） ============ */
const sky = buildSky(THREE);
scene.add(sky);
scene.add(buildClouds(THREE, 777));

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(buildEnvironmentScene(THREE), 0.04).texture;

const hemi = new THREE.HemisphereLight(0x9db1e2, 0x55465c, 1.12);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xff9a56, 2.6);
sun.position.set(-6, 9, -80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -26; sun.shadow.camera.right = 26;
sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
sun.shadow.camera.near = 30; sun.shadow.camera.far = 160;
sun.shadow.bias = -0.0006;
sun.target.position.set(0, 0, -18);
scene.add(sun, sun.target);
const fill = new THREE.DirectionalLight(0x8595d4, 0.8);
fill.position.set(18, 30, 40);
scene.add(fill);

/* ============ 地面・路面・水たまり反射 ============ */
const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 110),
  new THREE.MeshStandardMaterial({ map:tex.gravel, roughness:0.96, color:0x8a8296 }));
ground.material.map = tex.gravel.clone();
ground.material.map.repeat.set(24, 30); ground.material.map.needsUpdate = true;
ground.rotation.x = -Math.PI/2; ground.position.set(0, -0.03, -26);
ground.receiveShadow = true;
scene.add(ground);

// 鏡面反射プレーン（水たまりの下地）
const mirror = new Reflector(new THREE.PlaneGeometry(9, 84), {
  clipBias: 0.003,
  textureWidth: 1024, textureHeight: 1024,
  color: 0x6d7890,
});
mirror.rotation.x = -Math.PI/2;
mirror.position.set(0, 0.005, -26);
scene.add(mirror);

// 路地リボン形状
function ribbon(width, y, zFrom, zTo, xOff=0, uvScale=1){
  const seg = 90, pos = [], uv = [], idx = [];
  for (let i=0;i<=seg;i++){
    const z = zFrom + (zTo-zFrom)*i/seg;
    const cx = centerX(z) + xOff;
    pos.push(cx-width/2, y, z, cx+width/2, y, z);
    const v = (zFrom-z)/ (width*uvScale);
    uv.push(0, v, 1, v);
    if (i<seg){ const a=i*2; idx.push(a,a+1,a+2, a+1,a+3,a+2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const asphaltTex = tex.asphalt.clone(); asphaltTex.needsUpdate = true;
const asphaltRough = tex.asphaltRough.clone(); asphaltRough.needsUpdate = true;
const puddleAlpha = tex.puddleAlpha.clone(); puddleAlpha.needsUpdate = true;
const road = new THREE.Mesh(ribbon(4.5, 0.02, 9, -66), new THREE.MeshStandardMaterial({
  map:asphaltTex, roughnessMap:asphaltRough, alphaMap:puddleAlpha,
  transparent:true, roughness:1.0, metalness:0.0, envMapIntensity:0.75, color:0xb8bcc6,
}));
road.receiveShadow = true;
scene.add(road);

// 側溝（U字溝）と水面
for (const s of [-1,1]){
  const ditch = new THREE.Mesh(ribbon(0.55, 0.012, 9, -66, s*2.55),
    new THREE.MeshStandardMaterial({ map:tex.concrete, color:0x9a94a4, roughness:0.85 }));
  ditch.receiveShadow = true; scene.add(ditch);
  const water = new THREE.Mesh(ribbon(0.34, 0.03, 9, -66, s*2.55),
    new THREE.MeshStandardMaterial({ color:0x2c3550, roughness:0.05, metalness:0.1, envMapIntensity:1.6 }));
  scene.add(water);
  // 路肩の白線（摩耗）
  const line = new THREE.Mesh(ribbon(0.12, 0.026, 9, -66, s*2.05),
    new THREE.MeshStandardMaterial({ color:0xcfc8b8, roughness:0.7, transparent:true, opacity:0.5 }));
  scene.add(line);
}
// マンホール
for (const z of [-6, -24, -42]){
  const mh = new THREE.Mesh(new THREE.CircleGeometry(0.34, 28),
    new THREE.MeshStandardMaterial({ map:tex.manhole, roughness:0.45, metalness:0.55, envMapIntensity:0.8 }));
  mh.rotation.x = -Math.PI/2;
  mh.position.set(centerX(z)+rnd(-0.8,0.8), 0.028, z);
  mh.receiveShadow = true; scene.add(mh);
}

/* ============ 家並み ============ */
const litWindowSpots = [];
for (const side of [-1,1]){
  let z = 6;
  while (z > -60){
    const w = rnd(6.2, 8.6), d = rnd(6, 8);
    const cx = centerX(z - w/2);
    const house = buildHouse(THREE, tex, {
      variant:(rnd(6))|0, width:w, depth:d, seed:(rnd(1e9))|0 });
    const frontX = cx + side*(4.55 + d/2 + rnd(0, 0.7));
    house.position.set(frontX, 0, z - w/2);
    house.rotation.y = side<0 ? Math.PI/2 : -Math.PI/2;
    house.rotation.y += tangentYaw(z-w/2)*0.6 + rnd(-0.02,0.02);
    scene.add(house);
    // 塀と門
    if (rnd() < 0.82){
      const fence = buildFence(THREE, tex, {
        length:w*0.96, variant:(rnd(3))|0, seed:(rnd(1e9))|0 });
      fence.position.set(cx + side*3.05, 0, z - w/2);
      fence.rotation.y = house.rotation.y;
      scene.add(fence);
    }
    // 玄関先の小物
    if (rnd() < 0.85){
      const props = buildGardenProps(THREE, tex, (rnd(1e9))|0);
      props.position.set(cx + side*rnd(3.75,4.25), 0, z - w/2 + rnd(-1.6,1.6));
      props.rotation.y = rnd(Math.PI*2);
      scene.add(props);
    }
    // 庭木
    if (rnd() < 0.5){
      const tree = buildTree(THREE, tex, {
        kind: rnd()<0.45 ? 'pine' : 'broadleaf', height:rnd(5.5,8.5), seed:(rnd(1e9))|0 });
      tree.position.set(cx + side*rnd(3.8,4.4), 0, z - w/2 + rnd(-2,2));
      tree.rotation.y = rnd(Math.PI*2);
      scene.add(tree);
    }
    // 窓明かりの光だまり候補
    if (rnd() < 0.55) litWindowSpots.push(new THREE.Vector3(cx + side*3.4, 1.7, z - w/2 + rnd(-1.5,1.5)));
    z -= w + rnd(0.15, 0.9);
  }
}
// 窓明かりのポイントライト（数を絞る）
litWindowSpots.slice(0, 7).forEach(p => {
  const l = new THREE.PointLight(0xffb36b, 5.5, 7.5, 1.9);
  l.position.copy(p); scene.add(l);
});

/* ============ 電柱・電線・街灯 ============ */
const poleAnchors = [];
const lampLights = [];
let poleSide = -1;
for (let z = 2; z > -58; z -= 17){
  poleSide *= -1;
  const pole = buildUtilityPole(THREE, tex, { height:rnd(10.5,11.5), seed:(rnd(1e9))|0 });
  pole.position.set(centerX(z) + poleSide*2.95, 0, z);
  pole.rotation.y = rnd(-0.15,0.15);
  scene.add(pole);
  pole.updateMatrixWorld(true);
  const anchors = (pole.userData.anchors||[]).map(a => pole.localToWorld(a.clone()));
  poleAnchors.push({ z, side:poleSide, anchors, pos:pole.position.clone() });
  // 引き込み線（近くの家へ）
  if (anchors.length){
    const from = anchors[anchors.length-1];
    const to = new THREE.Vector3(centerX(z) + poleSide*5.2, rnd(4.6,5.6), z + rnd(-3,3));
    scene.add(buildWires(THREE, [from], [to], { sag:0.5 }));
  }
}
for (let i=0;i<poleAnchors.length-1;i++){
  const a = poleAnchors[i].anchors, b = poleAnchors[i+1].anchors;
  const n = Math.min(a.length, b.length);
  if (n) scene.add(buildWires(THREE, a.slice(0,n), b.slice(0,n), { sag:1.15 }));
}
// 街灯
const streakTex = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0,0,0,256);
  grad.addColorStop(0,'rgba(255,190,110,0.85)');
  grad.addColorStop(1,'rgba(255,190,110,0)');
  g.fillStyle = grad;
  g.beginPath(); g.ellipse(32,128,26,128,0,0,Math.PI*2); g.fill();
  const t = new THREE.CanvasTexture(c); return t;
})();
function lightStreak(x, z, len, wid, color=0xffbe6e, opacity=0.5, rotY=0){
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wid, len),
    new THREE.MeshBasicMaterial({ map:streakTex, color, transparent:true, opacity,
      blending:THREE.AdditiveBlending, depthWrite:false }));
  m.rotation.x = -Math.PI/2; m.rotation.z = rotY;
  m.position.set(x, 0.04, z);
  scene.add(m); return m;
}
let lampSide = 1;
for (let z = -4; z > -56; z -= 15){
  lampSide *= -1;
  const lamp = buildStreetLamp(THREE, tex, { seed:(rnd(1e9))|0 });
  const lx = centerX(z) + lampSide*2.7;
  lamp.position.set(lx, 0, z);
  lamp.rotation.y = lampSide<0 ? Math.PI/2 : -Math.PI/2;
  scene.add(lamp);
  lamp.updateMatrixWorld(true);
  const lp = lamp.userData.lampPos
    ? lamp.localToWorld(lamp.userData.lampPos.clone())
    : new THREE.Vector3(lx, 4.4, z);
  const light = new THREE.PointLight(0xffa64d, 16, 15, 1.85);
  light.position.copy(lp); scene.add(light);
  lampLights.push(light);
  lightStreak(centerX(z)+lampSide*1.7, z+1.6, 7.5, 1.3, 0xffbe6e, 0.62);
}
// 窓明かりの映り込み
litWindowSpots.slice(0, 9).forEach(p => {
  lightStreak(p.x*0.72, p.z+1.1, 5.0, 0.95, 0xffc07a, 0.45);
});

/* ============ 車・標識・自販機 ============ */
const car = buildCar(THREE, tex, { color:0x7d8894 });
car.position.set(centerX(-40)+0.55, 0, -40);
car.rotation.y = tangentYaw(-40);
scene.add(car);
car.updateMatrixWorld(true);
const headSpot = new THREE.SpotLight(0xffe2b0, 90, 34, 0.42, 0.65, 1.5);
headSpot.position.set(car.position.x, 0.72, -39.1);
headSpot.target.position.set(centerX(-24), 0.2, -24);
scene.add(headSpot, headSpot.target);
lightStreak(car.position.x-0.55, -35.5, 9, 0.8, 0xffdfae, 0.75);
lightStreak(car.position.x+0.55, -35.5, 9, 0.8, 0xffdfae, 0.75);

const signage = buildSignage(THREE, tex, 4242);
if (signage.sign){ signage.sign.position.set(centerX(-14)+2.8, 0, -14); signage.sign.rotation.y = -0.4; scene.add(signage.sign); }
if (signage.mirror){ signage.mirror.position.set(centerX(-33)-2.85, 0, -33); signage.mirror.rotation.y = 0.7; scene.add(signage.mirror); }
if (signage.vendingMachine){
  signage.vendingMachine.position.set(centerX(-21)+3.35, 0, -21);
  signage.vendingMachine.rotation.y = -Math.PI/2;
  scene.add(signage.vendingMachine);
  const vl = new THREE.PointLight(0xbfe0ff, 7, 8, 1.9);
  vl.position.set(centerX(-21)+2.5, 1.3, -21); scene.add(vl);
  lightStreak(centerX(-21)+1.9, -19.8, 4.6, 1.0, 0xa8d4ff, 0.34);
}
if (signage.grate){
  for (const z of [-10,-28,-44]){
    const g = signage.grate.clone();
    g.position.set(centerX(z)-2.55, 0.035, z);
    scene.add(g);
  }
}

/* ============ 雨上がりの大気 ============ */
const aftermath = buildRainAftermath(THREE, 31337);
scene.add(aftermath);

// 環境反射の強さを素材で調整
scene.traverse(o => {
  if (!o.isMesh) return;
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  for (const m of mats){
    if (!m || !('envMapIntensity' in m) || m.envMapIntensity !== 1) continue;
    m.envMapIntensity = m.metalness > 0.5 ? 1.1 : 0.68;
  }
});

/* ============ ポストプロセス ============ */
const composer = new EffectComposer(renderer,
  new THREE.WebGLRenderTarget(innerWidth, innerHeight, { samples:4, type:THREE.HalfFloatType }));
composer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.7, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const grainPass = new ShaderPass({
  uniforms:{ tDiffuse:{value:null}, uTime:{value:0} },
  vertexShader:`varying vec2 vUv; void main(){ vUv=uv;
    gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader:`uniform sampler2D tDiffuse; uniform float uTime; varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 d = vUv - 0.5;
      float ca = dot(d,d) * 0.01;
      vec3 col;
      col.r = texture2D(tDiffuse, vUv + d*ca).r;
      col.g = texture2D(tDiffuse, vUv).g;
      col.b = texture2D(tDiffuse, vUv - d*ca).b;
      col += (rand(vUv*vec2(1920.0,1080.0) + fract(uTime)*7.13) - 0.5) * 0.04;
      gl_FragColor = vec4(col, 1.0);
    }`
});
composer.addPass(grainPass);

addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  composer.setSize(innerWidth, innerHeight);
});

/* ============ 一人称歩行 ============ */
const player = { pos:new THREE.Vector3(centerX(4), EYE, 4), yaw:0, pitch:-0.02, bobPhase:0, bobAmp:0 };
const keys = {};
let started = false;
const overlay = document.getElementById('overlay');
const hud = document.getElementById('hud');
overlay.addEventListener('click', () => {
  started = true;
  overlay.classList.add('hidden');
  hud.classList.add('show');
  if (!('ontouchstart' in window)) renderer.domElement.requestPointerLock?.();
});
renderer.domElement.addEventListener('click', () => {
  if (started && !('ontouchstart' in window) && document.pointerLockElement !== renderer.domElement)
    renderer.domElement.requestPointerLock?.();
});
addEventListener('keydown', e => { keys[e.code] = true; });
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('mousemove', e => {
  if (document.pointerLockElement === renderer.domElement){
    player.yaw -= e.movementX*0.0021;
    player.pitch = THREE.MathUtils.clamp(player.pitch - e.movementY*0.0021, -1.15, 1.15);
  } else if (dragging){
    player.yaw -= (e.clientX-dragX)*0.004;
    player.pitch = THREE.MathUtils.clamp(player.pitch - (e.clientY-dragY)*0.004, -1.15, 1.15);
    dragX = e.clientX; dragY = e.clientY;
  }
});
let dragging = false, dragX = 0, dragY = 0;
renderer.domElement.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse'){ dragging = true; dragX = e.clientX; dragY = e.clientY; }
});
addEventListener('pointerup', () => { dragging = false; });

// タッチ: 左スティック＋右ドラッグ
if ('ontouchstart' in window) document.body.classList.add('touch');
const joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
let joyVec = { x:0, y:0 }, joyId = null, lookId = null, lookX = 0, lookY = 0;
addEventListener('touchstart', e => {
  for (const t of e.changedTouches){
    if (t.clientX < innerWidth*0.45 && joyId === null) joyId = t.identifier;
    else if (lookId === null){ lookId = t.identifier; lookX = t.clientX; lookY = t.clientY; }
  }
}, { passive:true });
addEventListener('touchmove', e => {
  for (const t of e.changedTouches){
    if (t.identifier === joyId){
      const r = joy.getBoundingClientRect();
      let dx = (t.clientX-(r.left+r.width/2))/(r.width/2);
      let dy = (t.clientY-(r.top+r.height/2))/(r.height/2);
      const len = Math.hypot(dx,dy); if (len>1){ dx/=len; dy/=len; }
      joyVec = { x:dx, y:dy };
      knob.style.transform = `translate(${dx*32}px, ${dy*32}px)`;
    } else if (t.identifier === lookId){
      player.yaw -= (t.clientX-lookX)*0.005;
      player.pitch = THREE.MathUtils.clamp(player.pitch - (t.clientY-lookY)*0.005, -1.15, 1.15);
      lookX = t.clientX; lookY = t.clientY;
    }
  }
}, { passive:true });
const endTouch = e => {
  for (const t of e.changedTouches){
    if (t.identifier === joyId){ joyId = null; joyVec = {x:0,y:0}; knob.style.transform = ''; }
    if (t.identifier === lookId) lookId = null;
  }
};
addEventListener('touchend', endTouch); addEventListener('touchcancel', endTouch);

function updatePlayer(dt){
  const run = keys.ShiftLeft || keys.ShiftRight;
  const speed = run ? 4.6 : 2.25;
  let fwd = 0, strafe = 0;
  if (keys.KeyW || keys.ArrowUp) fwd += 1;
  if (keys.KeyS || keys.ArrowDown) fwd -= 1;
  if (keys.KeyA || keys.ArrowLeft) strafe -= 1;
  if (keys.KeyD || keys.ArrowRight) strafe += 1;
  fwd += -joyVec.y; strafe += joyVec.x;
  const len = Math.hypot(fwd, strafe);
  const moving = len > 0.08 && started;
  if (moving){
    fwd/=Math.max(len,1); strafe/=Math.max(len,1);
    const sin = Math.sin(player.yaw), cos = Math.cos(player.yaw);
    player.pos.x += (-sin*fwd + cos*strafe) * speed * dt;
    player.pos.z += (-cos*fwd - sin*strafe) * speed * dt;
    player.bobPhase += dt * (run ? 11.5 : 8.2);
  }
  player.bobAmp += ((moving?1:0) - player.bobAmp) * Math.min(dt*6, 1);
  player.pos.z = THREE.MathUtils.clamp(player.pos.z, -52, 6.5);
  const cx = centerX(player.pos.z);
  player.pos.x = THREE.MathUtils.clamp(player.pos.x, cx-1.95, cx+1.95);
  const bobY = Math.sin(player.bobPhase*2)*0.028*player.bobAmp;
  const sway = Math.sin(player.bobPhase)*0.012*player.bobAmp;
  camera.position.set(player.pos.x + Math.cos(player.yaw)*sway, EYE + bobY, player.pos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(player.pitch, player.yaw, Math.sin(player.bobPhase)*0.006*player.bobAmp);
}

/* ============ 自動軽量化（2段階） ============ */
let ema = 16, stage = 0, since = 0;
function autoQuality(dt){
  if (dt > 0.25) dt = 0.25;
  ema = ema*0.94 + dt*1000*0.06;
  since += dt;
  if (stage === 0 && since > 3 && ema > 27){
    stage = 1; since = 0;
    bloom.enabled = false;
    composer.setPixelRatio(1); renderer.setPixelRatio(1);
    composer.setSize(innerWidth, innerHeight);
  } else if (stage === 1 && since > 3 && ema > 34){
    stage = 2;
    mirror.visible = false;
    renderer.shadowMap.enabled = false;
    scene.traverse(o => { if (o.isMesh && o.material) o.material.needsUpdate = true; });
  }
}

/* ============ ループ ============ */
const clock = new THREE.Clock();
const sunDir = new THREE.Vector3(-0.08, 0.1, -1).normalize();
const camFwd = new THREE.Vector3();
let exposure = 1.22;
function animate(){
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (!started){
    // 開始前はゆっくり前進するデモ視点
    player.pos.z = 4 - (Math.sin(t*0.05)*0.5+0.5)*10;
    player.yaw = Math.sin(t*0.11)*0.14;
    player.pitch = -0.02 + Math.sin(t*0.07)*0.03;
    player.pos.x = centerX(player.pos.z);
  }
  updatePlayer(dt);
  aftermath.userData.update?.(t, dt);
  // 街灯のわずかな明滅
  lampLights.forEach((l,i) => { l.intensity = 16 + Math.sin(t*13+i*7)*0.5; });
  // 自動露出: 夕日を向くと絞り、背を向けると開く
  camera.getWorldDirection(camFwd);
  const toward = THREE.MathUtils.clamp(camFwd.dot(sunDir), -1, 1);
  const target = 1.28 - toward*0.32;
  exposure += (target-exposure)*Math.min(dt*1.6,1);
  renderer.toneMappingExposure = exposure;
  grainPass.uniforms.uTime.value = t;
  autoQuality(dt);
  composer.render();
}
animate();
