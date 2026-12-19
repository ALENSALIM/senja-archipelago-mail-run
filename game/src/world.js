// Senja Archipelago: the seeded island chain, mail rings and water runway.
// Coordinates: x = east, y = up, z = south. Heading 0 flies north (-z).
export function seededRandom(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const ISLANDS = [
  { x: 0, z: 0, r: 340, h: 52, name: 'Home Island', palms: 26 },
  { x: -620, z: -760, r: 300, h: 74, name: 'Palm Cay', palms: 30 },
  { x: 260, z: -1380, r: 380, h: 118, name: 'Twin Peaks', palms: 34 },
  { x: 980, z: -980, r: 300, h: 66, name: 'Coral Isle', palms: 28 },
  { x: 1240, z: -180, r: 460, h: 235, name: 'Mount Senja', palms: 22, volcano: true },
  { x: 760, z: 620, r: 320, h: 82, name: 'Lagoon Isle', palms: 32 },
  { x: -240, z: 880, r: 360, h: 96, name: 'South Atoll', palms: 30 },
  { x: -980, z: 240, r: 300, h: 70, name: 'West Reef', palms: 26 },
  { x: -1500, z: -1250, r: 520, h: 150, name: 'Far Haze', palms: 0, distant: true },
  { x: 1900, z: -1700, r: 620, h: 190, name: 'Far Haze', palms: 0, distant: true },
  { x: 2100, z: 900, r: 560, h: 160, name: 'Far Haze', palms: 0, distant: true },
  { x: -1900, z: 1300, r: 600, h: 170, name: 'Far Haze', palms: 0, distant: true },
];

// Eight mail rings arcing island to island, then home to the water runway.
export const RINGS = [
  { x: -300, y: 150, z: -430 },
  { x: -620, y: 190, z: -900 },
  { x: -60, y: 240, z: -1250 },
  { x: 620, y: 210, z: -1240 },
  { x: 1080, y: 300, z: -640 },
  { x: 1120, y: 260, z: 220 },
  { x: 430, y: 200, z: 720 },
  { x: -240, y: 170, z: 520 },
];

export const RUNWAY = { x: 430, z: 60, heading: 0, length: 620, width: 64 };
export const START = { x: 430, y: 3, z: 330, heading: 0 };

export function terrainHeight(x, z) {
  let best = -6;
  for (const isl of ISLANDS) {
    const dx = x - isl.x, dz = z - isl.z;
    const d = Math.sqrt(dx * dx + dz * dz) / isl.r;
    if (d < 1.25) {
      const cone = Math.pow(Math.max(0, 1 - d), 1.45) * isl.h;
      const rim = Math.max(0, 1 - Math.abs(d - 0.92) * 6) * 4;
      best = Math.max(best, cone + rim - 5);
    }
  }
  return best;
}

export function buildClouds(seed) {
  const rnd = seededRandom(seed * 7919 + 13);
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 5200,
      y: 450 + rnd() * 280,
      z: (rnd() - 0.5) * 5200,
      s: 62 + rnd() * 118,
      drift: 2 + rnd() * 4,
    });
  }
  return clouds;
}

export function buildPalms(seed) {
  const rnd = seededRandom(seed * 104729 + 7);
  const palms = [];
  for (const isl of ISLANDS) {
    let placed = 0, guard = 0;
    while (placed < isl.palms && guard++ < 400) {
      const a = rnd() * Math.PI * 2;
      const d = isl.r * (0.45 + rnd() * 0.42);
      const x = isl.x + Math.cos(a) * d;
      const z = isl.z + Math.sin(a) * d;
      const y = terrainHeight(x, z);
      if (y < 3 || y > isl.h * 0.55) continue;
      palms.push({ x, y, z, lean: (rnd() - 0.5) * 0.5, rot: rnd() * Math.PI * 2, s: 0.8 + rnd() * 0.7 });
      placed++;
    }
  }
  return palms;
}
