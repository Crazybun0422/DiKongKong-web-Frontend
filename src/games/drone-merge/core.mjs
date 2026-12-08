export const LEVELS = [
  { name: '博坦 ATOM SE', brand: 'POTENSIC', label: 'ATOM SE', image: 'potensic-atom-se.png', color: '#71c8cb', radius: 23 },
  { name: 'DJI Neo', brand: 'DJI', label: 'DJI NEO', image: 'dji-neo.png', color: '#f4ba70', radius: 35 },
  { name: 'DJI Mini 4 Pro', brand: 'DJI', label: 'MINI 4 PRO', image: 'dji-mini-4-pro.png', color: '#b79cdd', radius: 47 },
  { name: 'DJI Air 3S', brand: 'DJI', label: 'AIR 3S', image: 'dji-air-3s.png', color: '#8fafe5', radius: 59 },
  { name: 'DJI 大疆 Mavic 3 Pro', brand: 'DJI', label: 'MAVIC 3 PRO', image: 'dji-mavic-3-pro.png', color: '#e7f5ef', radius: 71 },
  { name: 'UOM', brand: 'UOM', image: 'uom.svg', color: '#66b4ff', radius: 80 },
  { name: '不予批准', brand: '不予批准', image: 'uom-denied.png', color: '#fa837d', radius: 90 },
];

export const FINAL_LEVEL = LEVELS.length - 1;
export const SPAWN_LEVEL = 0;
export const AUTO_FIRE_INTERVAL = 300;

export function createGame(Matter, { autoFire = true, onDrop = () => {}, onMerge = () => {}, onChange = () => {} } = {}) {
  const { Engine, Bodies, Body, Composite } = Matter;
  const engine = Engine.create({ enableSleeping: true, gravity: { x: 0, y: 1.05 } });
  engine.positionIterations = 8;
  const walls = [];
  const start = -Math.PI / 3, sweep = 5 * Math.PI / 3;
  // A circular bottle, open at the top, made of overlapping static segments.
  for (let i = 0; i < 80; i++) {
    const a = start + sweep * i / 80, b = start + sweep * (i + 1) / 80;
    const x1 = 260 + 242 * Math.cos(a), y1 = 365 + 242 * Math.sin(a);
    const x2 = 260 + 242 * Math.cos(b), y2 = 365 + 242 * Math.sin(b);
    walls.push(Bodies.rectangle((x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) + 3, 12, { isStatic: true, angle: Math.atan2(y2 - y1, x2 - x1), friction: .15, plugin: { landingSurface: true } }));
  }
  walls.push(Bodies.rectangle(139, 132, 12, 48, { isStatic: true }), Bodies.rectangle(381, 132, 12, 48, { isStatic: true }));
  Composite.add(engine.world, walls);
  let orbs = [], pending = [], seq = 0;
  const state = { score: 0, maxLevel: 0, aim: 260, status: 'playing', time: 0, lastDrop: 0, totalDrops: 0, danger: 0, combo: 0, lastMerge: -5000 };
  function addOrb(level, x, y, options = {}) {
    const r = LEVELS[level].radius;
    const body = Bodies.circle(x, y, r, { restitution: .52, friction: .13, frictionStatic: .35, frictionAir: .004, density: .0018, sleepThreshold: 80 });
    body.plugin = { level, born: state.time, uid: ++seq, supported: false, ...options };
    orbs.push(body); Composite.add(engine.world, body); return body;
  }
  function updateMergeContacts() {
    const live = new Set(orbs.map(body => body.id));
    const contacts = engine.pairs.list.filter(({ isActive, bodyA: a, bodyB: b }) =>
      isActive && (!a.isStatic || !b.isStatic) &&
      (a.isStatic || live.has(a.id)) && (b.isStatic || live.has(b.id)));
    const neighbors = new Map(orbs.map(body => [body.id, []]));
    const supported = new Set(), queue = [];
    const support = id => { if (!supported.has(id)) { supported.add(id); queue.push(id); } };
    for (const { bodyA: a, bodyB: b } of contacts) {
      if (a.isStatic) { if (a.plugin.landingSurface) support(b.id); }
      else if (b.isStatic) { if (b.plugin.landingSurface) support(a.id); }
      else { neighbors.get(a.id).push(b.id); neighbors.get(b.id).push(a.id); }
    }
    // A merge needs a current contact path to the bowl, not a remembered landing.
    // Recompute after each step so bouncing balls become airborne again.
    for (let i = 0; i < queue.length; i++) for (const id of neighbors.get(queue[i])) support(id);
    for (const orb of orbs) orb.plugin.supported = supported.has(orb.id);
    pending = [];
    for (const pair of contacts) {
      const a = pair.bodyA, b = pair.bodyB;
      if (a.isStatic || b.isStatic || a.plugin.level !== b.plugin.level || a.plugin.level >= FINAL_LEVEL) continue;
      if (!supported.has(a.id) || !supported.has(b.id)) continue;
      pending.push([a, b]);
    }
  }
  function mergePending() {
    const used = new Set();
    for (const [a, b] of pending) {
      if (used.has(a.id) || used.has(b.id) || !orbs.includes(a) || !orbs.includes(b)) continue;
      used.add(a.id); used.add(b.id);
      const level = a.plugin.level + 1, r = LEVELS[level].radius;
      const x = Math.max(r + 26, Math.min(494 - r, (a.position.x + b.position.x) / 2));
      const y = Math.min(598 - r, (a.position.y + b.position.y) / 2);
      Composite.remove(engine.world, [a, b]);
      orbs = orbs.filter(o => o !== a && o !== b);
      const orb = addOrb(level, x, y);
      Body.setVelocity(orb, { x: (a.velocity.x + b.velocity.x) * .17, y: Math.max(-7, Math.min(-4.5, (a.velocity.y + b.velocity.y) * .12)) });
      state.combo = state.time - state.lastMerge < 1500 ? state.combo + 1 : 1;
      state.lastMerge = state.time;
      const points = 2 ** level * 5;
      state.score += points; state.maxLevel = Math.max(state.maxLevel, level);
      onMerge({ x, y, level, points, combo: state.combo });
      if (level === FINAL_LEVEL) state.status = 'won';
      onChange(state);
    }
    pending = [];
  }
  function step(dt = 1000 / 60) {
    if (state.status !== 'playing') return;
    state.time += dt;
    Engine.update(engine, dt);
    // Includes ongoing contacts: balls touching during their fall can merge once supported.
    updateMergeContacts();
    mergePending();
    if (state.status !== 'playing') return;
    const crowded = orbs.some(o => state.time - o.plugin.born > 1800 && o.position.y - o.circleRadius < 146 && o.speed < 2);
    state.danger = crowded ? state.danger + dt : Math.max(0, state.danger - dt * 2);
    if (state.danger > 3000) { state.status = 'over'; onChange(state); }
    if (autoFire && state.status === 'playing' && state.time - state.lastDrop >= AUTO_FIRE_INTERVAL - .001) fire();
  }
  function aimX(x) { return Math.max(152 + LEVELS[SPAWN_LEVEL].radius, Math.min(368 - LEVELS[SPAWN_LEVEL].radius, x)); }
  function setAim(x) { if (Number.isFinite(x)) state.aim = aimX(x); }
  function fire() {
    const body = addOrb(SPAWN_LEVEL, state.aim, 75);
    // Clear the emitter by at least one diameter before the next scheduled shot.
    const framesBetweenShots = Math.max(1, Math.floor(AUTO_FIRE_INTERVAL / (1000 / 60)));
    Body.setVelocity(body, { x: 0, y: (body.circleRadius * 2 + 6) / framesBetweenShots });
    // Carry the fractional frame remainder to preserve the firing cadence at 60 Hz.
    state.lastDrop += AUTO_FIRE_INTERVAL; state.totalDrops++;
    onDrop(body); onChange(state);
  }
  function reset() {
    Composite.remove(engine.world, orbs); Engine.clear(engine); orbs = []; pending = [];
    Object.assign(state, { score: 0, maxLevel: 0, aim: 260, status: 'playing', time: 0, lastDrop: 0, totalDrops: 0, danger: 0, combo: 0, lastMerge: -5000 });
    onChange(state);
  }
  function togglePause() { if (state.status === 'playing') state.status = 'paused'; else if (state.status === 'paused') state.status = 'playing'; onChange(state); }
  reset();
  return { state, engine, step, reset, aimX, setAim, togglePause, addOrb, get orbs() { return orbs; } };
}
