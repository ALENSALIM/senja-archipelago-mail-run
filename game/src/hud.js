// 2D overlay: HUD readouts, cockpit instrument panel, minimap, screens.
import { ISLANDS, RINGS, RUNWAY } from './world.js';
import { RING_COLORS } from './render3d.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function panel(ctx, x, y, w, h, r = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(14, 22, 42, 0.62)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function formatTime(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function headingDegrees(f) {
  return ((Math.round(f.heading * 180 / Math.PI) % 360) + 360) % 360;
}

function drawReadouts(ctx, f, w) {
  panel(ctx, 22, 20, 330, 92);
  ctx.fillStyle = '#ffd996';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('ALTITUDE', 42, 48);
  ctx.fillText('SPEED', 158, 48);
  ctx.fillText('HEADING', 256, 48);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText(`${Math.max(0, Math.round(f.y * 3.28))}`, 42, 90);
  ctx.fillText(`${Math.round(f.speed)}`, 158, 90);
  ctx.fillText(`${String(headingDegrees(f)).padStart(3, '0')}°`, 256, 90);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = '#bcd6ff';
  ctx.fillText('ft', 118, 90);
  ctx.fillText('kt', 216, 90);

  // Rings + timer, top centre.
  panel(ctx, w / 2 - 190, 20, 380, 66);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 27px ${FONT}`;
  ctx.fillText(`✉  ${f.rings} / ${RINGS.length} mail rings`, w / 2 - 62, 63);
  ctx.fillStyle = '#ffd996';
  ctx.fillText(formatTime(f.time), w / 2 + 128, 63);
  ctx.textAlign = 'left';
  // Ring pips.
  RINGS.forEach((ring, i) => {
    const c = RING_COLORS[i % 2];
    ctx.beginPath();
    ctx.arc(w / 2 - 140 + i * 40, 104, i === f.rings ? 11 : 8, 0, Math.PI * 2);
    ctx.fillStyle = i < f.rings ? '#57e389' : `rgba(${c[0] * 255},${c[1] * 255},${c[2] * 255},${i === f.rings ? 1 : 0.45})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function drawMinimap(ctx, f, w) {
  const mw = 218, mh = 218, mx = w - mw - 22, my = 20;
  panel(ctx, mx, my, mw, mh);
  const scale = mw / 3800;
  const px = (x) => mx + mw / 2 + x * scale;
  const py = (z) => my + mh / 2 + z * scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(mx + 4, my + 4, mw - 8, mh - 8, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(18, 90, 110, 0.85)';
  ctx.fillRect(mx, my, mw, mh);
  for (const isl of ISLANDS) {
    if (isl.distant) continue;
    ctx.beginPath();
    ctx.arc(px(isl.x), py(isl.z), isl.r * scale, 0, Math.PI * 2);
    ctx.fillStyle = isl.volcano ? '#8a6a55' : '#3f9e57';
    ctx.fill();
    ctx.strokeStyle = '#f2d492';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px(RUNWAY.x), py(RUNWAY.z - RUNWAY.length / 2));
  ctx.lineTo(px(RUNWAY.x), py(RUNWAY.z + RUNWAY.length / 2));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    const c = RING_COLORS[i % 2];
    ctx.beginPath();
    ctx.arc(px(ring.x), py(ring.z), i === f.rings ? 7 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i < f.rings ? '#57e389' : `rgb(${c[0] * 255},${c[1] * 255},${c[2] * 255})`;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  });
  // Plane arrow.
  ctx.save();
  ctx.translate(px(f.x), py(f.z));
  ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath();
  ctx.fillStyle = '#ff5347';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#ffd996';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('SENJA ARCHIPELAGO', mx + 14, my + mh - 12);
  ctx.fillStyle = '#fff';
  ctx.fillText('N ↑', mx + mw - 42, my + 24);
}

function gauge(ctx, cx, cy, r, label, valueText, frac, needleColor = '#ffb347') {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#101827';
  ctx.fill();
  ctx.strokeStyle = '#c8a86a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r - 6, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 200, 110, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + i / 10 * Math.PI * 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 13), cy + Math.sin(a) * (r - 13));
    ctx.lineTo(cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6));
    ctx.strokeStyle = '#ffe2ae';
    ctx.lineWidth = i % 5 === 0 ? 2.6 : 1.4;
    ctx.stroke();
  }
  const na = Math.PI * 0.75 + Math.max(0, Math.min(1, frac)) * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * 10, cy - Math.sin(na) * 10);
  ctx.lineTo(cx + Math.cos(na) * (r - 14), cy + Math.sin(na) * (r - 14));
  ctx.strokeStyle = needleColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fillStyle = '#e8c98a';
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd996';
  ctx.font = `700 ${Math.round(r * 0.24)}px ${FONT}`;
  ctx.fillText(label, cx, cy + r * 0.52);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(r * 0.34)}px ${FONT}`;
  ctx.fillText(valueText, cx, cy + r * 0.86);
  ctx.textAlign = 'left';
}

function drawCockpit(ctx, f, w, h) {
  // Windshield pillars and nose.
  ctx.fillStyle = 'rgba(24, 20, 26, 0.92)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(150, 0); ctx.lineTo(330, h * 0.62); ctx.lineTo(0, h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w, 0); ctx.lineTo(w - 150, 0); ctx.lineTo(w - 330, h * 0.62); ctx.lineTo(w, h * 0.72);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, w, 34);
  // Red nose ahead.
  ctx.beginPath();
  ctx.moveTo(w / 2 - 120, h * 0.66);
  ctx.quadraticCurveTo(w / 2, h * 0.52, w / 2 + 120, h * 0.66);
  ctx.lineTo(w / 2 + 150, h * 0.72);
  ctx.lineTo(w / 2 - 150, h * 0.72);
  ctx.closePath();
  ctx.fillStyle = '#b3231b';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.fillRect(w / 2 - 12, h * 0.56, 24, h * 0.13);
  // Instrument panel.
  const py = h * 0.68;
  const grad = ctx.createLinearGradient(0, py, 0, h);
  grad.addColorStop(0, '#3a2e28');
  grad.addColorStop(0.25, '#241d22');
  grad.addColorStop(1, '#141118');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, py + 40);
  ctx.quadraticCurveTo(w / 2, py - 46, w, py + 40);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c8a86a';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Warm instrument backlight glow.
  const glow = ctx.createRadialGradient(w / 2, py + 90, 40, w / 2, py + 90, 560);
  glow.addColorStop(0, 'rgba(255, 176, 71, 0.20)');
  glow.addColorStop(1, 'rgba(255, 176, 71, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, py - 40, w, h - py + 40);

  const gy = py + 112;
  gauge(ctx, w / 2 - 330, gy, 74, 'AIRSPEED kt', `${Math.round(f.speed)}`, f.speed / 180);
  // Artificial horizon.
  const hx = w / 2 - 110, hy = gy, hr = 74;
  ctx.save();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(hx, hy);
  ctx.rotate(-f.roll);
  const pitchOff = f.pitch * 90;
  ctx.fillStyle = '#3f8fd2';
  ctx.fillRect(-hr * 1.6, -hr * 1.6 + pitchOff, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-hr * 1.6, pitchOff, hr * 3.2, hr * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-hr * 1.6, pitchOff - 1.5, hr * 3.2, 3);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(hx, hy, hr, 0, Math.PI * 2);
  ctx.strokeStyle = '#c8a86a';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx - 34, hy); ctx.lineTo(hx - 10, hy); ctx.lineTo(hx, hy + 9);
  ctx.lineTo(hx + 10, hy); ctx.lineTo(hx + 34, hy);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd996';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText('HORIZON', hx, hy + hr * 0.72);
  ctx.textAlign = 'left';

  gauge(ctx, w / 2 + 110, gy, 74, 'ALTITUDE ft', `${Math.max(0, Math.round(f.y * 3.28))}`,
    (f.y * 3.28) / 3000, '#7ee2a8');
  gauge(ctx, w / 2 + 330, gy, 74, 'CLIMB ft/min', `${Math.round(f.verticalSpeed * 60)}`,
    0.5 + f.verticalSpeed / 90, '#7ec8e2');

  // Compass tape above the panel.
  const tapeW = 520, tapeX = w / 2 - tapeW / 2, tapeY = py - 58;
  panel(ctx, tapeX, tapeY, tapeW, 44, 10);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(tapeX + 3, tapeY + 3, tapeW - 6, 38, 8);
  ctx.clip();
  const hdg = headingDegrees(f);
  ctx.font = `800 20px ${FONT}`;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 10) {
    const deg = ((hdg + d) % 360 + 360) % 360;
    const x = w / 2 + d * 4.0;
    const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : `${deg / 10}`;
    ctx.fillStyle = deg % 90 === 0 ? '#ffd23e' : '#ffffff';
    ctx.fillText(label, x, tapeY + 30);
    ctx.fillRect(x - 1, tapeY + 34, 2, 7);
  }
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.beginPath();
  ctx.moveTo(w / 2 - 9, tapeY - 2); ctx.lineTo(w / 2 + 9, tapeY - 2); ctx.lineTo(w / 2, tapeY + 10);
  ctx.closePath();
  ctx.fillStyle = '#ff5347';
  ctx.fill();

  // Throttle bar on the left of the panel.
  ctx.fillStyle = '#ffd996';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('THROTTLE', 66, gy - 86);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.roundRect(66, gy - 76, 34, 160, 8);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  const th = 160 * f.throttle;
  ctx.beginPath();
  ctx.roundRect(66, gy - 76 + (160 - th), 34, th, 8);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 20px ${FONT}`;
  ctx.fillText(`${Math.round(f.throttle * 100)}%`, 52, gy + 112);
  // Yoke.
  ctx.strokeStyle = '#0d0b10';
  ctx.lineWidth = 17;
  ctx.beginPath();
  ctx.arc(w / 2, h + 26, 118, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.strokeStyle = '#4a3a30';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(w / 2, h + 26, 118, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
}

export function drawHud(ctx, f, w, h, view, marker, time) {
  ctx.clearRect(0, 0, w, h);
  if (view === 'cockpit') drawCockpit(ctx, f, w, h);
  drawReadouts(ctx, f, w);
  drawMinimap(ctx, f, w);

  // Next-ring marker projected from the 3D world.
  if (marker && f.state === 'flying') {
    const mx = Math.max(56, Math.min(w - 56, marker.x));
    const my = Math.max(150, Math.min(h - 90, marker.y));
    const c = f.rings < RINGS.length ? RING_COLORS[f.rings % 2] : [0.35, 1, 0.5];
    ctx.save();
    ctx.translate(mx, my);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = `rgba(${c[0] * 255},${c[1] * 255},${c[2] * 255},0.95)`;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    const s = 15 + Math.sin(time * 5) * 2.5;
    ctx.fillRect(-s / 1.4, -s / 1.4, s * 1.42, s * 1.42);
    ctx.strokeRect(-s / 1.4, -s / 1.4, s * 1.42, s * 1.42);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = `800 17px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.7)';
    ctx.shadowBlur = 5;
    const target = f.rings < RINGS.length ? RINGS[f.rings] : RUNWAY;
    const dist = Math.round(Math.hypot(f.x - target.x, f.z - target.z) / 10) * 10;
    ctx.fillText(f.rings < RINGS.length ? `RING ${f.rings + 1} · ${dist} m` : `RUNWAY · ${dist} m`, mx, my + 40);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }

  // Centre message + stall warning.
  if (f.message && time < f.messageUntil && f.state === 'flying') {
    ctx.textAlign = 'center';
    ctx.font = `800 30px ${FONT}`;
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = '#fff6dd';
    ctx.fillText(f.message, w / 2, 168);
    ctx.shadowBlur = 0;
    ctx.textAlign = 'left';
  }
  if (f.stalled && Math.sin(time * 10) > -0.2) {
    panel(ctx, w / 2 - 210, 196, 420, 58);
    ctx.textAlign = 'center';
    ctx.font = `900 32px ${FONT}`;
    ctx.fillStyle = '#ff5347';
    ctx.fillText('⚠ STALL — NOSE DOWN, ADD POWER', w / 2, 236);
    ctx.textAlign = 'left';
  }
  // Controls hint, bottom left (chase view only; cockpit has the panel).
  if (view !== 'cockpit' && f.state === 'flying') {
    panel(ctx, 22, h - 58, 560, 40, 10);
    ctx.fillStyle = '#dbe9ff';
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText('W/S throttle · ←→ roll · ↑↓ pitch · Q/E rudder · C cockpit · P pause', 40, h - 32);
  }
}

function bigTitle(ctx, w, lines) {
  ctx.textAlign = 'center';
  lines.forEach((line, i) => {
    ctx.font = line.font;
    ctx.shadowColor = 'rgba(20,10,40,0.8)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = line.color;
    ctx.fillText(line.text, w / 2, line.y);
  });
  ctx.shadowBlur = 0;
  ctx.textAlign = 'left';
}

export function drawTitle(ctx, w, h, time) {
  ctx.clearRect(0, 0, w, h);
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(16,20,52,0.42)');
  shade.addColorStop(0.55, 'rgba(16,20,52,0.08)');
  shade.addColorStop(1, 'rgba(16,20,52,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);
  bigTitle(ctx, w, [
    { text: '✉  SENJA ARCHIPELAGO', font: `900 76px ${FONT}`, color: '#fff3d6', y: 128 },
    { text: 'MAIL RUN', font: `900 76px ${FONT}`, color: '#ffb347', y: 208 },
    { text: 'Fly the mail through 8 glowing rings over the sunset islands, then splash down home.',
      font: `600 24px ${FONT}`, color: '#ffffff', y: 258 },
  ]);
  // Route sketch.
  panel(ctx, w / 2 - 330, 292, 660, 196);
  const px = (x) => w / 2 + x * 0.19;
  const py = (z) => 390 + z * 0.062;
  for (const isl of ISLANDS) {
    if (isl.distant) continue;
    ctx.beginPath();
    ctx.ellipse(px(isl.x), py(isl.z), isl.r * 0.155, isl.r * 0.052, 0, 0, Math.PI * 2);
    ctx.fillStyle = isl.volcano ? '#9a7057' : '#3f9e57';
    ctx.fill();
    ctx.strokeStyle = '#f2d492';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(px(RUNWAY.x), py(RUNWAY.z + 300));
  for (const ring of RINGS) ctx.lineTo(px(ring.x), py(ring.z));
  ctx.lineTo(px(RUNWAY.x), py(RUNWAY.z));
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((ring, i) => {
    const c = RING_COLORS[i % 2];
    ctx.beginPath();
    ctx.arc(px(ring.x), py(ring.z), 10, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(${c[0] * 255},${c[1] * 255},${c[2] * 255})`;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#14213d';
    ctx.font = `900 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${i + 1}`, px(ring.x), py(ring.z) + 4.5);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText('⚓ water runway', px(RUNWAY.x) + 14, py(RUNWAY.z) + 5);

  panel(ctx, w / 2 - 430, 512, 860, 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 21px ${FONT}`;
  ctx.fillText('W / S or Shift / Ctrl — throttle      ↑ ↓ — pitch      ← → or A / D — roll      Q / E — rudder', w / 2, 552);
  ctx.fillStyle = '#bcd6ff';
  ctx.font = `600 19px ${FONT}`;
  ctx.fillText('C cockpit view · P pause · M mute · R restart · mouse drag to look around', w / 2, 586);
  ctx.textAlign = 'left';

  const pulse = 1 + Math.sin(time * 3.4) * 0.03;
  ctx.save();
  ctx.translate(w / 2, 662);
  ctx.scale(pulse, pulse);
  ctx.beginPath();
  ctx.roundRect(-190, -32, 380, 64, 32);
  ctx.fillStyle = '#e63b2e';
  ctx.fill();
  ctx.strokeStyle = '#ffe2ae';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 30px ${FONT}`;
  ctx.fillText('▶  START DELIVERY', 0, 11);
  ctx.restore();
  ctx.textAlign = 'left';
}

export function drawEnd(ctx, f, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(12, 16, 40, 0.45)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 360, 150, 720, 420, 24);
  ctx.textAlign = 'center';
  if (f.state === 'won') {
    ctx.font = `900 58px ${FONT}`;
    ctx.fillStyle = '#7ee2a8';
    ctx.fillText('MAIL DELIVERED! ✉', w / 2, 240);
    ctx.font = `700 27px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`All ${RINGS.length} rings flown and a ${f.landingGrade.toLowerCase()} splashdown home.`, w / 2, 292);
    ctx.font = `900 74px ${FONT}`;
    ctx.fillStyle = '#ffd23e';
    ctx.fillText('★'.repeat(f.stars) + '☆'.repeat(3 - f.stars), w / 2, 382);
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = '#dbe9ff';
    ctx.fillText(`Time ${formatTime(f.time)}   ·   Landing: ${f.landingGrade}   ·   Rings ${f.rings}/${RINGS.length}`, w / 2, 442);
  } else {
    ctx.font = `900 58px ${FONT}`;
    ctx.fillStyle = '#ff6b5e';
    ctx.fillText('SPLASHED OUT', w / 2, 240);
    ctx.font = `700 27px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(f.crashReason, w / 2, 298);
    ctx.font = `700 24px ${FONT}`;
    ctx.fillStyle = '#dbe9ff';
    ctx.fillText(`Mail rings collected: ${f.rings} of ${RINGS.length}   ·   Time ${formatTime(f.time)}`, w / 2, 356);
    ctx.fillText('Tip: slow down, wings level, nose slightly up for the water.', w / 2, 404);
  }
  ctx.beginPath();
  ctx.roundRect(w / 2 - 180, 472, 360, 62, 31);
  ctx.fillStyle = '#e63b2e';
  ctx.fill();
  ctx.strokeStyle = '#ffe2ae';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 28px ${FONT}`;
  ctx.fillText(f.state === 'won' ? '↻  FLY AGAIN' : '↻  TRY AGAIN', w / 2, 513);
  ctx.textAlign = 'left';
}

export function drawPaused(ctx, w, h) {
  ctx.fillStyle = 'rgba(10, 14, 36, 0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 260, h / 2 - 130, 520, 260, 22);
  ctx.textAlign = 'center';
  ctx.font = `900 52px ${FONT}`;
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('PAUSED', w / 2, h / 2 - 40);
  ctx.font = `700 23px ${FONT}`;
  ctx.fillStyle = '#dbe9ff';
  ctx.fillText('P or Esc — resume', w / 2, h / 2 + 22);
  ctx.fillText('R — restart the delivery', w / 2, h / 2 + 62);
  ctx.fillText('M — mute sound', w / 2, h / 2 + 102);
  ctx.textAlign = 'left';
}
