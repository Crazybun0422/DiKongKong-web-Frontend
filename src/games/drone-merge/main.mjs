import Matter from 'matter-js';
import { LEVELS, FINAL_LEVEL, SPAWN_LEVEL, AUTO_FIRE_INTERVAL, createGame } from './core.mjs';
import deniedUrl from './assets/uom-denied.png';
import './style.css';

const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const nextCtx = $('next').getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let best = 0, soundEnabled = false;
try { best = Math.max(0, Number(localStorage.getItem('drone-merge.best')) || 0); } catch {}
const imageUrls = import.meta.glob('./assets/*.{png,svg}', { eager: true, query: '?url', import: 'default' });
const artwork = LEVELS.map(item => {
  const img = new Image();
  img.onload = () => drawNext();
  img.src = imageUrls[`./assets/${item.image}`];
  return img;
});
const particles = [], floats = [], rings = [];
let game, audioContext, endTimer, modalPaused = false, shake = 0;
let lastFrame = 0, accumulator = 0, previousStatus = 'playing';

function tone(level, drop = false) {
  if (!soundEnabled) return;
  try {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    audioContext.resume();
    const t = audioContext.currentTime;
    const notes = drop ? [220] : [330, 415, 494 + level * 22];
    notes.forEach((hz, i) => {
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain();
      oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(hz, t + i * .045);
      gain.gain.setValueAtTime(0, t + i * .045); gain.gain.linearRampToValueAtTime(.08, t + i * .045 + .012); gain.gain.exponentialRampToValueAtTime(.001, t + i * .045 + .2);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(t + i * .045); oscillator.stop(t + i * .045 + .22);
    });
  } catch {}
}

function drawBadge(context, level, x, y, r, alpha = 1) {
  const item = LEVELS[level];
  // Keep aircraft and model labels upright even when the physics body rotates.
  context.save(); context.translate(x, y); context.globalAlpha *= alpha;
  context.shadowColor = '#0005'; context.shadowBlur = 8; context.shadowOffsetY = 4;
  context.beginPath(); context.arc(0, 0, r, 0, Math.PI * 2); context.fillStyle = item.color; context.fill();
  context.shadowColor = 'transparent';
  context.save(); context.beginPath(); context.arc(0, 0, r - 2, 0, Math.PI * 2); context.clip();
  const img = artwork[level], loaded = img.complete && img.naturalWidth;
  if (!item.label && loaded) {
    context.drawImage(img, -r + 1, -r + 1, r * 2 - 2, r * 2 - 2);
  } else {
    const gradient = context.createLinearGradient(0, -r, 0, r); gradient.addColorStop(0, '#fff9'); gradient.addColorStop(1, '#ffffff05');
    context.fillStyle = gradient; context.fillRect(-r, -r, r * 2, r * 2);
    if (loaded) {
      // Use the existing transparent image at its original aspect ratio.
      const scale = r * 1.86 / Math.max(img.naturalWidth, img.naturalHeight);
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      context.drawImage(img, -w / 2, -h / 2 - r * .13, w, h);
    }
    context.fillStyle = '#142f38'; context.textAlign = 'center'; context.textBaseline = 'middle';
    context.font = `800 ${Math.max(7.5, r * .23)}px Arial,'Microsoft YaHei',sans-serif`;
    context.fillText(item.label || item.name, 0, loaded ? r * .62 : 0, r * 1.5);
  }
  context.restore();
  context.beginPath(); context.arc(0, 0, r - 1.2, 0, Math.PI * 2); context.strokeStyle = '#ffffff70'; context.lineWidth = 1.8; context.stroke();
  context.beginPath(); context.arc(0, 0, r - 4.5, Math.PI * 1.15, Math.PI * 1.6); context.strokeStyle = '#ffffff60'; context.lineWidth = 1.3; context.stroke();
  context.restore();
}

function drawNext() { nextCtx.clearRect(0, 0, 112, 96); drawBadge(nextCtx, SPAWN_LEVEL, 56, 46, 37); }

function syncHUD() {
  if (!game) return;
  const s = game.state;
  best = Math.max(best, s.score);
  try { best = Math.max(best, Number(localStorage.getItem('drone-merge.best')) || 0); localStorage.setItem('drone-merge.best', best); } catch {}
  $('score').textContent = s.score.toLocaleString(); $('best').textContent = best.toLocaleString();
  const highest = LEVELS[s.maxLevel];
  $('level-label').textContent = `${s.maxLevel + 1} / ${LEVELS.length} · ${highest.name}`;
  canvas.dataset.shots = String(s.totalDrops); canvas.dataset.aim = String(s.aim); canvas.dataset.status = s.status;
  $('status-label').innerHTML = `<i></i> ${{ playing: '自动发射中', paused: '已暂停', won: '合成完成', over: '本局结束' }[s.status]}`;
  $('pause-layer').classList.toggle('hidden', s.status !== 'paused');
  $('pause').innerHTML = s.status === 'paused' ? '<span>▷</span> 继续' : '<span>Ⅱ</span> 暂停';
  $('pause').disabled = s.status === 'won' || s.status === 'over';
  drawNext();
  if ((s.status === 'won' || s.status === 'over') && s.status !== previousStatus) {
    clearTimeout(endTimer);
    endTimer = setTimeout(() => { if (game.state.status === 'won' || game.state.status === 'over') showResult(); }, s.status === 'won' ? 1000 : 250);
  }
  previousStatus = s.status;
}
function onMerge({ x, y, level, points, combo }) {
  tone(level); shake = reducedMotion ? 0 : Math.min(5, level * .55);
  const color = LEVELS[level].color;
  rings.push({ x, y, r: LEVELS[level].radius * .5, life: 1, color });
  floats.push({ x, y, text: level === FINAL_LEVEL ? '不予批准！' : `${combo > 1 ? `${combo} 连合 · ` : ''}+${points}`, life: 1.5, color });
  if (!reducedMotion) for (let i = 0; i < 16 + level; i++) {
    const a = Math.random() * Math.PI * 2, speed = 35 + Math.random() * 100;
    particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 20, life: .7 + Math.random() * .4, color, r: Math.random() * 2.5 + 1 });
  }
}
game = createGame(Matter, { onMerge, onChange: syncHUD, onDrop: () => tone(0, true) });
syncHUD();

function vesselPath() { ctx.beginPath(); ctx.moveTo(381, 108); ctx.lineTo(381, 155.42); ctx.arc(260, 365, 242, -Math.PI / 3, 4 * Math.PI / 3); ctx.lineTo(139, 108); }
function render(delta) {
  ctx.setTransform(2, 0, 0, 2, 0, 0); ctx.clearRect(0, 0, 520, 660);
  ctx.strokeStyle = '#91b5b707'; ctx.lineWidth = 1;
  for (let x = 0; x < 520; x += 26) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 660); ctx.stroke(); }
  for (let y = 0; y < 660; y += 26) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(520, y); ctx.stroke(); }
  ctx.save();
  if (shake > .1) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= .88; }
  // The glass bowl and a tiny calibration scale make the play area feel tangible.
  vesselPath(); ctx.closePath(); const fill = ctx.createLinearGradient(0, 150, 0, 610); fill.addColorStop(0, '#d9bd7501'); fill.addColorStop(1, '#d9bd750b'); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = '#d9bd7520'; ctx.lineWidth = 1;
  for (let i = 0; i < 9; i++) { const a = .3 + i * .31; const x = 260 + Math.cos(a) * 225, y = 365 + Math.sin(a) * 225; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - Math.cos(a) * (i % 2 ? 4 : 8), y - Math.sin(a) * (i % 2 ? 4 : 8)); ctx.stroke(); }
  ctx.save(); ctx.setLineDash([4, 6]); ctx.strokeStyle = game.state.danger > 0 ? '#f78d80b0' : '#90a5a737'; ctx.beginPath(); ctx.moveTo(148, 146); ctx.lineTo(372, 146); ctx.stroke(); ctx.restore();
  if (game.state.danger > 0) { ctx.fillStyle = '#ffaba2'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`机库快满了 · ${Math.max(1, Math.ceil((3000 - game.state.danger) / 1000))}`, 260, 173); }
  if (game.state.status === 'playing') {
    const x = game.state.aim, r = LEVELS[SPAWN_LEVEL].radius;
    let end = 365 + Math.sqrt(Math.max(0, (232 - r) ** 2 - (x - 260) ** 2));
    for (const orb of game.orbs) { const dx = Math.abs(orb.position.x - x), sum = orb.circleRadius + r; if (dx < sum && orb.position.y > 75) end = Math.min(end, orb.position.y - Math.sqrt(sum ** 2 - dx ** 2)); }
    ctx.save(); ctx.setLineDash([3, 7]); ctx.strokeStyle = '#c5f19b35'; ctx.beginPath(); ctx.moveTo(x, 75 + r); ctx.lineTo(x, Math.max(75 + r, end)); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#c5f19b33'; ctx.beginPath(); ctx.ellipse(x, Math.max(80, end + r), 11, 3, 0, 0, Math.PI * 2); ctx.fill();
    const progress = Math.min(1, (game.state.time - game.state.lastDrop) / AUTO_FIRE_INTERVAL);
    drawBadge(ctx, SPAWN_LEVEL, x, 75, r, .45 + progress * .55);
    ctx.fillStyle = '#c5f19b'; ctx.beginPath(); ctx.moveTo(x - 3, 75 + r + 8); ctx.lineTo(x + 3, 75 + r + 8); ctx.lineTo(x, 75 + r + 12); ctx.fill();
  }
  for (const orb of game.orbs) drawBadge(ctx, orb.plugin.level, orb.position.x, orb.position.y, orb.circleRadius);
  vesselPath(); ctx.strokeStyle = '#d9bd7518'; ctx.lineWidth = 15; ctx.stroke();
  vesselPath(); ctx.strokeStyle = '#927b4e'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.stroke();
  vesselPath(); ctx.strokeStyle = '#ddc68c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#f6dfaa'; ctx.lineWidth = 3;
  for (const x of [139, 381]) { ctx.beginPath(); ctx.moveTo(x - 9, 108); ctx.lineTo(x + 9, 108); ctx.stroke(); }
  const dt = Math.min(delta, .033);
  for (let i = rings.length - 1; i >= 0; i--) { const p = rings[i]; p.life -= dt * 2; p.r += dt * 85; if (p.life <= 0) { rings.splice(i, 1); continue; } ctx.globalAlpha = p.life; ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = particles.length - 1; i >= 0; i--) { const p = particles[i]; p.life -= dt; if (p.life <= 0) { particles.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 90 * dt; ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
  for (let i = floats.length - 1; i >= 0; i--) { const p = floats[i]; p.life -= dt; p.y -= dt * 30; if (p.life <= 0) { floats.splice(i, 1); continue; } ctx.globalAlpha = Math.min(1, p.life * 2); ctx.fillStyle = p.color; ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.shadowColor = '#10272e'; ctx.shadowBlur = 8; ctx.fillText(p.text, p.x, p.y); ctx.shadowBlur = 0; }
  ctx.globalAlpha = 1; ctx.restore();
  $('playfield').classList.toggle('danger', game.state.danger > 0);
}
function frame(now) {
  const elapsed = lastFrame ? Math.min(60, now - lastFrame) : 16.67; lastFrame = now;
  if (game.state.status === 'playing') { accumulator += elapsed; while (accumulator >= 1000 / 60) { game.step(); accumulator -= 1000 / 60; } } else accumulator = 0;
  render(elapsed / 1000); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

function position(event) { const bounds = canvas.getBoundingClientRect(); game.setAim((event.clientX - bounds.left) / bounds.width * 520); canvas.dataset.aim = String(game.state.aim); }
let pointerDown = false;
canvas.addEventListener('pointerdown', e => { if (e.isPrimary === false) return; position(e); pointerDown = true; canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); });
canvas.addEventListener('pointermove', e => { if (e.isPrimary !== false && (pointerDown || e.pointerType === 'mouse')) position(e); });
canvas.addEventListener('pointerup', e => { if (!pointerDown || e.isPrimary === false) return; position(e); pointerDown = false; });
canvas.addEventListener('pointercancel', () => { pointerDown = false; });
canvas.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); game.setAim(game.state.aim + (e.key === 'ArrowLeft' ? -12 : 12)); canvas.dataset.aim = String(game.state.aim); }
  if (e.code === 'Space') e.preventDefault();
  if (e.key.toLowerCase() === 'p') { e.preventDefault(); game.togglePause(); }
});

function reset() {
  clearTimeout(endTimer); $('modal').close(); modalPaused = false; particles.length = 0; floats.length = 0; rings.length = 0;
  accumulator = 0; previousStatus = 'playing'; game.reset(); canvas.focus({ preventScroll: true });
}
function openModal(html) { $('modal-content').innerHTML = html; if (!$('modal').open) $('modal').showModal(); }
function closeModal() { $('modal').close(); }
$('close-modal').onclick = closeModal;
$('modal').addEventListener('close', () => { if (modalPaused && game.state.status === 'paused') game.togglePause(); modalPaused = false; canvas.focus({ preventScroll: true }); });
$('modal').addEventListener('click', e => { if (e.target === $('modal')) { const r = $('modal').getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal(); } });
$('restart').onclick = () => {
  if (!game.orbs.length || ['won', 'over'].includes(game.state.status)) { reset(); return; }
  modalPaused = game.state.status === 'playing'; if (modalPaused) game.togglePause();
  openModal('<span class="dialog-kicker">ONE MORE FLIGHT</span><h2>再开一局？</h2><p>当前机库会清空，历史最佳会保留。</p><button class="primary" id="confirm-restart">重新开始 →</button><button class="secondary" id="cancel-restart">继续这一局</button>');
  $('confirm-restart').onclick = () => reset(); $('cancel-restart').onclick = closeModal;
};
$('pause').onclick = () => game.togglePause(); $('resume').onclick = () => { game.togglePause(); canvas.focus({ preventScroll: true }); };
$('sound').onclick = () => { soundEnabled = !soundEnabled; $('sound').setAttribute('aria-pressed', String(soundEnabled)); $('sound').innerHTML = `<span>♪</span> 音效${soundEnabled ? '开' : '关'}`; if (soundEnabled) tone(2); };
function showResult() {
  const won = game.state.status === 'won';
  openModal(`<span class="dialog-kicker">${won ? 'MISSION COMPLETED. FLIGHT DENIED.' : 'HANGAR FULL. TRY AGAIN.'}</span>${won ? `<div><img class="dialog-icon" src="${deniedUrl}" alt="UOM 不予批准"></div>` : '<div style="font-size:52px;margin-top:16px;color:var(--gold)">↻</div>'}<h2>${won ? '合成成功，起飞失败。' : '机库装不下梦想了。'}</h2><p>${won ? 'DJI 大疆 → UOM → 不予批准' : `本次最高合成：${LEVELS[game.state.maxLevel].name}`}</p><div class="result-score">${game.state.score.toLocaleString()}</div><p>本局得分</p><button class="primary" id="play-again">再来一局 <span>→</span></button><button class="secondary" id="see-board">看看我的机库</button>`);
  $('play-again').onclick = () => reset(); $('see-board').onclick = closeModal;
}
document.addEventListener('visibilitychange', () => { lastFrame = 0; accumulator = 0; if (document.hidden && game.state.status === 'playing') game.togglePause(); });
