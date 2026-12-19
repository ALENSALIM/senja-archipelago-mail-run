// Senja Archipelago Mail Run — game loop, input, cameras, screens, shot staging.
import { buildClouds, buildPalms, RINGS, RUNWAY } from './world.js';
import { newFlight, stepFlight, forwardVector } from './flight.js';
import { Renderer, projectPoint } from './render3d.js';
import { drawHud, drawTitle, drawEnd, drawPaused } from './hud.js';
import { MailRunAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = params.get('shot');

const glCanvas = document.getElementById('gl');
const overlay = document.getElementById('overlay');
const ctx = overlay.getContext('2d');
const palms = buildPalms(seed);
const clouds = buildClouds(seed);
const renderer = new Renderer(glCanvas, seed, palms);
const audio = new MailRunAudio();

let flight = newFlight();
let view = 'chase'; // 'chase' | 'cockpit'
let paused = false;
let lookYaw = 0, lookPitch = 0;
const keys = new Set();
let elapsed = 0;

function startFlight() {
  flight = newFlight();
  flight.state = 'flying';
  flight.message = 'Throttle up with W, then ↑ to lift off the water!';
  flight.messageUntil = 6;
  paused = false;
  audio.ensure();
}

function readInput() {
  const has = (...codes) => codes.some(c => keys.has(c));
  return {
    throttleUp: has('KeyW', 'ShiftLeft', 'ShiftRight'),
    throttleDown: has('KeyS', 'ControlLeft', 'ControlRight'),
    pitchUp: has('ArrowUp'),
    pitchDown: has('ArrowDown'),
    rollLeft: has('ArrowLeft', 'KeyA'),
    rollRight: has('ArrowRight', 'KeyD'),
    rudderLeft: has('KeyQ'),
    rudderRight: has('KeyE'),
  };
}

const events = {
  onRing: (n) => audio.ringChime(n),
  onStall: () => audio.stallBuzz(),
  onSplash: () => audio.splash(),
  onCrash: () => audio.crashThud(),
  onLand: () => { audio.splash(); audio.fanfare(); },
};

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.repeat) return;
  if (flight.state === 'title' && (e.code === 'Enter' || e.code === 'Space')) startFlight();
  else if ((flight.state === 'won' || flight.state === 'crashed') && (e.code === 'KeyR' || e.code === 'Enter')) startFlight();
  else if (e.code === 'KeyR' && flight.state === 'flying') startFlight();
  else if (e.code === 'KeyC' && flight.state === 'flying') view = view === 'chase' ? 'cockpit' : 'chase';
  else if ((e.code === 'KeyP' || e.code === 'Escape') && flight.state === 'flying') paused = !paused;
  else if (e.code === 'KeyM') audio.setMuted(!audio.muted);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));

let dragging = false, dragX = 0, dragY = 0;
overlay.style.pointerEvents = 'auto';
overlay.addEventListener('pointerdown', (e) => {
  const rect = overlay.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width * 1280;
  const y = (e.clientY - rect.top) / rect.height * 720;
  if (flight.state === 'title' && Math.abs(x - 640) < 200 && Math.abs(y - 662) < 40) { startFlight(); return; }
  if ((flight.state === 'won' || flight.state === 'crashed') && Math.abs(x - 640) < 190 && Math.abs(y - 503) < 40) { startFlight(); return; }
  dragging = true; dragX = e.clientX; dragY = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  lookYaw = Math.max(-1.1, Math.min(1.1, lookYaw + (e.clientX - dragX) * 0.004));
  lookPitch = Math.max(-0.45, Math.min(0.45, lookPitch + (e.clientY - dragY) * 0.003));
  dragX = e.clientX; dragY = e.clientY;
});
window.addEventListener('pointerup', () => { dragging = false; });

function cameraFor(f, time) {
  if (f.state === 'title') {
    const a = 0.85 + Math.sin(time * 0.07) * 0.3;
    return {
      eye: [f.x + Math.sin(a) * 130, 46, f.z + Math.cos(a) * 130],
      center: [f.x - 330, 78, f.z - 680],
      up: [0, 1, 0],
    };
  }
  const fwd = forwardVector(f);
  if (view === 'cockpit') {
    const eye = [f.x + fwd[0] * 4, f.y + 4.2, f.z + fwd[2] * 4];
    const yaw = f.heading + lookYaw;
    const pitch = f.pitch - lookPitch;
    const dir = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
    const up = [Math.sin(-f.roll) * Math.cos(f.heading), Math.cos(f.roll), Math.sin(-f.roll) * -Math.sin(f.heading)];
    return { eye, center: [eye[0] + dir[0] * 200, eye[1] + dir[1] * 200, eye[2] + dir[2] * 200], up };
  }
  // Chase camera behind and above, easing with the bank.
  const back = 70, upH = 21;
  const camHeading = f.heading + lookYaw;
  const eye = [
    f.x - Math.sin(camHeading) * back,
    f.y + upH - lookPitch * 60,
    f.z + Math.cos(camHeading) * back,
  ];
  const center = [f.x + fwd[0] * 110, f.y + 2 + fwd[1] * 60, f.z + fwd[2] * 110];
  const up = [Math.sin(-f.roll * 0.45) * Math.cos(f.heading), 1, -Math.sin(-f.roll * 0.45) * Math.sin(f.heading)];
  return { eye, center, up };
}

// Deterministic staging for screenshots and headless playtests.
function stageShot(name) {
  if (name === 'title' || name === 'start') { flight = newFlight(); return; }
  flight = newFlight();
  flight.state = 'flying';
  flight.airborne = true;
  if (name === 'chase' || name === 'play') {
    // Approaching the gold ring over Palm Cay, volcano and islands ahead.
    Object.assign(flight, {
      x: -72, y: 178, z: -172, heading: -0.72, pitch: 0.03, roll: -0.16,
      speed: 118, throttle: 0.78, rings: 0, time: 47,
    });
    view = 'chase';
  } else if (name === 'cockpit') {
    // Final approach to the water runway, village and lighthouse ahead.
    Object.assign(flight, {
      x: RUNWAY.x + 26, y: 96, z: 560, heading: -0.05, pitch: -0.06, roll: 0.05,
      speed: 82, throttle: 0.42, rings: RINGS.length, time: 312, verticalSpeed: -7,
    });
    view = 'cockpit';
  } else if (name === 'win' || name === 'end') {
    Object.assign(flight, {
      x: RUNWAY.x + 24, y: 3, z: 190, heading: -0.1, pitch: 0, roll: 0,
      speed: 24, throttle: 0.12, rings: RINGS.length, time: 328,
      state: 'won', landingGrade: 'Smooth', stars: 3, airborne: false,
    });
    view = 'chase';
  }
  flight.message = '';
  flight.messageUntil = 0;
}
if (shot) stageShot(shot);

// Hooks for the headless playtest (also handy in the browser console).
window.__mailRun = {
  get flight() { return flight; },
  get view() { return view; },
  get paused() { return paused; },
  start: startFlight,
  stage: stageShot,
  setView: (v) => { view = v; },
  setPaused: (p) => { paused = p; },
  step: (input, seconds) => {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) stepFlight(flight, input, dt, events);
  },
  place: (patch) => Object.assign(flight, patch),
};

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (shot) dt = 0; // staged screenshots stay exactly as posed
  elapsed += dt;
  const time = shot ? 42.5 : elapsed;

  if (flight.state === 'flying' && !paused && !shot) {
    stepFlight(flight, readInput(), dt, events);
    if (!dragging) { lookYaw *= Math.pow(0.4, dt); lookPitch *= Math.pow(0.4, dt); }
  }
  if (flight.state === 'title') flight.propAngle += dt * 2.2;
  audio.updateEngine(flight.throttle, flight.speed, flight.state === 'flying' && !paused);

  const camera = cameraFor(flight, time);
  const showPlane = !(view === 'cockpit' && flight.state === 'flying');
  const mvp = renderer.render(flight, camera, time, clouds, showPlane);

  const w = overlay.width, h = overlay.height;
  if (flight.state === 'title') drawTitle(ctx, w, h, time);
  else if (flight.state === 'won' || flight.state === 'crashed') {
    drawHud(ctx, flight, w, h, 'chase', null, time);
    drawEnd(ctx, flight, w, h);
  } else {
    const target = flight.rings < RINGS.length
      ? RINGS[flight.rings]
      : { x: RUNWAY.x, y: 30, z: RUNWAY.z };
    const marker = projectPoint(mvp, [target.x, target.y, target.z], w, h);
    drawHud(ctx, flight, w, h, view, marker, flight.time);
    if (paused) drawPaused(ctx, w, h);
  }
}
requestAnimationFrame(frame);
