// Двойная сетка широты и долготы на планете: ортографическая проекция сферы и вращение по долготе.
import { COLOR, quietFade } from './hero-backdrop-geometry.js';

const DEG = Math.PI / 180;
const LAT_STEP = 4.5 * DEG;
const LON_STEP = 5 * DEG;
const LINE_WIDTH = 2;
const LINE_GAP = 1.5;
const HALF_SEP = (LINE_WIDTH + LINE_GAP) / 2;
const HALF_WIDTH = LINE_WIDTH / 2;
const LINE_HALO = 0.5;
const LINE_HALO_ALPHA = 0.1;
const LINE_ALPHA = 0.68;
const SPIN_PERIOD = 360000;
const STEPS_PER_TURN = (Math.PI * 2) / LON_STEP;
const SPIN_STEP_MS = SPIN_PERIOD / STEPS_PER_TURN;
const MIN_DEN = 1e-9;

const AXIS = basis([0.08, 0.48, 0.87]);
const sphere = { x: 0, y: 0, z: 0 };
const globe = { lat: 0, lon: 0, latRate: 1, lonRate: 1 };

function normalize([x, y, z]) {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function basis(pole) {
  const axis = normalize(pole);
  const east = normalize(cross(axis, [0, 0, 1]));
  const north = cross(axis, east);
  return { axis, east, north };
}

function sphereAt(px, py, arc) {
  const dx = px - arc.cx;
  const dy = py - arc.cy;
  const rr = (dx * dx + dy * dy) / (arc.radius * arc.radius);
  if (rr >= 1) return false;
  sphere.x = dx / arc.radius;
  sphere.y = -dy / arc.radius;
  sphere.z = Math.sqrt(Math.max(1 - rr, 1e-12));
  return true;
}

function latitudeRate(q, radius) {
  const { x, y, z } = sphere;
  const { axis } = AXIS;
  const den = radius * Math.sqrt(Math.max(1 - q * q, MIN_DEN));
  const gx = (axis[0] - (x * axis[2]) / z) / den;
  const gy = (-axis[1] + (y * axis[2]) / z) / den;
  return Math.hypot(gx, gy);
}

function longitudeRate(q, bx, cz, radius) {
  const { x, y, z } = sphere;
  const { east, north } = AXIS;
  const scale = 1 / (radius * Math.max(1 - q * q, MIN_DEN));
  const dxE = east[0] - (x * east[2]) / z;
  const dyE = -east[1] + (y * east[2]) / z;
  const dxN = north[0] - (x * north[2]) / z;
  const dyN = -north[1] + (y * north[2]) / z;
  return Math.hypot((cz * dxE - bx * dxN) * scale, (cz * dyE - bx * dyN) * scale);
}

function sampleGlobe(px, py, arc) {
  if (!sphereAt(px, py, arc)) return false;
  const { x, y, z } = sphere;
  const { axis, east, north } = AXIS;
  const q = x * axis[0] + y * axis[1] + z * axis[2];
  const bx = x * east[0] + y * east[1] + z * east[2];
  const cz = x * north[0] + y * north[1] + z * north[2];
  globe.lat = Math.asin(Math.max(-1, Math.min(1, q)));
  globe.lon = Math.atan2(bx, cz);
  globe.latRate = latitudeRate(q, arc.radius);
  globe.lonRate = longitudeRate(q, bx, cz, arc.radius);
  return true;
}

function nearestOffset(angle, step) {
  return Math.abs(angle - Math.round(angle / step) * step);
}

function lineAlpha(dist) {
  if (dist > HALF_WIDTH + LINE_HALO) return 0;
  const core = Math.max(0, Math.min(1, HALF_WIDTH + 0.5 - dist));
  const halo = Math.max(0, Math.min(1, HALF_WIDTH + LINE_HALO - dist)) * LINE_HALO_ALPHA;
  return Math.min(1, core + halo) * LINE_ALPHA;
}

function storePlanetSample(out, index, calm) {
  const latPx = nearestOffset(globe.lat, LAT_STEP) / Math.max(globe.latRate, MIN_DEN);
  const lonStepPx = LON_STEP / Math.max(globe.lonRate, MIN_DEN);
  out.index.push(index);
  out.lonNorm.push(globe.lon / LON_STEP);
  out.lonStepPx.push(lonStepPx);
  out.latPair.push(Math.abs(latPx - HALF_SEP));
  out.calmValues.push(Math.round(calm * 255));
}

function collectPlanetRow(y, spec, out) {
  const cssY = (y + 0.5) / spec.scale;
  for (let x = 0; x < spec.width; x += 1) {
    const cssX = (x + 0.5) / spec.scale;
    const calm = quietFade(cssX, cssY, spec.quiet);
    if (calm <= 0 || !sampleGlobe(cssX, cssY, spec.arc)) continue;
    storePlanetSample(out, y * spec.width + x, calm);
  }
}

// Предрасчёт выборки поверхности планеты: один раз на размер, кадры только смещают фазу долготы.
export function createPlanetGrid({ width, height, scale, arc, quiet = [] }) {
  const out = { index: [], lonNorm: [], lonStepPx: [], latPair: [], calmValues: [] };
  const spec = { width, scale, arc, quiet };
  const yStart = Math.max(0, Math.floor((arc.cy - arc.radius) * scale));
  for (let y = yStart; y < height; y += 1) collectPlanetRow(y, spec, out);
  return {
    width,
    height,
    count: out.index.length,
    index: Uint32Array.from(out.index),
    lonNorm: Float32Array.from(out.lonNorm),
    lonStepPx: Float32Array.from(out.lonStepPx),
    latPair: Float32Array.from(out.latPair),
    calm: Uint8Array.from(out.calmValues),
  };
}

function gridDistances(shift) {
  const latPx = nearestOffset(globe.lat, LAT_STEP) / Math.max(globe.latRate, MIN_DEN);
  const lonPx = nearestOffset(globe.lon + shift, LON_STEP) / Math.max(globe.lonRate, MIN_DEN);
  return Math.min(Math.abs(latPx - HALF_SEP), Math.abs(lonPx - HALF_SEP));
}

// Альфа двойной линии в CSS-точке поверхности планеты; time сдвигает долготу, имитируя вращение сферы.
export function planetGridAlpha(px, py, arc, calm = 1, time = 0) {
  if (calm <= 0 || !sampleGlobe(px, py, arc)) return 0;
  const shift = ((time / SPIN_STEP_MS) % 1) * LON_STEP;
  return lineAlpha(gridDistances(shift)) * calm;
}

function blendGrid(data, at, alpha) {
  const keep = 1 - alpha;
  data[at] = data[at] * keep + COLOR.grid[0] * alpha;
  data[at + 1] = data[at + 1] * keep + COLOR.grid[1] * alpha;
  data[at + 2] = data[at + 2] * keep + COLOR.grid[2] * alpha;
}

// Кадр сетки: двойные тонкие линии широты и долготы ползут по долготе, затем снова расходятся парами.
export function paintPlanetGrid(image, layer, time = 0) {
  const shift = (time / SPIN_STEP_MS) % 1;
  const { count, index, lonNorm, lonStepPx, latPair, calm } = layer;
  const data = image.data;
  for (let k = 0; k < count; k += 1) {
    const phase = lonNorm[k] + shift;
    const frac = phase - Math.round(phase);
    const lonPair = Math.abs(Math.abs(frac) * lonStepPx[k] - HALF_SEP);
    const alpha = lineAlpha(Math.min(latPair[k], lonPair)) * (calm[k] / 255);
    if (alpha <= 0) continue;
    blendGrid(data, index[k] * 4, alpha);
  }
}
