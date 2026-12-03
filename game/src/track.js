// Ember Circuit — the canyon track. A closed loop of hand-placed control
// points is smoothed with a Catmull-Rom spline into a dense centreline; every
// gameplay question (on track? how far along? which gate next?) is answered
// from that centreline, so the track the player sees is the track the rules use.
import { TRACK_HALF_WIDTH, WORLD_HEIGHT, WORLD_WIDTH } from './config.js';
import { makeRandom, pick, range } from './random.js';

// Hand-placed loop: a long start straight, a canyon wall run, a hairpin, a
// top sweeper, and a switchback descent back to the straight.
const CONTROL_POINTS = [
  [700, 2400], [1500, 2460], [2400, 2360], [3200, 2500],
  [3720, 2120], [3880, 1500], [3520, 980], [2900, 800],
  [2200, 960], [1600, 640], [900, 820], [480, 1320],
  [620, 1920], [430, 2300],
];

const SAMPLE_STEP = 9;
const GRID_CELL = 256;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Build the dense centreline, its per-sample heading, and the lookup grid. */
export function buildTrack(seed) {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i - 1 + count) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    const segLen = distance(p1, p2);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      points.push(catmullRom(p0, p1, p2, p3, s / steps));
    }
  }
  const total = points.length;
  const headings = new Array(total);
  const arc = new Array(total + 1);
  arc[0] = 0;
  for (let i = 0; i < total; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % total];
    headings[i] = Math.atan2(b[1] - a[1], b[0] - a[0]);
    arc[i + 1] = arc[i] + distance(a, b);
  }
  const length = arc[total];
  const grid = new Map();
  for (let i = 0; i < total; i += 1) {
    const key = `${Math.floor(points[i][0] / GRID_CELL)},${Math.floor(points[i][1] / GRID_CELL)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  }
  const random = makeRandom(seed);
  const decor = buildDecor(random, points, headings, total);
  const obstacles = buildObstacles(random, points, headings, total);
  const gates = [0.25, 0.5, 0.75].map((f) => Math.floor(f * total) % total);
  return {
    points, headings, arc, length, total, grid, decor, obstacles, gates,
    halfWidth: TRACK_HALF_WIDTH,
  };
}

/** Signed distance from (x, y) to the centreline; also the nearest sample. */
export function nearestSample(track, x, y) {
  const cx = Math.floor(x / GRID_CELL);
  const cy = Math.floor(y / GRID_CELL);
  let best = -1;
  let bestD2 = Infinity;
  for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
    for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
      const cell = track.grid.get(`${gx},${gy}`);
      if (!cell) continue;
      for (const i of cell) {
        const dx = track.points[i][0] - x;
        const dy = track.points[i][1] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) { bestD2 = d2; best = i; }
      }
    }
  }
  if (best === -1) {
    for (let i = 0; i < track.total; i += 4) {
      const dx = track.points[i][0] - x;
      const dy = track.points[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
  }
  const px = track.points[best][0];
  const py = track.points[best][1];
  const h = track.headings[best];
  const nx = -Math.sin(h);
  const ny = Math.cos(h);
  const lateral = (x - px) * nx + (y - py) * ny;
  return { index: best, dist: Math.sqrt(bestD2), lateral, along: track.arc[best] };
}

/** Scatter sand speckles, rock outcrops and dry bushes away from the racing line. */
function buildDecor(random, points, headings, total) {
  const speckles = [];
  for (let i = 0; i < 2400; i += 1) {
    speckles.push([random() * WORLD_WIDTH, random() * WORLD_HEIGHT, random()]);
  }
  const rocks = [];
  for (let i = 0; i < 90; i += 1) {
    const s = Math.floor(random() * total);
    const side = random() < 0.5 ? -1 : 1;
    const off = TRACK_HALF_WIDTH + range(random, 90, 420);
    const h = headings[s];
    const x = points[s][0] + -Math.sin(h) * side * off + range(random, -60, 60);
    const y = points[s][1] + Math.cos(h) * side * off + range(random, -60, 60);
    if (x < 40 || y < 40 || x > WORLD_WIDTH - 40 || y > WORLD_HEIGHT - 40) continue;
    rocks.push({ x, y, r: range(random, 26, 78), tone: random(), crags: 5 + Math.floor(random() * 4) });
  }
  const bushes = [];
  for (let i = 0; i < 140; i += 1) {
    const s = Math.floor(random() * total);
    const side = random() < 0.5 ? -1 : 1;
    const off = TRACK_HALF_WIDTH + range(random, 30, 300);
    const h = headings[s];
    bushes.push({
      x: points[s][0] + -Math.sin(h) * side * off,
      y: points[s][1] + Math.cos(h) * side * off,
      r: range(random, 6, 16), tone: random(),
    });
  }
  const banners = [];
  const bannerWords = ['EMBER', 'CANYON', 'RALLY', 'DUST'];
  for (let i = 0; i < 8; i += 1) {
    const s = Math.floor((i / 8) * total);
    banners.push({ index: s, word: bannerWords[i % bannerWords.length] });
  }
  return { speckles, rocks, bushes, banners };
}

/** Rocks, cacti and tyre stacks just off the racing line; collisions are circles. */
function buildObstacles(random, points, headings, total) {
  const list = [];
  const kinds = ['rock', 'cactus', 'barrel', 'tyres'];
  for (let i = 0; i < 64; i += 1) {
    const s = Math.floor(random() * total);
    const side = random() < 0.5 ? -1 : 1;
    const off = TRACK_HALF_WIDTH + range(random, 26, 120);
    const h = headings[s];
    const x = points[s][0] + -Math.sin(h) * side * off;
    const y = points[s][1] + Math.cos(h) * side * off;
    if (x < 30 || y < 30 || x > WORLD_WIDTH - 30 || y > WORLD_HEIGHT - 30) continue;
    const kind = pick(random, kinds);
    list.push({
      x, y, kind,
      r: kind === 'rock' ? range(random, 20, 34) : kind === 'tyres' ? 22 : 13,
    });
  }
  return list;
}
