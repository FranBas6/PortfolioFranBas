/**
 * Phase 6d prototype (?scene=three): the hero banner as a real 3D room.
 *
 * The night desk of the illustration, modelled with simple shapes in the
 * site's palette: monitor with a live dashboard, phone, keyboard, mug with
 * steam, a desk lamp that really lights the desk (with shadows), the person
 * from behind with glowing headphones, and a window with the night sky.
 * Bloom makes screens, LEDs and the bulb glow.
 *
 * Version A (calm): the canvas lives in the hero's right column, framed and
 * faded at the edges like the 2D illustration. Matte colours, no hard shadows
 * and soft bloom, so it reads as the illustration with volume, not a render.
 * The camera barely moves: a 2–3° tilt towards the pointer and a slow sway.
 *
 * Loaded on demand (dynamic import) only on desktop, with a fine pointer,
 * WebGL 2 and no reduced motion. Until the first frame, and if anything fails,
 * the 2D illustration stays.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Palette (docs/design-system.md and the illustration).
const C = {
  bg: '#0b0c22',
  wall: '#10132e',
  floor: '#07080f',
  desk: '#141a33',
  deskEdge: '#2a3360',
  device: '#161b30',
  screen: '#0b0f1f',
  dark: '#0a0c17',
  chair: '#0b0e20',
  purple: '#7d5cff',
  blue: '#82aaff',
  cyan: '#89ddff',
  green: '#c3e88d',
  lilac: '#c792ea',
  orange: '#f78c6c',
  text: '#dfe3f7',
  muted: '#4b5a7a',
  warm: '#ffc98a',
  bulb: '#ffe2b4',
};

const std = (color: string, roughness = 0.9, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness: Math.max(roughness, 0.85), metalness: 0 });
const glow = (color: string, intensity = 1) => {
  const c = new THREE.Color(color).multiplyScalar(intensity);
  return new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
};

function box(w: number, h: number, d: number, material: THREE.Material, radius = 0) {
  const geometry = radius ? new RoundedBoxGeometry(w, h, d, 3, radius) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { texture, ctx, canvas };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** Code on the monitor: [indent, ...tokens as [width, colour]]. Palette of the site. */
const K = { kw: C.lilac, fn: C.blue, str: C.green, num: C.orange, type: '#ffcb6b', punct: C.cyan, com: C.muted, txt: C.text };
const CODE: [number, ...[number, string][]][] = [
  [0, [60, K.com], [210, K.com]],
  [0, [64, K.kw], [70, K.txt], [40, K.kw], [150, K.str]],
  [0],
  [0, [80, K.kw], [56, K.kw], [120, K.fn], [16, K.punct], [90, K.txt], [16, K.punct], [60, K.type], [16, K.punct]],
  [1, [48, K.kw], [72, K.txt], [16, K.punct], [110, K.fn], [16, K.punct], [80, K.txt], [16, K.punct]],
  [1, [24, K.kw], [16, K.punct], [80, K.txt], [24, K.punct], [36, K.num], [16, K.punct]],
  [2, [64, K.kw], [56, K.fn], [16, K.punct], [140, K.str], [16, K.punct]],
  [1, [16, K.punct]],
  [1, [48, K.kw], [96, K.txt], [16, K.punct], [72, K.kw], [130, K.fn], [16, K.punct], [70, K.txt], [16, K.punct]],
  [1, [64, K.kw], [96, K.txt], [16, K.punct], [60, K.fn], [16, K.punct], [50, K.txt], [24, K.punct], [36, K.num], [16, K.punct]],
  [0, [16, K.punct]],
  [0],
  [0, [44, K.com], [230, K.com]],
  [0, [80, K.kw], [56, K.kw], [100, K.fn], [16, K.punct], [16, K.punct]],
  [1, [64, K.kw], [88, K.fn], [16, K.punct], [120, K.str], [16, K.punct], [40, K.num], [16, K.punct]],
  [0, [16, K.punct]],
];
const TOKENS = CODE.reduce((n, line) => n + line.length - 1, 0);
const TYPE_SECONDS = 11;
const HOLD_SECONDS = 3;

/** Draws the editor with the code typed up to now; returns whether it is typing at this moment. */
function drawCode(ctx: CanvasRenderingContext2D, t: number) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = C.screen;
  ctx.fillRect(0, 0, W, H);
  // Title bar with window dots and tabs.
  ctx.fillStyle = '#0f1428';
  ctx.fillRect(0, 0, W, 40);
  [0, 1, 2].forEach((i) => {
    ctx.fillStyle = '#2a3360';
    ctx.beginPath();
    ctx.arc(24 + i * 20, 20, 5, 0, Math.PI * 2);
    ctx.fill();
  });
  roundRect(ctx, 170, 8, 150, 32, 6, C.screen);
  roundRect(ctx, 186, 20, 100, 8, 4, C.text);
  roundRect(ctx, 336, 20, 90, 8, 4, C.muted);
  // File tree.
  ctx.fillStyle = '#0d1226';
  ctx.fillRect(0, 40, 150, H - 40);
  [90, 70, 110, 80, 60, 100, 76].forEach((w, i) => {
    roundRect(ctx, 22 + (i % 3 === 0 ? 0 : 14), 64 + i * 28, w, 8, 4, i === 3 ? C.blue : '#2f3a5e');
  });

  // Typing cycle: type every token, hold, start again.
  const cycle = TYPE_SECONDS + HOLD_SECONDS;
  const phase = t % cycle;
  const typing = phase < TYPE_SECONDS;
  const shown = typing ? Math.floor((phase / TYPE_SECONDS) * TOKENS) : TOKENS;

  let count = 0;
  let cursor = { x: 210, y: 70 };
  CODE.forEach(([indent, ...tokens], row) => {
    const y = 62 + row * 29;
    ctx.fillStyle = '#2a3360';
    ctx.font = '600 15px monospace';
    ctx.fillText(String(row + 1).padStart(2, ' '), 168, y + 11);
    let x = 210 + indent * 36;
    if (count <= shown) cursor = { x, y };
    for (const [width, colour] of tokens) {
      if (count >= shown) break;
      roundRect(ctx, x, y, width, 12, 4, colour);
      x += width + 10;
      count++;
      cursor = { x, y };
    }
  });
  if (!typing || Math.floor(t / 0.5) % 2 === 0) roundRect(ctx, cursor.x, cursor.y - 4, 4, 20, 1, '#eef0fb');
  return typing;
}

function drawPhone(ctx: CanvasRenderingContext2D) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.fillStyle = C.screen;
  ctx.fillRect(0, 0, W, H);
  roundRect(ctx, 92, 18, 72, 12, 6, '#1d2442');
  roundRect(ctx, 26, 56, 110, 18, 9, 'rgba(238,240,251,.8)');
  [C.blue, C.green, C.lilac, C.cyan].forEach((c, i) => {
    const y = 120 + i * 72;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(44, y, 14, 0, Math.PI * 2);
    ctx.fill();
    roundRect(ctx, 74, y - 14, 120, 12, 6, 'rgba(143,150,184,.7)');
    roundRect(ctx, 74, y + 6, 84, 10, 5, C.muted);
  });
  ctx.fillStyle = C.green;
  ctx.beginPath();
  ctx.arc(208, 430, 20, 0, Math.PI * 2);
  ctx.fill();
}

function drawNightSky(ctx: CanvasRenderingContext2D) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0a0f2e');
  sky.addColorStop(0.7, '#1d1650');
  sky.addColorStop(1, '#3a2a78');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Pixel-art hills, like the avatar's.
  ctx.fillStyle = '#2b1f63';
  for (let x = 0; x < W; x += 16) {
    const h = 60 + Math.sin(x * 0.012) * 26 + Math.sin(x * 0.031) * 12;
    ctx.fillRect(x, H - h, 16, h);
  }
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * W;
    const y = Math.random() * H * 0.62;
    const s = Math.random() < 0.15 ? 4 : 2;
    ctx.fillStyle = Math.random() < 0.2 ? '#f3d9a4' : '#dfe6ff';
    ctx.fillRect(Math.round(x), Math.round(y), s, s);
  }
}

export async function startHeroThree(scene: HTMLElement) {
  const hero = scene.closest('section');
  if (!hero) return;
  RectAreaLightUniformsLib.init();

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.setClearColor('#100e28', 1);
  const canvas = renderer.domElement;
  canvas.className = 'hero-3d';
  canvas.setAttribute('aria-hidden', 'true');

  const world = new THREE.Scene();
  world.fog = new THREE.FogExp2('#100e28', 0.06);

  const camera = new THREE.PerspectiveCamera(28, 5 / 4, 0.05, 60);

  // --- Room ------------------------------------------------------------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), std(C.floor, 1));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  world.add(floor);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(30, 10), std(C.wall, 0.95));
  wall.position.set(0, 3, -1.25);
  wall.receiveShadow = true;
  world.add(wall);

  // Window with the night sky (stars and pixel hills, like the avatar).
  const sky = canvasTexture(512, 384, drawNightSky);
  const win = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: sky.texture, toneMapped: false }));
  win.add(pane);
  const frameMat = std('#1a1f3a', 0.6);
  [
    [1.6, 0.06, 0, 0.58],
    [1.6, 0.06, 0, -0.58],
    [0.06, 1.2, -0.78, 0],
    [0.06, 1.2, 0.78, 0],
    [0.04, 1.1, 0, 0],
  ].forEach(([w, h, x, y]) => {
    const bar = box(w, h, 0.06, frameMat);
    bar.position.set(x, y, 0.03);
    win.add(bar);
  });
  win.scale.setScalar(0.75);
  win.position.set(-1.25, 2.05, -1.24);
  world.add(win);
  const moonLight = new THREE.PointLight('#8d7bff', 2.5, 4, 2);
  moonLight.position.set(-1.25, 2.0, -0.9);
  world.add(moonLight);

  // --- Desk ------------------------------------------------------------------
  const deskTop = box(2.3, 0.05, 0.9, std(C.desk, 0.55), 0.01);
  deskTop.position.set(0, 0.75, 0);
  world.add(deskTop);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.006, 0.006), glow(C.deskEdge, 2));
  edge.position.set(0, 0.776, 0.452);
  world.add(edge);
  [
    [-1.08, -0.38],
    [1.08, -0.38],
    [-1.08, 0.38],
    [1.08, 0.38],
  ].forEach(([x, z]) => {
    const leg = box(0.05, 0.73, 0.05, std(C.dark, 0.8));
    leg.position.set(x, 0.365, z);
    world.add(leg);
  });

  // --- Monitor -----------------------------------------------------------------
  const dash = canvasTexture(960, 540, (ctx) => drawCode(ctx, 0));
  const monitor = new THREE.Group();
  const bezel = box(1.2, 0.7, 0.04, std(C.device, 0.5), 0.014);
  monitor.add(bezel);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.14, 0.64),
    new THREE.MeshBasicMaterial({ map: dash.texture, toneMapped: false }),
  );
  screen.position.z = 0.021;
  monitor.add(screen);
  monitor.position.set(0.05, 1.36, -0.25);
  world.add(monitor);
  const neck = box(0.06, 0.5, 0.04, std(C.desk, 0.5));
  neck.position.set(0.05, 1.0, -0.29);
  world.add(neck);
  const foot = box(0.3, 0.015, 0.2, std(C.device, 0.5), 0.005);
  foot.position.set(0.05, 0.783, -0.27);
  world.add(foot);
  const screenLight = new THREE.RectAreaLight('#5a82ff', 4, 1.14, 0.64);
  screenLight.position.set(0.05, 1.36, -0.22);
  screenLight.lookAt(0.05, 1.36, 2);
  world.add(screenLight);

  // --- Phone on its stand -----------------------------------------------------------
  const phoneTex = canvasTexture(256, 480, drawPhone);
  const phone = new THREE.Group();
  phone.add(box(0.13, 0.25, 0.012, std(C.device, 0.4), 0.012));
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.115, 0.215),
    new THREE.MeshBasicMaterial({ map: phoneTex.texture, toneMapped: false }),
  );
  phoneScreen.position.z = 0.0065;
  phone.add(phoneScreen);
  phone.position.set(-0.78, 0.92, -0.12);
  phone.rotation.set(-0.12, 0.35, 0);
  world.add(phone);
  const phoneStand = box(0.1, 0.05, 0.08, std('#1a1f3a'), 0.01);
  phoneStand.position.set(-0.78, 0.8, -0.1);
  world.add(phoneStand);
  const phoneGlow = new THREE.PointLight('#6e5aff', 0.8, 0.9, 2);
  phoneGlow.position.set(-0.74, 0.95, 0.02);
  world.add(phoneGlow);

  // --- Keyboard and mouse ---------------------------------------------------------
  const keyboard = box(0.62, 0.018, 0.19, std('#1d2342', 0.6), 0.008);
  keyboard.position.set(0.05, 0.784, 0.16);
  world.add(keyboard);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.008, 0.03), std('#232a4d', 0.5), 14 * 4);
  const m = new THREE.Matrix4();
  let k = 0;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 14; col++) {
      m.makeTranslation(-0.255 + col * 0.0393 + 0.05, 0.797, 0.09 + row * 0.042);
      keys.setMatrixAt(k++, m);
    }
  }
  keys.castShadow = true;
  world.add(keys);
  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.035, 24, 16), std('#1d2342', 0.4));
  mouse.scale.set(0.8, 0.45, 1.25);
  mouse.position.set(0.5, 0.785, 0.2);
  mouse.castShadow = true;
  world.add(mouse);

  // --- Mug with steam -------------------------------------------------------------
  const mugMat = std('#1a1830', 0.5);
  const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 32), mugMat);
  mug.position.set(0.66, 0.825, -0.06);
  mug.castShadow = true;
  world.add(mug);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 12, 24, Math.PI), mugMat);
  handle.position.set(0.708, 0.83, -0.06);
  handle.rotation.z = -Math.PI / 2;
  world.add(handle);
  const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.04, 24), std('#2a1a10', 0.3));
  coffee.rotation.x = -Math.PI / 2;
  coffee.position.set(0.66, 0.868, -0.06);
  world.add(coffee);

  // --- Desk lamp, its light and the beam -------------------------------------------------
  const lampMat = std('#24223a', 0.45, 0.4);
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.025, 32), lampMat);
  lampBase.position.set(0.98, 0.787, -0.18);
  lampBase.castShadow = true;
  world.add(lampBase);
  const joint = (a: THREE.Vector3, b: THREE.Vector3) => {
    const len = a.distanceTo(b);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 12), lampMat);
    arm.position.copy(a).add(b).multiplyScalar(0.5);
    arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    arm.castShadow = true;
    world.add(arm);
  };
  const p0 = new THREE.Vector3(0.98, 0.8, -0.18);
  const p1 = new THREE.Vector3(1.04, 1.32, -0.3);
  const p2 = new THREE.Vector3(0.76, 1.42, -0.08);
  joint(p0, p1);
  joint(p1, p2);
  const bulbPos = new THREE.Vector3(0.72, 1.36, -0.05);
  const lampTarget = new THREE.Vector3(0.38, 0.775, 0.1);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.16, 32, 1, true), std('#34304c', 0.5, 0.3));
  shade.material.side = THREE.DoubleSide;
  shade.position.copy(bulbPos).add(new THREE.Vector3(0.03, 0.05, -0.01));
  shade.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), lampTarget.clone().sub(bulbPos).normalize().negate());
  shade.castShadow = true;
  world.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), glow(C.bulb, 3));
  bulb.position.copy(bulbPos);
  world.add(bulb);

  const lamp = new THREE.SpotLight(C.warm, 9, 4, 0.6, 0.8, 2);
  lamp.position.copy(bulbPos);
  lamp.target.position.copy(lampTarget);
  world.add(lamp, lamp.target);

  // Visible beam: an additive cone with a gradient that fades towards the desk.
  const beamLength = bulbPos.distanceTo(lampTarget);
  const beamTex = canvasTexture(4, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,215,160,0.55)');
    g.addColorStop(1, 'rgba(255,180,107,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  });
  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, beamLength, 48, 1, true),
    new THREE.MeshBasicMaterial({
      map: beamTex.texture,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
  );
  beam.position.copy(bulbPos).lerp(lampTarget, 0.5);
  beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bulbPos.clone().sub(lampTarget).normalize());
  world.add(beam);

  // --- Chair and the person from behind ------------------------------------------------
  const person = new THREE.Group();
  const chairBack = box(0.42, 0.4, 0.08, std('#13163a', 0.8), 0.06);
  chairBack.position.set(0, 0.86, 0.14);
  person.add(chairBack);
  const stripe = glow(C.purple, 1.6);
  [-0.26, 0.26].forEach((x) => {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.32, 0.012), stripe);
    s.position.set(x * 0.72, 0.86, 0.185);
    person.add(s);
  });
  const seat = box(0.56, 0.08, 0.5, std(C.chair, 0.8), 0.03);
  seat.position.set(0, 0.55, -0.12);
  person.add(seat);
  const post = box(0.05, 0.3, 0.05, std(C.dark));
  post.position.set(0, 0.36, -0.12);
  person.add(post);
  // The developer: a rigged CC0 character (Quaternius, public/models/developer.v1.glb),
  // posed in code: sitting, leaning a little towards the screen, both hands on the
  // keyboard. Recoloured to the palette: navy hoodie, dark jeans, brown hair.
  const gltf = await new GLTFLoader().loadAsync('/models/developer.v1.glb');
  const character = gltf.scene;
  const RECOLOUR: Record<string, string> = {
    Purple: '#2f3680',
    White: '#c9cbe0',
    LightBlue: '#24335e',
    Skin: '#c99474',
    Hair: '#241812',
    Eyebrows: '#2a1d18',
    Eye: '#1a1a22',
  };
  character.traverse((obj) => {
    const mesh = obj as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    mesh.material = materials.map(
      (m) => new THREE.MeshStandardMaterial({ color: RECOLOUR[m.name] ?? '#2f3680', roughness: 0.9, metalness: 0 }),
    );
    if (!Array.isArray(mesh.material) || mesh.material.length === 1) mesh.material = (mesh.material as THREE.Material[])[0];
    mesh.frustumCulled = false;
  });
  // Standing height ~1.74 m, facing the monitor (the model looks down +Z).
  character.updateMatrixWorld(true);
  const standing = new THREE.Box3().setFromObject(character, true);
  character.scale.setScalar(1.74 / (standing.max.y - standing.min.y));
  character.rotation.y = Math.PI;
  person.add(character);

  // GLTFLoader strips reserved characters from node names ("UpperLeg.L" → "UpperLegL").
  const bone = (name: string) => {
    const found =
      character.getObjectByName(name) ?? character.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
    if (!found) throw new Error(`developer.v1.glb: bone ${name} not found`);
    return found as THREE.Bone;
  };
  const worldPos = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const local = (x: number, y: number, z: number) => person.localToWorld(new THREE.Vector3(x, y, z));
  /** Turns `b` so that its child `child` points at `target` (world space). */
  const aim = (b: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) => {
    person.updateMatrixWorld(true);
    const from = worldPos(child).sub(worldPos(b)).normalize();
    const to = target.clone().sub(worldPos(b)).normalize();
    const delta = new THREE.Quaternion().setFromUnitVectors(from, to);
    const world = b.getWorldQuaternion(new THREE.Quaternion());
    const parent = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(parent.invert().multiply(delta.multiply(world)));
    b.updateMatrixWorld(true);
  };
  /** Rotates `b` by `angle` around a world axis. */
  const turn = (b: THREE.Object3D, axis: THREE.Vector3, angle: number) => {
    person.updateMatrixWorld(true);
    const delta = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    const world = b.getWorldQuaternion(new THREE.Quaternion());
    const parent = b.parent!.getWorldQuaternion(new THREE.Quaternion());
    b.quaternion.copy(parent.invert().multiply(delta.multiply(world)));
    b.updateMatrixWorld(true);
  };

  // Sit: hips on the seat, thighs forward, shins down.
  person.updateMatrixWorld(true);
  const hips = bone('Hips');
  const lift = 0.66 - worldPos(hips).y;
  character.position.set(0, lift, -0.12 - (worldPos(hips).z - person.localToWorld(new THREE.Vector3()).z) - 0.12);
  person.updateMatrixWorld(true);
  (['L', 'R'] as const).forEach((side) => {
    const s = side === 'L' ? 1 : -1;
    // Which side is which after turning the model round: check the bone's world x.
    const upper = bone(`UpperLeg.${side}`);
    const sx = Math.sign(person.worldToLocal(worldPos(upper)).x) || s;
    aim(upper, bone(`LowerLeg.${side}`), local(sx * 0.12, 0.62, -0.55));
    aim(bone(`LowerLeg.${side}`), bone(`Foot.${side}`), local(sx * 0.13, 0.08, -0.6));
  });
  // Lean towards the desk, then arms: elbows by the sides, hands on the keyboard.
  const X = new THREE.Vector3(1, 0, 0);
  turn(bone('Abdomen'), X, -0.1);
  turn(bone('Chest'), X, -0.08);
  const wristRest: Record<string, THREE.Vector3> = {};
  (['L', 'R'] as const).forEach((side) => {
    const upper = bone(`UpperArm.${side}`);
    const sx = Math.sign(person.worldToLocal(worldPos(upper)).x) || 1;
    aim(upper, bone(`LowerArm.${side}`), local(sx * 0.27, 1.0, -0.22));
    wristRest[side] = local(sx * 0.13, 0.84, -0.66);
    aim(bone(`LowerArm.${side}`), bone(`Wrist.${side}`), wristRest[side]);
  });
  turn(bone('Head'), X, -0.12); // looking slightly down at the screen
  const headBone = bone('Head');
  const headRest = headBone.quaternion.clone();
  const lowerArms = (['L', 'R'] as const).map((side) => ({
    side,
    lower: bone(`LowerArm.${side}`),
    wrist: bone(`Wrist.${side}`),
    rest: bone(`LowerArm.${side}`).quaternion.clone(),
  }));

  // Headphones on the head: band, ear cups and the two LEDs, children of the head bone.
  person.updateMatrixWorld(true);
  const headMesh = character.getObjectByName('Casual_Head') as THREE.Object3D | undefined;
  const headBox = new THREE.Box3().setFromObject(headMesh ?? headBone, true);
  const headCentre = headBox.getCenter(new THREE.Vector3());
  const headSize = headBox.getSize(new THREE.Vector3());
  const phones = new THREE.Group();
  const r = Math.max(headSize.x, headSize.z) * 0.56;
  const phoneMat = std('#1a1f38', 0.5);
  const band = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.12, 12, 32, Math.PI), phoneMat);
  phones.add(band);
  const ledMats = [glow(C.cyan, 2.2), glow(C.lilac, 2.2)];
  [-1, 1].forEach((side, i) => {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.42, r * 0.34, 24), phoneMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * r, -r * 0.1, 0);
    phones.add(cup);
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.008, r * 0.45, 0.012), ledMats[i]);
    led.position.set(side * (r + r * 0.18), -r * 0.1, r * 0.2);
    phones.add(led);
    const ledLight = new THREE.PointLight(i ? C.lilac : C.cyan, 0.12, 0.35, 2);
    ledLight.position.set(side * (r + 0.08), -r * 0.1, r * 0.6);
    phones.add(ledLight);
  });
  phones.position.copy(headCentre).add(new THREE.Vector3(0, headSize.y * 0.12, 0));
  world.add(phones);
  headBone.attach(phones); // follows the head from now on
  person.position.set(0.05, 0, 0.95);
  world.add(person);

  // --- Soft fill so the silhouettes read -------------------------------------------------
  world.add(new THREE.HemisphereLight('#4a4fa8', '#120f2c', 1.1));
  const front = new THREE.DirectionalLight('#9aa4ff', 0.55);
  front.position.set(0.5, 2.5, 5);
  world.add(front);
  const rim = new THREE.DirectionalLight('#6e8cff', 0.5);
  rim.position.set(-1, 2, -2);
  world.add(rim);

  // --- Particles: dust in the beam, steam over the mug --------------------------------------
  const soft = canvasTexture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }).texture;
  const points = (count: number, color: string, size: number, opacity: number) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const material = new THREE.PointsMaterial({
      color,
      size,
      map: soft,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const p = new THREE.Points(geometry, material);
    world.add(p);
    return p;
  };
  const DUST = 90;
  const dust = points(DUST, '#ffd7a0', 0.012, 0.8);
  const dustSeed = Array.from({ length: DUST }, () => ({
    t: Math.random(),
    a: Math.random() * Math.PI * 2,
    r: Math.random(),
    s: Math.random() * Math.PI * 2,
  }));
  const STEAM = 24;
  const steam = points(STEAM, '#b8bedb', 0.035, 0.28);

  // --- Post-processing: bloom ---------------------------------------------------------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(world, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.38, 0.5, 0.86);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // --- Sizing, input, visibility -----------------------------------------------------------
  scene.prepend(canvas);
  const resize = () => {
    const { width, height } = scene.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(scene);

  const pointer = { x: 0, y: 0 };
  hero.addEventListener('pointermove', (event) => {
    const box = hero.getBoundingClientRect();
    pointer.x = ((event.clientX - box.left) / box.width) * 2 - 1;
    pointer.y = ((event.clientY - box.top) / box.height) * 2 - 1;
  });
  hero.addEventListener('pointerleave', () => {
    pointer.x = 0;
    pointer.y = 0;
  });

  let visible = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestAnimationFrame(frame);
  }).observe(hero);

  // --- Camera path -----------------------------------------------------------------------
  const target = new THREE.Vector3(0.1, 1.08, -0.2);
  const rest = new THREE.Vector3(0.3, 1.85, 3.85);
  const look = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const smoothPointer = { x: 0, y: 0 };

  const t0 = performance.now();
  let lastScreen = -1;
  let typing = true;
  let first = true;
  function frame(now: number) {
    if (!visible) return;
    const t = (now - t0) / 1000;

    // Almost still: a 2–3° tilt towards the pointer and a very slow sway.
    smoothPointer.x += (pointer.x - smoothPointer.x) * 0.04;
    smoothPointer.y += (pointer.y - smoothPointer.y) * 0.04;
    pos.copy(rest);
    pos.x += smoothPointer.x * 0.2 + Math.sin(t * 0.2) * 0.025;
    pos.y += -smoothPointer.y * 0.1 + Math.sin(t * 0.15) * 0.015;
    look.copy(target);
    camera.position.copy(pos);
    camera.lookAt(look);

    // Lamp flicker, LEDs pulse, screen breathes.
    lamp.intensity = 9 + Math.sin(t * ((Math.PI * 2) / 7)) * 1.2;
    (beam.material as THREE.MeshBasicMaterial).opacity = 0.18 + Math.sin(t * ((Math.PI * 2) / 7)) * 0.03;
    ledMats.forEach((mat, i) => {
      mat.color.set(i ? C.lilac : C.cyan).multiplyScalar(1.2 + Math.sin(t * 2 + i * Math.PI) * 0.5);
    });
    screenLight.intensity = 4 + Math.sin(t * ((Math.PI * 2) / 9)) * 0.8;

    // Code: redraw ~12 times per second; while it types, the hands type and the head reads.
    const tick = Math.floor(t * 12);
    if (tick !== lastScreen) {
      lastScreen = tick;
      typing = drawCode(dash.ctx, t);
      dash.texture.needsUpdate = true;
    }
    // Typing: each forearm lifts the hand a few millimetres, out of step; the head reads.
    lowerArms.forEach(({ lower, rest }, i) => {
      lower.quaternion.copy(rest);
      const tap = typing ? Math.max(0, Math.sin(t * 16 + i * 2.3)) * 0.06 : 0;
      if (tap) lower.rotateX(-tap);
    });
    headBone.quaternion.copy(headRest);
    headBone.rotateX(Math.sin(t * 0.35) * 0.025);
    headBone.rotateY(Math.sin(t * 0.23) * 0.05);

    // Dust drifting inside the beam, steam rising over the mug.
    const dustPos = dust.geometry.attributes.position as THREE.BufferAttribute;
    const dir = lampTarget.clone().sub(bulbPos);
    dustSeed.forEach((d, i) => {
      const along = (d.t + t * 0.012) % 1;
      const radius = 0.05 + along * 0.32 * d.r;
      const p = bulbPos.clone().addScaledVector(dir, along * 0.92);
      p.x += Math.cos(d.a + t * 0.15) * radius;
      p.z += Math.sin(d.a + t * 0.15) * radius;
      p.y += Math.sin(t * 0.4 + d.s) * 0.02;
      dustPos.setXYZ(i, p.x, p.y, p.z);
    });
    dustPos.needsUpdate = true;
    const steamPos = steam.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < STEAM; i++) {
      const life = (t * 0.28 + i / STEAM) % 1;
      steamPos.setXYZ(i, 0.66 + Math.sin(life * 7 + i) * 0.018, 0.88 + life * 0.32, -0.06 + Math.cos(life * 5 + i) * 0.01);
    }
    steamPos.needsUpdate = true;

    composer.render();
    if (first) {
      first = false;
      scene.classList.add('is-three');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
