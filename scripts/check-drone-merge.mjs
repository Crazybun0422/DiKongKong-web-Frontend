import test from 'node:test';
import assert from 'node:assert/strict';
import Matter from 'matter-js';
import { LEVELS, FINAL_LEVEL, SPAWN_LEVEL, AUTO_FIRE_INTERVAL, createGame } from '../src/games/drone-merge/core.mjs';

const advance = (game, frames) => { for (let i = 0; i < frames; i++) game.step(); };
const physicsOnly = (options = {}) => createGame(Matter, { autoFire: false, ...options });

test('emitted balls stay separated and cannot merge before landing', () => {
  const g = createGame(Matter); advance(g, 55);
  assert.equal(g.state.totalDrops, 3);
  assert.equal(g.state.score, 0, 'free-falling balls must not merge near the emitter');
  assert.equal(g.orbs.length, 3);
  const balls = [...g.orbs].sort((a, b) => a.position.y - b.position.y);
  for (let i = 1; i < balls.length; i++) {
    assert.ok(balls[i].position.y - balls[i - 1].position.y >= LEVELS[0].radius * 2, 'emitted balls must clear each other');
  }
});
test('airborne touching brands stay separate, then merge after reaching the bowl', () => {
  const g = physicsOnly(); g.addOrb(0, 240, 240); g.addOrb(0, 280, 240);
  advance(g, 1); assert.equal(g.state.score, 0); assert.equal(g.orbs.length, 2);
  advance(g, 300); assert.equal(g.orbs.length, 1); assert.equal(g.orbs[0].plugin.level, 1);
});
test('an existing contact can merge when it lands without a new collision-start event', () => {
  const g = physicsOnly(); g.engine.gravity.y = 0;
  const lower = g.addOrb(0, 260, 575), upper = g.addOrb(0, 260, 532);
  g.step(); assert.equal(g.state.score, 0);
  Matter.Body.translate(lower, { x: 0, y: 8 }); Matter.Body.translate(upper, { x: 0, y: 8 });
  g.step(); assert.equal(g.state.score, 10); assert.equal(g.orbs.length, 1);
});
test('balls lose merge eligibility when they bounce away from the supported pile', () => {
  const g = physicsOnly(); g.engine.gravity.y = 0;
  const a = g.addOrb(0, 195, 570), b = g.addOrb(0, 325, 570);
  g.step(); assert.ok(a.plugin.supported && b.plugin.supported);
  Matter.Body.setPosition(a, { x: 240, y: 240 }); Matter.Body.setPosition(b, { x: 280, y: 240 });
  g.step(); assert.equal(g.state.score, 0); assert.equal(g.orbs.length, 2);
  assert.ok(!a.plugin.supported && !b.plugin.supported);
});
test('a dropped ball visibly rebounds from the floor', () => {
  const g = physicsOnly(), orb = g.addOrb(0, 260, 240);
  let impactY = null, top = Infinity;
  for (let i = 0; i < 180; i++) {
    const velocityBefore = orb.velocity.y; g.step();
    if (impactY === null && velocityBefore > 1 && orb.velocity.y < -1) impactY = orb.position.y;
    if (impactY !== null) top = Math.min(top, orb.position.y);
  }
  assert.ok(impactY !== null && impactY - top > 40, `expected a clear rebound, measured ${impactY - top}px`);
});

test('seven total levels end at DJI Mavic 3 Pro, UOM and denied', () => {
  assert.equal(LEVELS.length, 7); assert.equal(FINAL_LEVEL, 6);
  assert.equal(LEVELS[0].label, 'ATOM SE'); assert.equal(LEVELS[4].brand, 'DJI'); assert.equal(LEVELS[4].label, 'MAVIC 3 PRO');
  assert.equal(LEVELS[5].brand, 'UOM'); assert.equal(LEVELS[6].name, '不予批准');
});
test('without any input, shots automatically repeat and always use the lowest brand', () => {
  assert.equal(AUTO_FIRE_INTERVAL, 300);
  const shots = []; const g = createGame(Matter, { onDrop: b => shots.push(b.plugin.level) });
  advance(g, 17); assert.equal(shots.length, 0);
  advance(g, 1); assert.equal(shots.length, 1);
  advance(g, 162); assert.equal(shots.length, 10, '10 shots in 3 seconds');
  assert.deepEqual(shots, Array(10).fill(SPAWN_LEVEL)); assert.ok(g.state.score > 0);
  assert.equal(g.drop, undefined, 'manual fire is not exposed');
});
test('aiming changes only horizontal drop position, never triggers a shot', () => {
  const positions = []; const g = createGame(Matter, { onDrop: b => positions.push({ x: b.position.x, y: b.position.y, level: b.plugin.level }) });
  g.setAim(-999); assert.equal(g.state.totalDrops, 0); advance(g, 18);
  g.setAim(999); assert.equal(g.state.totalDrops, 1); advance(g, 18);
  assert.equal(positions[0].x, 152 + LEVELS[0].radius);
  assert.equal(positions[1].x, 368 - LEVELS[0].radius);
  assert.ok(positions.every(p => p.y === 75 && p.level === 0));
  g.setAim(NaN); assert.ok(Number.isFinite(g.state.aim));
});
test('pause freezes both firing and physics, resume does not burst, restart clears the timer', () => {
  const g = createGame(Matter); advance(g, 60); g.togglePause();
  const time = g.state.time, shots = g.state.totalDrops, y = g.orbs[0].position.y;
  advance(g, 500); assert.equal(g.state.time, time); assert.equal(g.state.totalDrops, shots); assert.equal(g.orbs[0].position.y, y);
  g.togglePause(); advance(g, 1); assert.equal(g.state.totalDrops, shots);
  g.reset(); assert.equal(g.orbs.length, 0); assert.equal(g.state.totalDrops, 0); assert.equal(g.state.aim, 260);
  advance(g, 17); assert.equal(g.state.totalDrops, 0); advance(g, 1); assert.equal(g.state.totalDrops, 1);
});
test('three simultaneous contacts do not consume one body twice', () => {
  const g = physicsOnly(); [220, 260, 300].forEach(x => g.addOrb(0, x, 510)); advance(g, 240);
  assert.deepEqual(g.orbs.map(b => b.plugin.level).sort(), [0, 1]); assert.equal(g.state.score, 10);
});
test('different models from the same brand do not merge', () => {
  const g = physicsOnly(); g.addOrb(1, 210, 510); g.addOrb(2, 290, 510); advance(g, 240);
  assert.equal(g.orbs.length, 2); assert.equal(g.state.score, 0);
});
test('two DJI merge into UOM, and two UOM reach the final logo and stop firing', () => {
  const merges = []; const g = physicsOnly({ onMerge: e => merges.push(e.level) });
  g.addOrb(4, 190, 480); g.addOrb(4, 330, 480); advance(g, 240);
  assert.equal(g.orbs.length, 1); assert.equal(g.orbs[0].plugin.level, 5);
  g.addOrb(5, 260, 250); advance(g, 500);
  assert.deepEqual(merges, [5, 6]); assert.equal(g.state.status, 'won'); assert.equal(g.state.score, 480);
  const time = g.state.time; advance(g, 500); assert.equal(g.state.time, time);
});

test('two final-tier logos never create an eighth level', () => {
  const g = physicsOnly(); g.addOrb(FINAL_LEVEL, 175, 480); g.addOrb(FINAL_LEVEL, 345, 480);
  advance(g, 300);
  assert.equal(g.orbs.length, 2); assert.equal(g.state.score, 0);
  assert.ok(g.orbs.every(b => b.plugin.level === FINAL_LEVEL));
});
test('overflow ends the game and stops automatic firing', () => {
  const g = createGame(Matter); const orb = g.addOrb(0, 175, 100); Matter.Sleeping.set(orb, true);
  advance(g, 290); assert.equal(g.state.status, 'over');
  const shots = g.state.totalDrops; advance(g, 300); assert.equal(g.state.totalDrops, shots);
});
test('sustained automatic play has finite bodies contained in the bowl', () => {
  const g = createGame(Matter);
  for (let i = 0; i < 100 && g.state.status === 'playing'; i++) { g.setAim(160 + i * 71 % 210); advance(g, AUTO_FIRE_INTERVAL / (1000 / 60)); }
  assert.ok(g.state.totalDrops > 20);
  for (const b of g.orbs) { assert.ok(Number.isFinite(b.position.x)); assert.ok(b.position.y < 630); assert.ok(b.position.x > 0 && b.position.x < 520); }
});
