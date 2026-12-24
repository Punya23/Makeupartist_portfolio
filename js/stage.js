/* The look, applied live.
   One marble bust (Harriet Hosmer's Zenobia, c.1859, scanned by Three D Scans).
   Scrolling the #look section scrubs one GSAP timeline: skin, eyes, cheeks,
   lips, hair, jewellery. Nothing is pre-rendered; makeup is painted in the shader. */

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const root = document.documentElement;
const section = document.getElementById('look');
const canvas = document.getElementById('look-canvas');
const { gsap } = window;

/* The head script sets is-live unless reduced motion is on. If WebGL, GSAP or the
   model is missing, drop it and the section is a plain list of steps with a picture. */
if (root.classList.contains('is-live')) {
  start().catch((err) => {
    console.warn('3D look unavailable, showing the static version.', err);
    root.classList.remove('is-live');
  });
}

async function start() {
  if (!gsap) throw new Error('GSAP did not load');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });

  const base = new URL('../assets/3d/', import.meta.url);
  const [gltf, makeup, buds] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(new URL('bride.glb', base).href),
    new THREE.TextureLoader().loadAsync(new URL('makeup.webp', base).href),
    fetch(new URL('gajra.json', base)).then((r) => { if (!r.ok) throw new Error(`gajra ${r.status}`); return r.json(); }),
  ]);

  /* ---------- Scene ---------- */
  let dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false; // bust and key light never move; the camera does
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.environment = softboxes(renderer);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 60);

  const key = new THREE.DirectionalLight('#fff5ec', 0);
  key.position.set(-3.2, 4.2, 4.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2, bottom: -2.6, near: 1, far: 13 });
  const rim = new THREE.DirectionalLight('#ffe0d8', 0);
  rim.position.set(4, 2.6, -4.5);
  rim.castShadow = true; // otherwise it lights the far side of the nose
  rim.shadow.mapSize.set(512, 512);
  rim.shadow.normalBias = 0.03;
  rim.shadow.camera.copy(key.shadow.camera);
  const fill = new THREE.DirectionalLight('#ffe9dc', 0);
  fill.position.set(2.2, -0.4, 6);
  const back = new THREE.DirectionalLight('#fff4ea', 0);
  back.position.set(-3.5, 3, -5);
  scene.add(key, rim, back, fill);

  /* ---------- Bust ---------- */
  const u = {
    uMakeup: { value: makeup }, uDequant: { value: new THREE.Matrix4() },
    uSkin: { value: 0 }, uBrow: { value: 0 }, uShadow: { value: 0 }, uLiner: { value: 0 },
    uBlush: { value: 0 }, uLips: { value: 0 }, uHair: { value: 0 }, uGold: { value: 0 }, uCloth: { value: 0 },
  };
  makeup.colorSpace = THREE.NoColorSpace;
  makeup.anisotropy = 4;

  let mesh;
  gltf.scene.traverse((o) => { if (o.isMesh) mesh = o; });
  mesh.geometry.setAttribute('aPart', mesh.geometry.attributes.color);
  mesh.geometry.deleteAttribute('color');
  mesh.material = bustMaterial(u);
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(gltf.scene);
  gltf.scene.updateMatrixWorld(true);
  u.uDequant.value.copy(mesh.matrixWorld);

  const gajra = jasmine(buds);
  scene.add(gajra.mesh);

  /* ---------- Camera moves ---------- */
  // Every shot: which side, how far, where it looks, how the bust sits in frame, and
  // how far it backs off on squarer screens (room).
  const light = { on: 0 };
  const sway = { x: 0, y: 0 };
  let wide = false;

  const shots = {
    hero: { yaw: -0.36, pitch: -0.02, dist: 7.7, x: 0, y: -0.28, z: -0.6, lift: 0.125, room: 1 },
    skin: { yaw: 0.3, pitch: -0.08, dist: 5.6, x: 0, y: -0.02, z: -0.2, lift: -0.1, room: 0 },
    eyes: { yaw: -0.2, pitch: -0.12, dist: 3.5, x: 0, y: 0.02, z: 0, lift: -0.08, room: 0 },
    face: { yaw: 0.34, pitch: -0.1, dist: 4.1, x: 0, y: -0.2, z: 0, lift: -0.1, room: 0 },
    lips: { yaw: 0.02, pitch: -0.14, dist: 3.3, x: 0, y: -0.24, z: 0, lift: -0.08, room: 0 },
    hair: { yaw: 2.72, pitch: 0.1, dist: 6.9, x: -0.05, y: 0.12, z: -0.95, lift: -0.09, room: 0.3 },
    gold: { yaw: 5.78, pitch: 0.0, dist: 6.2, x: 0, y: 0.18, z: -0.4, lift: -0.08, room: 0.3 },
    full: { yaw: 6.06, pitch: -0.03, dist: 8.8, x: 0, y: -0.36, z: -0.6, lift: -0.075, room: 0.5 },
  };

  const cam = { ...shots.hero };

  /* ---------- Timeline: one unit of time is one step of scroll ---------- */
  const steps = gsap.utils.toArray('.step', section);
  const tl = gsap.timeline({ paused: true, defaults: { ease: 'sine.inOut', duration: 1 } });
  const to = (name, at, d = 0.7) => tl.to(cam, { ...shots[name], duration: d }, at);
  const paint = (name, at, d = 0.5) => tl.to(u[name], { value: 1, duration: d, ease: 'none' }, at);
  tl.to('.hero', { autoAlpha: 0, y: -60, duration: 0.32, ease: 'power1.in' }, 0.06);

  to('skin', 0.1); paint('uSkin', 0.45, 0.65);
  to('eyes', 1.25, 0.6); paint('uBrow', 1.7, 0.3); paint('uShadow', 1.85, 0.4); paint('uLiner', 2.12, 0.35);
  to('face', 2.6, 0.55); paint('uBlush', 2.95, 0.45);
  to('lips', 3.4, 0.4); paint('uLips', 3.62, 0.5);
  to('hair', 4.2, 0.9); paint('uHair', 4.45, 0.6); tl.to(gajra.grow, { value: 1, duration: 0.6, ease: 'none' }, 4.75);
  to('gold', 5.65, 0.9); paint('uGold', 5.95, 0.45); paint('uCloth', 6.1, 0.6);
  to('full', 6.85, 0.75);
  tl.to(section, { '--dawn': 1, duration: 0.6, ease: 'none' }, 6.95);

  // Captions hold still while their step is painted, then hand over.
  const cues = [0.42, 1.6, 2.85, 4.4, 5.95, 7.25];
  steps.forEach((el, i) => {
    tl.fromTo(el, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.2, ease: 'power2.out' }, cues[i]);
    if (cues[i + 1]) tl.to(el, { autoAlpha: 0, y: -18, duration: 0.16, ease: 'power2.in' }, cues[i + 1] - 0.28);
  });
  tl.to({}, { duration: 0.35 }, 7.65); // rest on the finished look

  /* ---------- Opening, second by second (runs once, on the clock) ---------- */
  const intro = gsap.timeline({ paused: true });
  const from = { ...shots.hero, yaw: -3.05, dist: 8.8 }; // back to camera, bun first
  const opening = { t: 0 };
  intro
    .to(light, { on: 1, duration: 2.6, ease: 'power2.inOut' }, 0) //        0.0s light comes up on the bun
    .to(opening, { t: 1, duration: 3.4, ease: 'power3.inOut' }, 0.15) //    0.2s she turns to face you

  /* ---------- Frame ---------- */
  const pose = { ...cam };
  function place(time) {
    // During the opening, blend from the turned-away pose into wherever scroll says we are.
    for (const k in pose) pose[k] = from[k] + (cam[k] - from[k]) * opening.t;
    const yaw = pose.yaw + sway.x * 0.09 + Math.sin(time * 0.35) * 0.025;
    const pitch = pose.pitch + sway.y * 0.05 + Math.sin(time * 0.27) * 0.008;
    // Framed for a 390x844 phone. Narrower screens step back; so do squarer ones, where the
    // name is taller relative to the page, for the shots that leave it room.
    const squat = camera.aspect / 0.462;
    const d = pose.dist * (wide ? 1.05 : 1.34 * Math.max(1, 1 / squat, 1 + (squat - 1) * pose.room));
    camera.position.set(
      pose.x + Math.sin(yaw) * Math.cos(pitch) * d,
      pose.y + Math.sin(pitch) * d,
      pose.z + Math.cos(yaw) * Math.cos(pitch) * d,
    );
    camera.lookAt(pose.x, pose.y, pose.z);
    // Slide the picture, not the camera, so text always has its own space.
    const w = size.w, h = size.h;
    camera.setViewOffset(w, h, wide ? -w * 0.19 : 0, (wide ? -0.03 : -pose.lift) * h, w, h);
  }

  const size = { w: 0, h: 0 };
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h || (w === size.w && h === size.h)) return;
    size.w = w; size.h = h;
    wide = w > h * 1.05;
    camera.aspect = w / h;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
  }
  new ResizeObserver(resize).observe(canvas);
  resize();

  let progress = -1, visible = true, last = 0, slow = 0, frames = 0;
  function scrollTarget() {
    const r = section.getBoundingClientRect();
    return gsap.utils.clamp(0, 1, -r.top / (r.height - innerHeight));
  }
  function frame(ms) {
    const dt = Math.min((ms - last) / 1000 || 0.016, 0.1);
    last = ms;
    const want = scrollTarget();
    // Frame-rate independent catch-up: smooth on a flick, never laggy.
    progress = progress < 0 ? want : progress + (want - progress) * (1 - Math.exp(-dt * 7));
    if (Math.abs(want - progress) < 0.0002) progress = want;
    tl.progress(progress);
    root.classList.toggle('past-hero', progress > 0.03);
    root.classList.toggle('is-dawn', progress > 0.918);

    const l = light.on;
    key.intensity = 2.5 * l; fill.intensity = 0.85 * l; rim.intensity = 1.9 * l; back.intensity = 0.4 + 1.7 * l;
    scene.environmentIntensity = 0.08 + 0.5 * l;
    gajra.update();
    place(ms / 1000);
    renderer.render(scene, camera);

    // Phones that cannot hold ~45fps get fewer pixels, not fewer frames.
    if (++frames > 30 && dt > 0.022) slow++; else slow = Math.max(0, slow - 0.5);
    if (slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - 0.35); slow = 0; renderer.setPixelRatio(dpr); renderer.setSize(size.w, size.h, false); }
  }
  const sync = () => renderer.setAnimationLoop(visible && !document.hidden ? frame : null);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; sync(); }).observe(section);
  document.addEventListener('visibilitychange', sync);
  // Phones drop the GPU context of background tabs. Three re-uploads the model; what we baked is ours to redo.
  canvas.addEventListener('webglcontextrestored', () => { scene.environment = softboxes(renderer); renderer.shadowMap.needsUpdate = true; });

  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    gsap.to(sway, { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1, duration: 1.2, overwrite: true });
  }, { passive: true });

  await renderer.compileAsync(scene, camera);
  root.classList.add('is-ready');
  // Arriving mid-page (refresh, back button): skip the opening.
  if (scrollTarget() > 0.02) intro.progress(1); else intro.play();
  sync();
}

/* Reflections come from four glowing panels, like a makeup artist's softboxes. */
function softboxes(renderer) {
  const s = new THREE.Scene();
  const panel = (color, power, w, h, x, y, z) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new THREE.Color('#2b1c1c');
  panel('#fff3e6', 9, 5, 7, -7, 4, 6);
  panel('#ffe1d6', 4, 3, 8, 8, 2, 2);
  panel('#ffffff', 5, 9, 2.5, 0, 9, -1);
  panel('#ffeee6', 4, 6, 6, 2, 3, -9);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(s, 0.03).texture;
  pmrem.dispose();
  return env;
}

function bustMaterial(u) {
  const c = (hex) => ({ value: new THREE.Color(hex) });
  Object.assign(u, {
    cMarble: c('#e9e2de'), cVein: c('#b9aca8'), cSkin: c('#d6a586'), cSkinDeep: c('#ad7459'),
    cLips: c('#9c1228'), cShadow: c('#6e2320'), cShimmer: c('#ffc79c'), cInk: c('#0d0607'), cBrow: c('#2a1510'),
    cBlush: c('#b8433f'), cGlow: c('#ffd9b0'), cHair: c('#160c0a'), cGold: c('#e2a63c'), cCloth: c('#a00c26'),
  });
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aPart; uniform mat4 uDequant; varying vec4 vPart; varying vec3 vP; varying vec3 vN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aPart; vP = (uDequant * vec4(position, 1.)).xyz; vN = objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uMakeup;
        uniform float uSkin, uBrow, uShadow, uLiner, uBlush, uLips, uHair, uGold, uCloth;
        uniform vec3 cMarble, cVein, cSkin, cSkinDeep, cLips, cShadow, cShimmer, cInk, cBrow, cBlush, cGlow, cHair, cGold, cCloth;
        varying vec4 vPart; varying vec3 vP; varying vec3 vN;
        float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
          return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
        // p: how much is applied. t: where on the stroke this pixel sits (0 first, 1 last).
        float stroke(float p, float t) { return smoothstep(0., .22, p * 1.22 - t); }
        float gRough, gMetal, gEdge;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ao = vPart.r;
        // How much of this pixel belongs to each part; always adds up to 1, so borders stay clean
        vec3 part = smoothstep(.3, .7, vPart.gba);
        part /= max(1., part.x + part.y + part.z);
        float isHair = part.x, isGold = part.y, isCloth = part.z, isSkin = 1. - isHair - isGold - isCloth;
        float n1 = noise(vP * 3.1), n2 = noise(vP * 9. + n1 * 3.);

        // Bare stone, faintly veined
        float vein = pow(1. - abs(sin((vP.x * 1.7 + vP.y * 2.3 + vP.z) * 2. + n1 * 5. + n2 * 1.4)), 9.);
        vec3 stone = mix(cMarble, cVein, vein * .45 + (n2 - .5) * .12), col = stone;
        float stoneRough = .42 + n2 * .12;
        gRough = stoneRough; gMetal = 0.;

        // Straight-on projection of the painted makeup map
        vec2 f = vec2(vP.x, vP.y * .9945 + vP.z * .1045) / 1.24 + .5;
        float facing = smoothstep(.05, .35, vN.z) * step(-.75, vP.z) * isSkin * step(0., f.x) * step(f.x, 1.) * step(0., f.y) * step(f.y, 1.);
        vec3 A = texture2D(uMakeup, vec2(f.x * .5, f.y)).rgb * facing;
        vec3 B = texture2D(uMakeup, vec2(.5 + f.x * .5, f.y)).rgb * facing;
        float side = abs(f.x - .474);

        // Skin, blended down from the forehead
        float s = stroke(uSkin, clamp((.62 - vP.y) / 1.9, 0., 1.));
        col = mix(col, mix(cSkinDeep, cSkin, smoothstep(.1, .8, ao)) * (.96 + n2 * .06), s);
        gRough = mix(gRough, .46, s);
        float glow = B.g * s;
        col = mix(col, cGlow, glow * .34); gRough = mix(gRough, .24, glow);

        // Eyes, worked from the inner corner out
        float brow = B.b * stroke(uBrow, side * 2.6);
        col = mix(col, cBrow, brow * (.62 + .2 * noise(vec3(f * vec2(260., 60.), 1.))));
        float sh = A.g * stroke(uShadow, clamp((side - .06) * 3.4, 0., 1.));
        // Shimmer on the round of the lid, the deep shade in the crease and outer corner
        float ball = 1. - smoothstep(.35, 1.15, length((vec2(abs(f.x - .4615) - .164, f.y - .508)) / vec2(.088, .04)));
        col = mix(col, mix(cShadow, cShimmer, ball), sh * .88);
        gRough = mix(gRough, .3, sh * ball); gMetal = sh * ball * .12;
        float ink = B.r * stroke(uLiner, clamp((side - .06) * 3.1, 0., 1.));
        col = mix(col, cInk, ink * .95); gRough = mix(gRough, .35, ink); gMetal *= 1. - ink;

        // Cheeks fade up; lips go on left to right
        col = mix(col, cBlush, A.b * uBlush * .42);
        float lip = smoothstep(.08, .42, A.r) * stroke(uLips, clamp((f.x - .34) * 3.8, 0., 1.));
        col = mix(col, cLips * mix(.4, 1., smoothstep(.4, .95, A.r)), lip * .95); gRough = mix(gRough, .32, lip);

        // Hair darkens from the crown down
        float h = stroke(uHair, clamp((1.05 - vP.y) / 2.9, 0., 1.));
        vec3 hair = mix(stone, cHair * (.7 + .8 * n2), h);

        // Gold leaf spreads from the centre of the tiara
        float g = stroke(uGold, clamp(length(vec2(vP.x, vP.y - .6)) / 1.1, 0., 1.));
        vec3 gold = mix(stone, cGold * (.86 + .28 * n2), g);

        // Red silk pours from the head to the shoulders
        float r = stroke(uCloth, clamp((.75 - vP.y) / 2.7 + (n1 - .5) * .08, 0., 1.));
        vec3 cloth = mix(stone, cCloth, r);

        col = col * isSkin + hair * isHair + gold * isGold + cloth * isCloth;
        gRough = gRough * isSkin + mix(stoneRough, .38, h) * isHair + mix(stoneRough, .24 + .1 * n2, g) * isGold + mix(stoneRough, .52, r) * isCloth;
        gMetal = gMetal * isSkin + g * isGold;
        gEdge = 4. * (g * (1. - g) * isGold + r * (1. - r) * isCloth * .5); // the wet edge of each stroke

        diffuseColor.rgb = col;
        // Let the cut edge of the bust melt into the page
        diffuseColor.a = smoothstep(-2.28, -1.55, vP.y);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gMetal;')
      .replace('#include <aomap_fragment>', `
        float occl = mix(1., ao, mix(.92, .6 - .55 * sh * ball, s * isSkin)); // shimmer keeps its light in the socket
        reflectedLight.indirectDiffuse *= occl;
        reflectedLight.indirectSpecular *= clamp(pow(dot(normal, normalize(vViewPosition)) + occl, .6) - 1. + occl, 0., 1.);
        reflectedLight.directDiffuse *= mix(1., occl, mix(.45, .2, s * isSkin));
        // Light that has travelled through skin or marble comes back warmer at the edge
        float fres = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 3.);
        reflectedLight.indirectDiffuse += diffuseColor.rgb * fres * vec3(.30, .16, .13) * occl;`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += cGlow * gEdge * .35;');
  };
  mat.transparent = true;
  return mat;
}

/* Gajra: one jasmine bud, instanced around the bun, opening one after another. */
function jasmine(data) {
  const n = data.length / 6;
  const pts = [[0, 0], [0.013, 0.004], [0.012, 0.04], [0.026, 0.066], [0.031, 0.088], [0.024, 0.115], [0.008, 0.137], [0, 0.14]].map(([x, y]) => new THREE.Vector2(x, y));
  const geo = new THREE.LatheGeometry(pts, 7).rotateX(Math.PI / 2);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, emissive: '#2e2a24' }), n);
  mesh.frustumCulled = false;
  const grow = { value: 0 };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), sc = new THREE.Vector3();
  const buds = Array.from({ length: n }, (_, i) => {
    const v = data.slice(i * 6, i * 6 + 6).map((k) => k / 1000);
    const j = (k) => (Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1; // steady jitter per bud
    return { p: new THREE.Vector3(v[0], v[1], v[2]), d: new THREE.Vector3(v[3] + j(1) * 0.35, v[4] + j(2) * 0.35, v[5] + j(3) * 0.2).normalize(), s: 1.1 + Math.abs(j(4)) * 0.45 };
  });
  let drawn = -1;
  return {
    mesh, grow,
    update() {
      if (grow.value === drawn) return;
      drawn = grow.value;
      mesh.visible = drawn > 0;
      buds.forEach((b, i) => {
        const t = Math.min(1, Math.max(0, (drawn * 1.25 - i / n) * 5));
        const s = b.s * t * (1 + 0.35 * Math.sin(t * Math.PI)); // small overshoot as each opens
        q.setFromUnitVectors(z, b.d);
        m.compose(b.p, q, sc.setScalar(Math.max(s, 0.0001)));
        mesh.setMatrixAt(i, m);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
