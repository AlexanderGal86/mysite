// Сетка широты и долготы на планете: ортографическая проекция сферы с центром и радиусом дуги.
const DEG = Math.PI / 180;
const LAT_STEP = 4.5 * DEG;
const LON_STEP = 5 * DEG;
const LINE_WIDTH = 5.5;
const LINE_HALO = 2.5;
const LINE_HALO_ALPHA = 0.14;
const LINE_ALPHA = 0.62;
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

// Альфа белой полупрозрачной линии в CSS-точке поверхности планеты; ширина постоянна в экранных пикселях.
export function planetGridAlpha(px, py, arc, calm = 1) {
  if (calm <= 0 || !sampleGlobe(px, py, arc)) return 0;
  const latPx = nearestOffset(globe.lat, LAT_STEP) / Math.max(globe.latRate, MIN_DEN);
  const lonPx = nearestOffset(globe.lon, LON_STEP) / Math.max(globe.lonRate, MIN_DEN);
  const dist = Math.min(latPx, lonPx);
  const core = Math.max(0, Math.min(1, LINE_WIDTH / 2 + 0.5 - dist));
  const halo = Math.max(0, Math.min(1, LINE_WIDTH / 2 + LINE_HALO - dist)) * LINE_HALO_ALPHA;
  return Math.min(1, core + halo) * LINE_ALPHA * calm;
}
