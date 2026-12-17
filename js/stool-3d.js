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

// The camera aims this high, so the stool sits below the top panel and above the bottom buttons.
const BASE_TARGET_Y = 29;
const ROLL_DISTANCE = 12;
const ROLL_SECONDS = 4;
const SWIVEL_SECONDS = 2.4;
// Exploded view: how far each part lifts, and how far the legs move out, in centimeters.
const EXPLODE_LIFT = { legs: 3, column: 7, piston: 11, seat: 15 };
// While apart the camera pulls back by this much, so the taller stool still fits.
const EXPLODE_ZOOM_OUT = 0.4;
const EXPLODE_SPREAD = 6;

const PART_LABELS = {
  seat: 'Faux leather seat, 35.5 cm',
  lift: 'Gas lift, 50 to 66 cm',
  base: 'Metal base, 59 cm',
  wheels: 'PU wheels, hard floors',
};

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

// The smallest signed angle that turns from one heading to another.
function shortestTurn(from, to) {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

// Roll, Swivel and Explode. Roll and Swivel wait while the stool is apart.
function motionButtons(handlers) {
  const wrapper = document.createElement('div');
  wrapper.className = 'stool-actions';
  const make = (name, text) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = text;
    button.dataset.motion = name;
    wrapper.append(button);
    return button;
  };
  const roll = make('roll', 'Roll');
  const swivel = make('swivel', 'Swivel');
  const explode = make('explode', 'Take apart');
  explode.setAttribute('aria-pressed', 'false');

  const running = new Set();
  const refresh = () => {
    const apart = explode.getAttribute('aria-pressed') === 'true';
    roll.disabled = apart || running.has('roll');
    swivel.disabled = apart || running.has('swivel');
    explode.disabled = running.size > 0;
  };

  roll.addEventListener('click', () => {
    running.add('roll');
    refresh();
    handlers.roll();
  });
  swivel.addEventListener('click', () => {
    running.add('swivel');
    refresh();
    handlers.swivel();
  });
  explode.addEventListener('click', () => {
    const on = explode.getAttribute('aria-pressed') !== 'true';
    explode.setAttribute('aria-pressed', String(on));
    explode.textContent = on ? 'Put together' : 'Take apart';
    refresh();
    handlers.explode(on);
  });

  return {
    element: wrapper,
    done(name) {
      running.delete(name);
      refresh();
    },
  };
}

// Labels for the exploded view, placed on screen next to their part.
function partLabels(container) {
  const wrapper = document.createElement('div');
  wrapper.className = 'stool-labels';
  wrapper.setAttribute('aria-hidden', 'true');
  const items = {};
  for (const [name, text] of Object.entries(PART_LABELS)) {
    const label = document.createElement('span');
    label.className = 'stool-label';
    label.textContent = text;
    wrapper.append(label);
    items[name] = label;
  }
  return {
    element: wrapper,
    setOpacity(value) {
      wrapper.style.opacity = String(value);
      wrapper.hidden = value === 0;
    },
    place(name, [x, y]) {
      const label = items[name];
      const maxX = container.clientWidth - label.offsetWidth - 6;
      label.style.transform = `translate(${Math.round(Math.min(x, maxX))}px, ${Math.round(y)}px) translateY(-50%)`;
    },
  };
}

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
  caster.userData.wheel = wheel;
  caster.userData.wheelRadius = wheelRadius;

  return caster;
}

// Hub, five chrome legs with casters, and the outer gas cylinder.
// Returns the parts that move: each leg with its caster, and the gas cylinder.
function buildBase(m) {
  const base = new THREE.Group();
  const arms = [];

  const hub = lathe([
    [0, HUB_HEIGHT - 3], [3.4, HUB_HEIGHT - 3], [4.6, HUB_HEIGHT - 2], [5, HUB_HEIGHT],
    [4.7, HUB_HEIGHT + 1.8], [3.6, HUB_HEIGHT + 2.6], [2.6, HUB_HEIGHT + 2.8], [0, HUB_HEIGHT + 2.8],
  ], m.plastic, 64);
  base.add(hub);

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
    const angle = (i / LEG_COUNT) * Math.PI * 2;
    arm.rotation.y = angle;
    arm.add(shadowed(new THREE.Mesh(legGeometry, m.chrome)));
    const caster = buildCaster(m);
    caster.position.z = LEG_REACH;
    arm.add(caster);
    base.add(arm);
    arms.push({ arm, caster, angle });
  }

  const column = new THREE.Group();
  const tube = cylinder(2.5, OUTER_COLUMN_TOP - HUB_HEIGHT, m.chrome);
  tube.position.y = (OUTER_COLUMN_TOP + HUB_HEIGHT) / 2;
  const ring = cylinder(2.75, 1, m.plastic);
  ring.position.y = OUTER_COLUMN_TOP;
  column.add(tube, ring);
  base.add(column);

  return { group: base, hub, arms, column };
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

  // stool moves when it rolls; upper (seat and piston) turns when it swivels.
  const m = materials();
  const stool = new THREE.Group();
  const base = buildBase(m);
  const upper = new THREE.Group();
  const seat = buildSeat(m);
  const piston = cylinder(1.5, 1, m.chrome);
  upper.add(seat, piston);
  stool.add(base.group, upper, contactShadow());
  scene.add(stool);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.ShadowMaterial({ opacity: 0.11 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(30, 3 / 4, 1, 1000);
  camera.position.set(88, 74, 182);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, BASE_TARGET_Y, 0);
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

  // How far apart the parts are: 0 assembled, 1 fully exploded.
  let explode = 0;
  let explodeTarget = 0;

  function placeSeat(value) {
    const underside = value - SEAT_THICKNESS;
    seat.position.y = underside + EXPLODE_LIFT.seat * explode;
    const pistonBottom = OUTER_COLUMN_TOP - 1;
    const pistonTop = underside - MECHANISM_DEPTH + 0.2;
    piston.scale.y = pistonTop - pistonBottom;
    piston.position.y = (pistonTop + pistonBottom) / 2 + EXPLODE_LIFT.piston * explode;
    height.show(Math.round(value));
  }

  // Exploded view: the casters stay on the floor and every part above them lifts a little more.
  function placeParts() {
    base.column.position.y = EXPLODE_LIFT.column * explode;
    base.hub.position.y = EXPLODE_LIFT.legs * explode;
    for (const { arm, caster, angle } of base.arms) {
      const out = EXPLODE_SPREAD * explode;
      arm.position.set(Math.sin(angle) * out, EXPLODE_LIFT.legs * explode, Math.cos(angle) * out);
      caster.position.y = -EXPLODE_LIFT.legs * explode;
    }
    // Pull back in proportion, so a zoom the visitor chose is kept.
    const offset = camera.position.clone().sub(controls.target);
    offset.multiplyScalar((1 + EXPLODE_ZOOM_OUT * explode) / zoomedOut);
    zoomedOut = 1 + EXPLODE_ZOOM_OUT * explode;
    controls.target.y = BASE_TARGET_Y + 12 * explode;
    camera.position.copy(controls.target).add(offset);
    placeSeat(shownHeight);
  }
  let zoomedOut = 1;

  function stopIntro() {
    controls.autoRotate = false;
    hint.classList.add('is-gone');
  }
  controls.addEventListener('start', stopIntro);

  // Swivel: the seat and column turn a full circle on the base.
  let swivel = null;
  // Roll: the stool rolls right, back past the start, and home again. The casters turn to follow.
  let roll = null;

  const labels = partLabels(container);
  const actions = motionButtons({
    roll() {
      stopIntro();
      roll = { time: 0 };
    },
    swivel() {
      stopIntro();
      swivel = { time: 0 };
    },
    explode(on) {
      stopIntro();
      explodeTarget = on ? 1 : 0;
    },
  });

  function updateSwivel(delta) {
    if (!swivel) return;
    swivel.time += delta;
    const progress = Math.min(1, swivel.time / SWIVEL_SECONDS);
    upper.rotation.y = easeInOut(progress) * Math.PI * 2;
    if (progress === 1) {
      upper.rotation.y = 0;
      swivel = null;
      actions.done('swivel');
    }
  }

  function updateRoll(delta) {
    if (!roll) return;
    roll.time += delta;
    const progress = Math.min(1, roll.time / ROLL_SECONDS);
    const x = progress === 1 ? 0 : ROLL_DISTANCE * Math.sin(progress * Math.PI * 2);
    const moved = x - stool.position.x;
    stool.position.x = x;
    if (Math.abs(moved) > 1e-4) {
      const heading = moved > 0 ? Math.PI / 2 : -Math.PI / 2;
      for (const { caster, angle } of base.arms) {
        const wanted = heading - stool.rotation.y - angle;
        caster.rotation.y += shortestTurn(caster.rotation.y, wanted) * Math.min(1, delta * 7);
        const { wheel, wheelRadius } = caster.userData;
        wheel.rotation.x += Math.abs(moved) / wheelRadius;
      }
    }
    if (progress === 1) {
      roll = null;
      actions.done('roll');
    }
  }

  function updateExplode(delta) {
    if (Math.abs(explodeTarget - explode) < 0.001) {
      if (explode !== explodeTarget) {
        explode = explodeTarget;
        placeParts();
      }
      return;
    }
    explode += (explodeTarget - explode) * Math.min(1, delta * 3.5);
    placeParts();
  }

  const right = new THREE.Vector3();
  const point = new THREE.Vector3();
  function updateLabels() {
    const visible = Math.max(0, Math.min(1, (explode - 0.55) / 0.4));
    labels.setOpacity(visible);
    if (!visible) return;
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    const toScreen = (object, local, reach) => {
      object.localToWorld(point.copy(local));
      point.addScaledVector(right, reach).project(camera);
      return [(point.x + 1) / 2 * container.clientWidth, (1 - point.y) / 2 * container.clientHeight];
    };
    labels.place('seat', toScreen(seat, new THREE.Vector3(0, SEAT_THICKNESS / 2, 0), SEAT_DIAMETER / 2 + 1));
    labels.place('lift', toScreen(base.column, new THREE.Vector3(0, (OUTER_COLUMN_TOP + HUB_HEIGHT) / 2, 0), 3.5));
    labels.place('base', toScreen(base.hub, new THREE.Vector3(0, HUB_HEIGHT, 0), 6));
    // The wheel label points at whichever wheel is nearest the camera.
    let nearest = null;
    let nearestDistance = Infinity;
    for (const { caster } of base.arms) {
      caster.userData.wheel.getWorldPosition(point);
      const distance = point.distanceTo(camera.position);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = caster.userData.wheel;
      }
    }
    labels.place('wheels', toScreen(nearest, new THREE.Vector3(0, 4, 0), 4));
  }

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

  // One panel at the top: the height slider, and the motion buttons under it.
  const panel = document.createElement('div');
  panel.className = 'stool-panel';
  panel.append(height.element, actions.element);
  container.replaceChildren(renderer.domElement, labels.element, panel, hint);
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
    updateExplode(delta);
    updateSwivel(delta);
    updateRoll(delta);
    controls.update(delta);
    updateLabels();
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
