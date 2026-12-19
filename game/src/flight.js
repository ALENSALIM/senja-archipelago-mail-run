// Flight model: throttle, pitch, roll, rudder, stall, crash and water landing.
import { RINGS, RUNWAY, START, terrainHeight } from './world.js';

export const STALL_SPEED = 52; // knots
export const RING_RADIUS = 46;

export function newFlight() {
  return {
    x: START.x, y: START.y, z: START.z,
    heading: START.heading, pitch: 0, roll: 0,
    speed: 0, throttle: 0, verticalSpeed: 0,
    airborne: false, stalled: false,
    rings: 0, time: 0, message: '', messageUntil: 0,
    state: 'title', crashReason: '', landingGrade: '', stars: 0,
    propAngle: 0, splash: 0,
  };
}

export function forwardVector(f) {
  const cp = Math.cos(f.pitch);
  return [Math.sin(f.heading) * cp, Math.sin(f.pitch), -Math.cos(f.heading) * cp];
}

function angleWrap(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// input: {throttleUp, throttleDown, pitchUp, pitchDown, rollLeft, rollRight, rudderLeft, rudderRight}
// events: callbacks {onRing(n), onCrash(reason), onLand(grade), onStall()}
export function stepFlight(f, input, dt, events) {
  if (f.state !== 'flying') return;
  f.time += dt;
  f.propAngle += dt * (4 + f.throttle * 46);

  if (input.throttleUp) f.throttle = Math.min(1, f.throttle + dt * 0.55);
  if (input.throttleDown) f.throttle = Math.max(0, f.throttle - dt * 0.7);

  const targetSpeed = f.throttle * 168 - Math.sin(f.pitch) * 55;
  f.speed += (targetSpeed - f.speed) * Math.min(1, dt * (f.airborne ? 0.45 : 0.8));
  if (!f.airborne) f.speed = Math.max(0, f.speed - dt * 6);

  const authority = Math.min(1, f.speed / 80);
  if (input.pitchUp) f.pitch += dt * 0.62 * authority;
  if (input.pitchDown) f.pitch -= dt * 0.72 * authority;
  if (!input.pitchUp && !input.pitchDown) f.pitch += (0 - f.pitch) * dt * 0.35;
  f.pitch = Math.max(-0.62, Math.min(0.58, f.pitch));

  if (input.rollLeft) f.roll -= dt * 1.7;
  if (input.rollRight) f.roll += dt * 1.7;
  if (!input.rollLeft && !input.rollRight) f.roll += (0 - f.roll) * dt * 1.6;
  f.roll = Math.max(-1.05, Math.min(1.05, f.roll));

  if (f.airborne) {
    f.heading += Math.sin(f.roll) * dt * 0.62 * authority;
    if (input.rudderLeft) f.heading -= dt * 0.28;
    if (input.rudderRight) f.heading += dt * 0.28;
  } else {
    if (input.rudderLeft) f.heading -= dt * 0.35;
    if (input.rudderRight) f.heading += dt * 0.35;
    f.roll += (0 - f.roll) * dt * 4;
    f.pitch = Math.max(0, f.pitch * (1 - dt * 2));
  }
  f.heading = angleWrap(f.heading);

  const wasStalled = f.stalled;
  f.stalled = f.airborne && f.speed < STALL_SPEED;
  if (f.stalled) {
    f.pitch -= dt * 0.85; // nose drops
    if (!wasStalled && events.onStall) events.onStall();
  }

  const knotsToUnits = 0.62;
  const v = f.speed * knotsToUnits;
  const fwd = forwardVector(f);
  const liftSink = f.stalled ? -26 : (f.airborne ? -Math.abs(Math.sin(f.roll)) * 7 : 0);
  f.verticalSpeed = fwd[1] * v + liftSink;
  f.x += fwd[0] * v * dt;
  f.z += fwd[2] * v * dt;
  if (f.airborne || f.pitch > 0.04) f.y += f.verticalSpeed * dt;

  // Take off from the water once fast enough with the nose up.
  if (!f.airborne && f.speed > 62 && f.pitch > 0.05) {
    f.airborne = true;
    f.message = 'Airborne! Follow the beacon to ring 1.';
    f.messageUntil = f.time + 4;
  }
  if (!f.airborne) f.y = 3 + Math.sin(f.time * 2.1) * 0.35;

  // Ring collection: pass near the centre of the next ring.
  if (f.rings < RINGS.length) {
    const ring = RINGS[f.rings];
    const dx = f.x - ring.x, dy = f.y - ring.y, dz = f.z - ring.z;
    if (dx * dx + dy * dy + dz * dz < RING_RADIUS * RING_RADIUS) {
      f.rings++;
      f.message = f.rings >= RINGS.length
        ? 'All mail collected! Land on the marked water runway.'
        : `Mail sack ${f.rings} of ${RINGS.length} collected!`;
      f.messageUntil = f.time + 4;
      if (events.onRing) events.onRing(f.rings);
    }
  }

  // Ground / water contact.
  const ground = Math.max(0, terrainHeight(f.x, f.z));
  if (f.airborne && f.y <= ground + 3) {
    const onWater = ground <= 0.5;
    const gentle = f.verticalSpeed > -16 && Math.abs(f.roll) < 0.42 && f.pitch > -0.22;
    if (onWater && gentle && f.speed < 105) {
      f.airborne = false;
      f.y = 3;
      f.splash = 1;
      const nearRunway = Math.abs(f.x - RUNWAY.x) < RUNWAY.width
        && Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2 + 80;
      if (f.rings >= RINGS.length && nearRunway) {
        f.state = 'won';
        f.landingGrade = f.verticalSpeed > -6 ? 'Smooth' : f.verticalSpeed > -11 ? 'Firm' : 'Splashy';
        f.stars = f.landingGrade === 'Smooth' ? 3 : f.landingGrade === 'Firm' ? 2 : 1;
        if (events.onLand) events.onLand(f.landingGrade);
      } else {
        f.message = f.rings >= RINGS.length
          ? 'Down on the water — taxi to the marked runway to finish.'
          : 'Splashed down safely. Throttle up and take off again.';
        f.messageUntil = f.time + 4;
        if (events.onSplash) events.onSplash();
      }
    } else {
      f.state = 'crashed';
      f.crashReason = !onWater
        ? 'You flew into the island hillside.'
        : f.speed >= 105 ? 'You hit the water far too fast.'
        : Math.abs(f.roll) >= 0.42 ? 'A wingtip caught the water.'
        : 'You nosed into the sea.';
      if (events.onCrash) events.onCrash(f.crashReason);
    }
  }
  if (f.y > 900) { f.y = 900; f.pitch = Math.min(f.pitch, 0); }
}
