/**
 * Phase 6 comparison: the hero scene rendered with Three.js (?scene=three).
 *
 * The illustration is not remodelled: each depth layer of hero-scene.svg
 * becomes a textured plane in a real 3D space, so the style is exactly the
 * same. On top of that, things a flat SVG cannot do: a camera that follows the
 * pointer and pulls back on scroll, dust floating in the lamp beam, twinkling
 * stars, rising steam, and the screen's light and bars animated in 3D.
 *
 * Loaded on demand (dynamic import) only on desktop, with a fine pointer,
 * WebGL and no reduced motion. Until the first frame is drawn, and whenever
 * anything fails, the CSS scene stays visible.
 */
import * as THREE from 'three';

/** SVG user units → world units. The SVG is 1000 × 800, centred on the origin. */
const U = 100;
const toWorld = (x: number, y: number) => new THREE.Vector2((x - 500) / U, (400 - y) / U);

/** Camera distance. A plane at z is scaled by (D - z) / D so the resting view matches the flat picture. */
const D = 14;
const FOV = (2 * Math.atan(4 / D) * 180) / Math.PI;

const DEPTH: Record<string, number> = {
  sky: -1.8,
  glow: -1.2,
  desk: -0.5,
  monitor: -0.3,
  props: 0.2,
  chair: 0.9,
  vignette: 1.1,
};
const AVATAR_Z = 0.7;

/** Offset of the `translate(-44 -60)` group every layer is drawn in. */
const OFFSET = { x: -44, y: -60 };
/** The monitor group adds translate(60). */
const MONITOR = { x: OFFSET.x + 60, y: OFFSET.y };

const BARS = [
  { x: 476, h: 30, color: '#89ddff' },
  { x: 500, h: 52, color: '#82aaff' },
  { x: 524, h: 40, color: '#89ddff' },
  { x: 548, h: 68, color: '#82aaff' },
  { x: 572, h: 58, color: '#89ddff' },
  { x: 596, h: 76, color: '#c3e88d' },
];
const BAR_BOTTOM = 428;
const BAR_WIDTH = 14;

const scaleFor = (z: number) => (D - z) / D;

/** Place an SVG point on the layer at depth z. */
function onLayer(x: number, y: number, z: number) {
  const p = toWorld(x, y);
  const k = scaleFor(z);
  return new THREE.Vector3(p.x * k, p.y * k, z);
}

/** Rasterises a standalone SVG string into a texture (data: URI, allowed by the CSP). */
function svgTexture(svg: string, width = 2000, height = 1600): Promise<THREE.CanvasTexture> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 4;
      resolve(texture);
    };
    image.onerror = reject;
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** A soft round sprite texture for glows and particles. */
function dotTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Avatar disc: the photo clipped round, with the site's gradient ring and dark rim. */
function avatarTexture(img: HTMLImageElement) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const ring = ctx.createLinearGradient(0, 0, size, size);
  ring.addColorStop(0, '#82aaff');
  ring.addColorStop(0.45, '#a5b4fc');
  ring.addColorStop(1, '#c792ea');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0c0b22';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 22, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(img, 22, 22, size - 44, size - 44);
  ctx.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export async function startHeroThree(scene: HTMLElement) {
  const layerSvgs = [...scene.querySelectorAll<SVGSVGElement>('.hs-layer[data-layer] svg')];
  const defs = layerSvgs[0]?.querySelector('defs')?.outerHTML ?? '';
  const avatarImg = scene.querySelector<HTMLImageElement>('.hero-avatar-sky img');
  if (!layerSvgs.length) return;

  // Standalone copy of a layer: shared defs, plus CSS to hide what is animated in 3D.
  const standalone = (svg: SVGSVGElement, css: string) =>
    svg.outerHTML
      .replace(/<defs>[\s\S]*?<\/defs>/, '')
      .replace(/(<svg[^>]*>)/, `$1<style>${css}</style>${defs}`)
      .replace(/ class="hs-layer-svg"/, '');

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'hs-three';
  canvas.setAttribute('aria-hidden', 'true');

  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 5 / 4, 0.1, 100);
  camera.position.set(0, 0, D);

  const planeGeometry = new THREE.PlaneGeometry(10, 8);
  const addPlane = (texture: THREE.Texture, z: number, order: number) => {
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(planeGeometry, material);
    mesh.position.z = z;
    mesh.scale.setScalar(scaleFor(z));
    mesh.renderOrder = order;
    world.add(mesh);
    return mesh;
  };

  // --- Illustration layers ---------------------------------------------------
  const hideAnimated = '.hs-steam,.hs-cursor,.hs-bar{opacity:0!important}';
  // The mask must stay visible, or the whole layer disappears with it.
  const onlyLamp = '*{visibility:hidden}.hs-beam,.hs-bulb,mask,mask *{visibility:visible}';
  const noLamp = '.hs-beam,.hs-bulb{visibility:hidden}';
  const layers: Record<string, THREE.Mesh> = {};
  let order = 0;
  for (const svg of layerSvgs) {
    const name = svg.closest<HTMLElement>('.hs-layer')!.dataset.layer!;
    const z = DEPTH[name] ?? 0;
    const css = name === 'props' ? hideAnimated + noLamp : hideAnimated;
    layers[name] = addPlane(await svgTexture(standalone(svg, css)), z, order++);
    if (name === 'props') {
      layers.lamp = addPlane(await svgTexture(standalone(svg, onlyLamp)), z + 0.001, order++);
    }
  }
  const glowMaterial = layers.glow?.material as THREE.MeshBasicMaterial | undefined;
  const lampMaterial = layers.lamp?.material as THREE.MeshBasicMaterial | undefined;

  // --- Chart bars and the blinking cursor, on the monitor layer ---------------
  const monitorZ = DEPTH.monitor + 0.002;
  const k = scaleFor(monitorZ);
  const bars = BARS.map(({ x, h, color }) => {
    const geometry = new THREE.PlaneGeometry((BAR_WIDTH / U) * k, (h / U) * k);
    geometry.translate(0, ((h / U) * k) / 2, 0); // grow from the bottom
    const bar = new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
    );
    bar.position.copy(onLayer(x + MONITOR.x + BAR_WIDTH / 2, BAR_BOTTOM + MONITOR.y, monitorZ));
    bar.renderOrder = 100;
    world.add(bar);
    return bar;
  });
  const cursor = new THREE.Mesh(
    new THREE.PlaneGeometry((3 / U) * k, (16 / U) * k),
    new THREE.MeshBasicMaterial({ color: '#eef0fb', transparent: true, depthWrite: false }),
  );
  cursor.position.copy(onLayer(354 + 1.5 + MONITOR.x, 365 + 8 + MONITOR.y, monitorZ));
  cursor.renderOrder = 100;
  world.add(cursor);

  // --- Avatar, floating in the sky in front of the scene ----------------------
  let avatar: THREE.Mesh | undefined;
  if (avatarImg) {
    if (!avatarImg.complete) await new Promise((r) => avatarImg.addEventListener('load', r, { once: true }));
    const kAvatar = scaleFor(AVATAR_Z);
    avatar = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7 * kAvatar, 2.7 * kAvatar),
      new THREE.MeshBasicMaterial({ map: avatarTexture(avatarImg), transparent: true, depthWrite: false }),
    );
    avatar.position.copy(onLayer(835, 183, AVATAR_Z));
    avatar.renderOrder = 200;
    world.add(avatar);
  }

  // --- Particles -------------------------------------------------------------
  const soft = dotTexture();
  const additive = (color: string, size: number, opacity: number) =>
    new THREE.PointsMaterial({
      color,
      size,
      map: soft,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });

  // Stars: three groups that twinkle out of phase, behind everything.
  const starGroups = [0, 1, 2].map((group) => {
    const positions: number[] = [];
    for (let i = 0; i < 26; i++) {
      const p = onLayer(60 + Math.random() * 880, 40 + Math.random() * 300, -2.4);
      positions.push(p.x, p.y, p.z);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    const points = new THREE.Points(geometry, additive(group === 2 ? '#c792ea' : '#cdd6ff', 0.06, 0.7));
    points.renderOrder = -1;
    world.add(points);
    return points;
  });

  // Dust motes drifting slowly inside the lamp beam (bulb → pool of light, page coordinates).
  const bulb = new THREE.Vector2(787, 392);
  const pool = new THREE.Vector2(640, 537);
  const DUST = 70;
  const dustBase = new Float32Array(DUST * 3);
  const dustSeed = new Float32Array(DUST);
  for (let i = 0; i < DUST; i++) {
    const t = Math.random();
    const spread = 18 + t * 70;
    const x = bulb.x + (pool.x - bulb.x) * t + (Math.random() - 0.5) * spread;
    const y = bulb.y + (pool.y - bulb.y) * t + (Math.random() - 0.5) * spread * 0.4;
    const p = onLayer(x, y, DEPTH.props + 0.05 + Math.random() * 0.25);
    dustBase.set([p.x, p.y, p.z], i * 3);
    dustSeed[i] = Math.random() * Math.PI * 2;
  }
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute('position', new THREE.BufferAttribute(dustBase.slice(), 3));
  const dust = new THREE.Points(dustGeometry, additive('#ffd7a0', 0.045, 0.55));
  dust.renderOrder = 150;
  world.add(dust);

  // Steam: a few particles rising and fading above the mug.
  const STEAM = 18;
  const mug = onLayer(737, 500, DEPTH.props + 0.01);
  const steamGeometry = new THREE.BufferGeometry();
  const steamPositions = new Float32Array(STEAM * 3);
  steamGeometry.setAttribute('position', new THREE.BufferAttribute(steamPositions, 3));
  const steam = new THREE.Points(steamGeometry, additive('#b8bedb', 0.08, 0.25));
  steam.renderOrder = 151;
  world.add(steam);

  // --- Sizing, visibility and input -------------------------------------------
  scene.append(canvas);
  const resize = () => {
    const { width, height } = scene.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  resize();
  new ResizeObserver(resize).observe(scene);

  const pointer = { x: 0, y: 0 };
  const section = scene.closest('section') ?? document.body;
  section.addEventListener('pointermove', (event) => {
    const box = scene.getBoundingClientRect();
    pointer.x = Math.max(-1, Math.min(1, (event.clientX - (box.left + box.width / 2)) / (window.innerWidth / 2)));
    pointer.y = Math.max(-1, Math.min(1, (event.clientY - (box.top + box.height / 2)) / (window.innerHeight / 2)));
  });
  section.addEventListener('pointerleave', () => {
    pointer.x = 0;
    pointer.y = 0;
  });

  let visible = true;
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) requestAnimationFrame(frame);
  }).observe(scene);

  // --- Animation loop ---------------------------------------------------------
  const clock = new THREE.Clock();
  const look = new THREE.Vector3(0, 0, 0);
  let first = true;
  function frame() {
    if (!visible) return;
    const t = clock.getElapsedTime();

    // Camera: follows the pointer with damping, sways a little when idle,
    // and pulls back and up as the hero scrolls away.
    const box = section.getBoundingClientRect();
    const away = Math.max(0, Math.min(1, -box.top / box.height));
    const tx = pointer.x * 0.9 + Math.sin(t * 0.23) * 0.12;
    const ty = -pointer.y * 0.5 + Math.sin(t * 0.17) * 0.08 + away * 1.2;
    camera.position.x += (tx - camera.position.x) * 0.05;
    camera.position.y += (ty - camera.position.y) * 0.05;
    camera.position.z = D + away * 3;
    camera.lookAt(look);
    canvas.style.setProperty('opacity', String(1 - away * 0.45));

    // Light: screen glow breathes, the lamp flickers softly.
    if (glowMaterial) glowMaterial.opacity = 0.75 + Math.sin(t * ((Math.PI * 2) / 9)) * 0.25;
    if (lampMaterial) lampMaterial.opacity = 0.82 + Math.sin(t * ((Math.PI * 2) / 7)) * 0.18;

    // Chart bars rise and fall one after another; the cursor blinks.
    bars.forEach((bar, i) => {
      bar.scale.y = 0.85 + Math.sin(t * ((Math.PI * 2) / 6) - i * 0.7) * 0.15;
    });
    cursor.visible = Math.floor(t / 0.55) % 2 === 0;

    // Avatar floats like its island.
    if (avatar) avatar.position.y = onLayer(835, 183, AVATAR_Z).y + Math.sin(t * ((Math.PI * 2) / 6)) * 0.08;

    // Stars twinkle; dust drifts; steam rises.
    starGroups.forEach((points, i) => {
      (points.material as THREE.PointsMaterial).opacity = 0.35 + Math.sin(t * 0.8 + i * 2.1) * 0.3;
    });
    const dustPos = dustGeometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < DUST; i++) {
      const s = dustSeed[i];
      dustPos.setXYZ(
        i,
        dustBase[i * 3] + Math.sin(t * 0.25 + s) * 0.12,
        dustBase[i * 3 + 1] + Math.sin(t * 0.18 + s * 1.7) * 0.1,
        dustBase[i * 3 + 2],
      );
    }
    dustPos.needsUpdate = true;
    for (let i = 0; i < STEAM; i++) {
      const life = (t * 0.35 + i / STEAM) % 1;
      steamPositions.set(
        [mug.x + Math.sin(life * 6 + i) * 0.05, mug.y + life * 0.45, mug.z],
        i * 3,
      );
    }
    steamGeometry.attributes.position.needsUpdate = true;

    renderer.render(world, camera);
    if (first) {
      first = false;
      scene.classList.add('is-three');
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
