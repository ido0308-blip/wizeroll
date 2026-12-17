// The 3D view of the stool: a model built from the real dimensions, turned with a drag,
// with a slider that raises and lowers the seat. Loaded only when the visitor opens it.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BASE_DIAMETER, SEAT_DIAMETER, SEAT_HEIGHT, SEAT_THICKNESS, clampSeatHeight } from './stool-dimensions.js';

const LEG_COUNT = 5;
const LEG_REACH = BASE_DIAMETER / 2 - 2;
const HUB_HEIGHT = 11;
const OUTER_COLUMN_TOP = 30;
const MECHANISM_DEPTH = 2.6;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function materials() {
  const grain = leatherGrain();
  return {
    chrome: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.07 }),
    leather: new THREE.MeshPhysicalMaterial({
      color: 0x141414,
      roughness: 0.55,
      clearcoat: 0.35,
      clearcoatRoughness: 0.45,
      bumpMap: grain,
      bumpScale: 0.35,
    }),
    seam: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }),
    plastic: new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 0.4 }),
    tyre: new THREE.MeshPhysicalMaterial({
      color: 0x2a2620,
      roughness: 0.25,
      transparent: true,
      opacity: 0.88,
      clearcoat: 0.6,
    }),
    wheelCore: new THREE.MeshStandardMaterial({ color: 0x1b1b1b, roughness: 0.5 }),
    axle: new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 1, roughness: 0.2 }),
  };
}

// A fine noise texture that gives the faux leather its grain.
function leatherGrain() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(size, size);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const value = 110 + Math.random() * 60;
    pixels.data[i] = value;
    pixels.data[i + 1] = value;
    pixels.data[i + 2] = value;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 3);
  return texture;
}

// A photo studio for reflections: dark floor, grey walls and bright softboxes.
// Chrome needs this contrast to look like chrome rather than grey plastic.
function studioEnvironment(renderer) {
  const studio = new THREE.Scene();
  const dome = new THREE.SphereGeometry(100, 48, 24);
  const position = dome.attributes.position;
  const colors = [];
  const color = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const up = position.getY(i) / 100;
    // A hard line at the horizon: dark below, bright above. This is what reads as chrome.
    const shade = up < -0.02 ? 0.03 + (up + 1) * 0.06 : 0.75 + up * 0.6;
    color.setScalar(shade);
    colors.push(color.r, color.g, color.b);
  }
  dome.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  studio.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));

  const softbox = (width, heightCm, brightness, x, y, z) => {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    material.color.setScalar(brightness);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(width, heightCm), material);
    panel.position.set(x, y, z);
    panel.lookAt(0, 20, 0);
    studio.add(panel);
  };
  softbox(70, 36, 6, 0, 80, 40);
  softbox(10, 90, 8, -70, 30, 25);
  softbox(10, 90, 6, 70, 30, -25);
  // Dark flags beside the lights, for the black bands along the chrome.
  const flag = (x, z) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(30, 120), new THREE.MeshBasicMaterial({ color: 0x080808, side: THREE.DoubleSide }));
    panel.position.set(x, 30, z);
    panel.lookAt(0, 30, 0);
    studio.add(panel);
  };
  flag(-60, -55);
  flag(55, 60);

  const generator = new THREE.PMREMGenerator(renderer);
  const texture = generator.fromScene(studio, 0.02).texture;
  generator.dispose();
  return texture;
}

function shadowed(mesh) {
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function lathe(points, material, segments = 96) {
  return shadowed(new THREE.Mesh(
    new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments),
    material,
  ));
}

function cylinder(radius, height, material, segments = 48) {
  return shadowed(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material));
}

// The cushion, the mechanism under it and the height lever. Origin: the underside of the cushion.
function buildSeat(m) {
  const seat = new THREE.Group();
  const r = SEAT_DIAMETER / 2;
  const t = SEAT_THICKNESS;

  seat.add(lathe([
    [0, 0], [r - 2.4, 0], [r - 1, 0.3], [r - 0.3, 1.2], [r, 2.6], [r, t - 2.6],
    [r - 0.25, t - 1.5], [r - 0.9, t - 0.6], [r - 2.2, t - 0.12], [r - 6, t + 0.05], [0, t + 0.15],
  ], m.leather));

  const seam = new THREE.Mesh(new THREE.TorusGeometry(r - 0.12, 0.08, 6, 160), m.seam);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = t - 2.2;
  seat.add(seam);

  const plate = cylinder(7, 1, m.plastic);
  plate.position.y = -0.5;
  seat.add(plate);

  const collar = cylinder(2.1, MECHANISM_DEPTH - 1, m.plastic);
  collar.position.y = -1 - (MECHANISM_DEPTH - 1) / 2;
  seat.add(collar);

  const leverPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3, -0.8, 1.2),
    new THREE.Vector3(-8, -1.6, 3.6),
    new THREE.Vector3(-12, -3.4, 5.6),
  ]);
  seat.add(shadowed(new THREE.Mesh(new THREE.TubeGeometry(leverPath, 24, 0.45, 12), m.plastic)));

  const paddle = shadowed(new THREE.Mesh(new THREE.CapsuleGeometry(0.95, 4.4, 8, 16), m.plastic));
  const direction = new THREE.Vector3(-4, -2.2, 2).normalize();
  paddle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  paddle.scale.set(1, 1, 0.5);
  paddle.position.set(-13.6, -4.3, 6.4);
  seat.add(paddle);

  return seat;
}

// One caster: swivel stem, fork and a translucent PU wheel that rolls along +z.
function buildCaster(m) {
  const caster = new THREE.Group();
  const wheelRadius = 3.3;

  const stem = cylinder(0.9, 1.8, m.plastic, 24);
  stem.position.y = 8;
  caster.add(stem);

  const fork = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 3.6), m.plastic));
  fork.position.set(0, 6.6, 0.9);
  caster.add(fork);

  const side = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.2, 3.4), m.plastic));
  side.position.set(1.5, 4.6, 1.6);
  caster.add(side);

  const wheel = new THREE.Group();
  wheel.position.set(0, wheelRadius, 1.8);
  const tyre = shadowed(new THREE.Mesh(new THREE.TorusGeometry(wheelRadius - 0.75, 0.75, 20, 48), m.tyre));
  tyre.rotation.y = Math.PI / 2;
  wheel.add(tyre);
  const core = cylinder(wheelRadius - 1.2, 2, m.wheelCore, 32);
  core.rotation.z = Math.PI / 2;
  wheel.add(core);
  const axle = cylinder(0.45, 3.4, m.axle, 16);
  axle.rotation.z = Math.PI / 2;
  wheel.add(axle);
  caster.add(wheel);

  return caster;
}

// Hub, five chrome legs with casters, and the outer gas cylinder.
function buildBase(m) {
  const base = new THREE.Group();

  base.add(lathe([
    [0, HUB_HEIGHT - 3], [3.4, HUB_HEIGHT - 3], [4.6, HUB_HEIGHT - 2], [5, HUB_HEIGHT],
    [4.7, HUB_HEIGHT + 1.8], [3.6, HUB_HEIGHT + 2.6], [2.6, HUB_HEIGHT + 2.8], [0, HUB_HEIGHT + 2.8],
  ], m.plastic, 64));

  const legPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, HUB_HEIGHT, 2),
    new THREE.Vector3(0, HUB_HEIGHT - 0.4, 10),
    new THREE.Vector3(0, HUB_HEIGHT - 1.6, 19),
    new THREE.Vector3(0, HUB_HEIGHT - 2.4, LEG_REACH - 3),
    new THREE.Vector3(0, 9.4, LEG_REACH - 0.6),
    new THREE.Vector3(0, 8.4, LEG_REACH),
  ]);
  const legGeometry = new THREE.TubeGeometry(legPath, 64, 1.25, 20);

  for (let i = 0; i < LEG_COUNT; i += 1) {
    const arm = new THREE.Group();
    arm.rotation.y = (i / LEG_COUNT) * Math.PI * 2;
    arm.add(shadowed(new THREE.Mesh(legGeometry, m.chrome)));
    const caster = buildCaster(m);
    caster.position.z = LEG_REACH;
    arm.add(caster);
    base.add(arm);
  }

  const column = cylinder(2.5, OUTER_COLUMN_TOP - HUB_HEIGHT, m.chrome);
  column.position.y = (OUTER_COLUMN_TOP + HUB_HEIGHT) / 2;
  base.add(column);

  const ring = cylinder(2.75, 1, m.plastic);
  ring.position.y = OUTER_COLUMN_TOP;
  base.add(ring);

  return base;
}

// A soft dark patch under the stool, so it sits on the floor.
function contactShadow() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(0,0,0,0.32)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.12)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  const patch = new THREE.Mesh(
    new THREE.PlaneGeometry(BASE_DIAMETER * 1.25, BASE_DIAMETER * 1.25),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false }),
  );
  patch.rotation.x = -Math.PI / 2;
  patch.position.y = 0.02;
  return patch;
}

function heightControl(onInput) {
  const wrapper = document.createElement('div');
  wrapper.className = 'stool-height';
  const label = document.createElement('label');
  label.htmlFor = 'stool-height-input';
  label.textContent = 'Seat height ';
  const output = document.createElement('output');
  output.htmlFor = 'stool-height-input';
  label.append(output);
  const input = document.createElement('input');
  input.type = 'range';
  input.id = 'stool-height-input';
  input.min = String(SEAT_HEIGHT.min);
  input.max = String(SEAT_HEIGHT.max);
  input.step = '1';
  input.value = String(SEAT_HEIGHT.start);
  input.addEventListener('input', () => onInput(clampSeatHeight(input.value)));
  wrapper.append(label, input);
  return {
    element: wrapper,
    show(height) {
      output.textContent = `${height} cm`;
      input.value = String(height);
    },
  };
}

export function mountStool(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment(renderer);

  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(45, 120, 70);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -45;
  key.shadow.camera.right = 45;
  key.shadow.camera.top = 45;
  key.shadow.camera.bottom = -45;
  key.shadow.radius = 4;
  key.shadow.bias = -0.0004;
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4cc, 0.5));

  const m = materials();
  const stool = new THREE.Group();
  const base = buildBase(m);
  const seat = buildSeat(m);
  const piston = cylinder(1.5, 1, m.chrome);
  stool.add(base, seat, piston);
  scene.add(stool);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.11 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor, contactShadow());

  const camera = new THREE.PerspectiveCamera(30, 3 / 4, 1, 1000);
  camera.position.set(80, 64, 165);

  // Aimed a little below the middle of the stool, so it clears the buttons at the bottom of the frame.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 25, 0);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 80;
  controls.maxDistance = 240;
  // From almost overhead down to a low three-quarter view. Lower, the seat hides behind the slider.
  controls.minPolarAngle = 0.25;
  controls.maxPolarAngle = 1.3;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 1.6;

  const hint = document.createElement('p');
  hint.className = 'stool-hint';
  hint.textContent = 'Drag to turn the stool';

  let shownHeight = SEAT_HEIGHT.start;
  let targetHeight = SEAT_HEIGHT.start;
  const height = heightControl((value) => {
    demo = [];
    targetHeight = value;
  });

  // On first view the seat goes all the way down and up, then settles in the middle.
  let demo = reducedMotion ? [] : [SEAT_HEIGHT.min, SEAT_HEIGHT.max, SEAT_HEIGHT.start];
  if (demo.length) {
    shownHeight = SEAT_HEIGHT.start;
    targetHeight = demo.shift();
  }

  function placeSeat(value) {
    const underside = value - SEAT_THICKNESS;
    seat.position.y = underside;
    const pistonBottom = OUTER_COLUMN_TOP - 1;
    const pistonTop = underside - MECHANISM_DEPTH + 0.2;
    piston.scale.y = pistonTop - pistonBottom;
    piston.position.y = (pistonTop + pistonBottom) / 2;
    height.show(Math.round(value));
  }

  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    hint.classList.add('is-gone');
  });

  // Arrow keys turn the stool for keyboard users.
  container.tabIndex = 0;
  container.addEventListener('keydown', (event) => {
    if (event.target !== container) return;
    const step = { ArrowLeft: -0.2, ArrowRight: 0.2 }[event.key];
    if (!step) return;
    event.preventDefault();
    controls.autoRotate = false;
    stool.rotation.y += step;
  });

  container.replaceChildren(renderer.domElement, height.element, hint);
  placeSeat(shownHeight);

  function resize() {
    const { clientWidth: width, clientHeight: heightPx } = container;
    if (!width || !heightPx) return;
    renderer.setSize(width, heightPx, false);
    camera.aspect = width / heightPx;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  const clock = new THREE.Clock();
  function frame() {
    const delta = Math.min(clock.getDelta(), 0.05);
    if (Math.abs(targetHeight - shownHeight) > 0.02) {
      shownHeight += (targetHeight - shownHeight) * Math.min(1, delta * 4);
      placeSeat(shownHeight);
    } else if (shownHeight !== targetHeight) {
      shownHeight = targetHeight;
      placeSeat(shownHeight);
      if (demo.length) targetHeight = demo.shift();
    }
    controls.update(delta);
    renderer.render(scene, camera);
  }

  // Draw only while the view is on screen.
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      clock.getDelta();
      renderer.setAnimationLoop(frame);
    } else {
      renderer.setAnimationLoop(null);
    }
  }).observe(container);
}
