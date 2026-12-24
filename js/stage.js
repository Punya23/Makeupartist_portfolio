/* "Dhruvi" in lip gloss.
   The letters are real geometry (Fraunces Soft Black Italic, inflated). They land one by
   one, then on scroll they move apart, four brides stand between them, and the gloss
   takes the colour of each outfit. Colours and photos come from the .step items in the HTML. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const root = document.documentElement;
const section = document.getElementById('look');
const canvas = document.getElementById('look-canvas');
const foot = section.querySelector('.hero-foot');
const { gsap } = window;

/* The head script sets is-live unless reduced motion is on. If WebGL, GSAP or the
   letters are missing, drop it and the section is a plain list of looks with photos. */
if (root.classList.contains('is-live')) {
  start().catch((err) => {
    console.warn('3D name unavailable, showing the static version.', err);
    root.classList.remove('is-live');
  });
}

const VIEW = 10; // world units from the top to the bottom of the screen, at z = 0
const FOV = 32;

async function start() {
  if (!gsap) throw new Error('GSAP did not load');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;

  // Where each letter goes when a bride steps in: x and y from -1 to 1 across the picture,
  // z towards the viewer, size against its size in the name, and tilt.
  const APART = [
    { x: -0.74, y: 0.62, z: -2.4, size: 1.35, tilt: 0.16 }, // D
    { x: 0.78, y: 0.66, z: -3.0, size: 1.3, tilt: -0.14 }, // h
    { x: -0.98, y: 0.2, z: -1.6, size: 1.25, tilt: -0.2 }, // r
    { x: 1.02, y: 0.22, z: -1.3, size: 1.2, tilt: 0.18 }, // u
    { x: -0.86, y: -0.14, z: 1.7, size: 0.85, tilt: 0.22 }, // v
    { x: 0.9, y: -0.1, z: 2.0, size: 0.85, tilt: -0.16 }, // i
    { x: 0.1, y: 0.86, z: -1.8, size: 1.2, tilt: 0 }, // the dot
  ];

  const steps = gsap.utils.toArray('.step', section);
  const textures = new THREE.TextureLoader();
  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('../assets/3d/dhruvi.glb', import.meta.url).href);

  /* ---------- Light: a makeup mirror's worth of soft panels ---------- */
  const scene = new THREE.Scene();
  scene.environment = softboxes(renderer);
  const key = new THREE.DirectionalLight('#ffffff', 1.5);
  key.position.set(-3, 5, 6);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 60);
  camera.position.z = VIEW / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));

  /* ---------- Letters ---------- */
  const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();
  const gloss = new THREE.MeshPhysicalMaterial({ color: css(section, '--gloss'), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.035 });
  gltf.scene.updateMatrixWorld(true);
  const meshes = [];
  gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const letters = meshes.sort((a, b) => a.name.localeCompare(b.name)).map((mesh) => {
    const box = new THREE.Box3().setFromObject(mesh);
    const home = box.getCenter(new THREE.Vector3()); // place in the word, in em
    const size = box.getSize(new THREE.Vector3());
    const pivot = new THREE.Group();
    mesh.material = gloss;
    pivot.add(mesh);
    mesh.position.sub(home);
    scene.add(pivot);
    return { pivot, home, size, name: { x: 0, y: 0, s: 1 }, land: 0, apart: 0, spin: 0 };
  });
  const dot = letters.at(-1);

  /* ---------- Brides ---------- */
  const brides = steps.map((el, i) => {
    const img = el.querySelector('img');
    // The name does not wait for photos; each goes to the GPU on arrival, so scrolling never stalls on it.
    const map = textures.load(img.src, (t) => renderer.initTexture(t));
    map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
    );
    mesh.renderOrder = i;
    scene.add(mesh);
    return { mesh, aspect: img.getAttribute('width') / img.getAttribute('height'), bust: el.hasAttribute('data-bust'), in: 0, out: 0 };
  });

  /* ---------- Scroll timeline: 1.3 units per bride ---------- */
  const STEP = 1.3;
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut' } });
  tl.to(section, { '--veil': 1, duration: 0.3 }, 0.3);
  tl.to(foot, { autoAlpha: 0, y: -40, duration: 0.25, ease: 'power1.in' }, 0.04);
  letters.forEach((l, i) => tl.to(l, { apart: 1, duration: 0.75, ease: 'power2.inOut' }, 0.1 + i * 0.02));
  steps.forEach((el, k) => {
    const t = k * STEP + 0.12;
    const shade = new THREE.Color(css(el, '--gloss'));
    tl.to(gloss.color, { r: shade.r, g: shade.g, b: shade.b, duration: 0.6 }, t);
    tl.to(section, { '--page': css(el, '--page'), duration: 0.6 }, t);
    letters.forEach((l, i) => tl.to(l, { spin: (k + 1) * Math.PI * 2 * (i % 2 ? -1 : 1), duration: 0.8 }, t + i * 0.025));
    tl.to(brides[k], { in: 1, duration: 0.7, ease: 'power3.out' }, t + 0.12);
    if (k) tl.to(brides[k - 1], { out: 1, duration: 0.45, ease: 'power2.in' }, t);
    tl.fromTo(el, { autoAlpha: 0, y: 28 }, { autoAlpha: 1, y: 0, duration: 0.22, ease: 'power2.out' }, t + 0.5);
    if (k < steps.length - 1) tl.to(el, { autoAlpha: 0, y: -18, duration: 0.18, ease: 'power2.in' }, t + STEP - 0.12);
  });
  tl.to({}, { duration: 0.4 }); // rest on the last look

  /* ---------- Opening, second by second (runs once, on the clock) ---------- */
  const opening = gsap.timeline({ paused: true });
  letters.slice(0, -1).forEach((l, i) => opening.to(l, { land: 1, duration: 1.15, ease: 'back.out(1.5)' }, 0.1 + i * 0.16));
  opening.to(dot, { land: 1, duration: 0.95, ease: 'bounce.out' }, 1.35); // the bindi lands last

  /* ---------- Layout ---------- */
  const size = { w: 0, h: 0, wide: false };
  let dpr = Math.min(devicePixelRatio || 1, 2);
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    Object.assign(size, { w, h, wide: w > h * 1.05 }); // same switch as the CSS
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    setName();
  }

  // Phones: Dh / ru / vi, stacked as large as they go. Wide screens: one line.
  function setName() {
    const rows = size.wide ? [[0, 1, 2, 3, 4, 5, 6]] : [[0, 1], [2, 3], [4, 5, 6]];
    const unit = VIEW / size.h, W = size.w * unit;
    const top = VIEW / 2 - 68 * unit;
    const bottom = VIEW / 2 - Math.min(size.wide ? size.h * 0.74 : size.h, foot.offsetTop - 20) * unit;
    const lead = 0.03; // em between rows
    const lines = rows.map((row) => {
      const left = Math.min(...row.map((i) => letters[i].home.x - letters[i].size.x / 2));
      const right = Math.max(...row.map((i) => letters[i].home.x + letters[i].size.x / 2));
      const low = Math.min(...row.map((i) => letters[i].home.y - letters[i].size.y / 2));
      const high = Math.max(...row.map((i) => letters[i].home.y + letters[i].size.y / 2));
      return { row, mid: (left + right) / 2, low, high, wide: right - left };
    });
    const widest = Math.max(...lines.map((l) => l.wide));
    lines.forEach((l) => { l.k = Math.min(1.2, widest / l.wide); }); // shorter rows are set larger, like a poster
    const tall = lines.reduce((sum, l) => sum + (l.high - l.low) * l.k, 0) + lead * (lines.length - 1);
    const s = Math.min((W * 0.9) / widest, (top - bottom) / tall);
    let y = (top + bottom) / 2 + (tall * s) / 2;
    lines.forEach((l) => {
      const e = s * l.k;
      l.row.forEach((i) => Object.assign(letters[i].name, { x: (letters[i].home.x - l.mid) * e, y: y - (l.high - letters[i].home.y) * e, s: e }));
      y -= (l.high - l.low) * e + lead * s;
    });
  }

  /* ---------- Frame ---------- */
  const sway = { x: 0, y: 0 };
  let lean = 0;
  const mix = (a, b, t) => a + (b - a) * t;
  function pose(time) {
    const W = (size.w / size.h) * VIEW;
    const cx = size.wide ? W * 0.21 : 0; // words sit on the left on wide screens
    const half = Math.min(W / 2, VIEW * 0.42);
    const clear = size.wide ? (34 * VIEW) / size.h : 0; // keep the letters under the menu, which is tall on a sideways phone
    letters.forEach((l, i) => {
      const n = l.name, a = APART[i], m = l.apart, off = 1 - l.land;
      const drop = l === dot ? off * VIEW * 0.9 : -off * VIEW * 0.75;
      l.pivot.position.set(
        mix(n.x, cx + a.x * half, m),
        mix(n.y, a.y * VIEW * 0.5 - clear, m) + drop + Math.sin(time * 0.8 + i * 1.1) * mix(0.03, 0.09, m),
        mix(0, a.z, m),
      );
      l.pivot.scale.setScalar(n.s * mix(1, a.size * (size.wide ? 0.78 : 1), m));
      l.pivot.rotation.set(
        lean + sway.y * 0.18 + (l === dot ? 0 : off * 1.6),
        l.spin + sway.x * 0.3 + Math.sin(time * 0.5 + i * 0.9) * 0.14,
        a.tilt * m,
      );
    });
    brides.forEach((b) => {
      b.mesh.visible = b.in > 0 && b.out < 1;
      if (!b.mesh.visible) return;
      // Portraits that the camera cropped at the sides run off the screen; full figures stand in it.
      let h = b.bust ? gsap.utils.clamp(VIEW * 0.6, VIEW * 0.84, (W * 1.14) / b.aspect) : VIEW * 0.8;
      if (size.wide) h = VIEW * (b.bust ? 0.84 : 0.92);
      const s = mix(0.94, 1, b.in) * mix(1, 0.93, b.out);
      b.mesh.scale.set(h * b.aspect * s, h * s, 1);
      b.mesh.position.set(cx + sway.x * -0.12, -VIEW / 2 + (h * s) / 2 - (1 - b.in) * h * 1.02 - 0.05, 0.2);
      b.mesh.material.opacity = 1 - b.out;
    });
  }

  let progress = -1, visible = true, last = 0, slow = 0, frames = 0;
  function scrollTarget() {
    const r = section.getBoundingClientRect();
    return gsap.utils.clamp(0, 1, -r.top / (r.height - innerHeight));
  }
  function frame(ms) {
    const dt = Math.min((ms - last) / 1000 || 0.016, 0.1);
    last = ms;
    const want = scrollTarget(), was = progress;
    // Frame-rate independent catch-up: smooth on a flick, never laggy.
    progress = was < 0 ? want : was + (want - was) * (1 - Math.exp(-dt * 7));
    if (Math.abs(want - progress) < 0.0002) progress = want;
    tl.progress(progress);
    // Letters lean into a scroll and settle back.
    const speed = was < 0 ? 0 : (progress - was) / dt;
    lean += (gsap.utils.clamp(-0.45, 0.45, speed * 1.6) - lean) * (1 - Math.exp(-dt * 5));
    scene.environmentRotation.y = Math.sin(progress * 14 + ms * 0.0003) * 0.6; // highlights slide along the gloss
    pose(ms / 1000);
    renderer.render(scene, camera);

    // Phones that cannot hold ~45fps get fewer pixels, not fewer frames.
    if (++frames > 30 && dt > 0.022) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.35); slow = 0; resize(); }
  }
  const sync = () => renderer.setAnimationLoop(visible && !document.hidden ? frame : null);

  resize();
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  watch.observe(foot); // its height changes when the web font arrives
  new IntersectionObserver((entries) => { visible = entries.at(-1).isIntersecting; sync(); }).observe(section);
  document.addEventListener('visibilitychange', sync);
  // Phones drop the GPU context of background tabs. Three re-uploads the rest; the baked light is ours to redo.
  canvas.addEventListener('webglcontextrestored', () => { scene.environment = softboxes(renderer); });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    gsap.to(sway, { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1, duration: 1.2, overwrite: true });
  }, { passive: true });

  await renderer.compileAsync(scene, camera);
  root.classList.add('is-ready');
  // Arriving mid-page (refresh, back button): skip the opening.
  if (scrollTarget() > 0.02) opening.progress(1); else opening.play();
  sync();
}

function softboxes(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color('#5d2a30');
  const panel = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel('#ffffff', 10, 3, 9, -6, 4, 6);
  panel('#ffe9e2', 5, 8, 3, 2, 9, 2);
  panel('#ffd9cf', 3, 3, 7, 8, 0, 3);
  panel('#ffffff', 2, 9, 2, 0, -7, 5);
  panel('#ffb7a8', 0.6, 8, 8, 0, 0, -9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(s, 0.02).texture;
  pmrem.dispose();
  return env;
}
