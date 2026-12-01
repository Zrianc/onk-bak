import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  TRACK, START, HOME, YARD, PLAYERS, cellOf, newState, legalMoves, applyMove,
  hasOnTrack, hasWon, aiChoose,
} from './rules.js';

// ---------- Osnovna scena ----------
const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1b1f2a);
scene.fog = new THREE.Fog(0x1b1f2a, 25, 55);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
camera.position.set(0, 14, 12);

const controls = new OrbitControls(camera, canvas);
controls.target.set(0, 0, 0.5);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 8;
controls.maxDistance = 30;
controls.enablePan = false;

scene.add(new THREE.HemisphereLight(0xfff4e0, 0x404a60, 0.9));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(6, 16, 8);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40 });
sun.shadow.bias = -0.0005;
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = 45;
  camera.updateProjectionMatrix();
  // udalji kameru toliko da cijela ploča stane i na uskom (mobilnom) ekranu
  const hfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect);
  const need = Math.max(18.5, 7.2 / Math.tan(hfov / 2) + 1.5);
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, need);
  controls.maxDistance = Math.max(30, need + 6);
}
window.addEventListener('resize', resize);
resize();

// ---------- Ploča ----------
const BOARD_TOP = 0.5;
const CELL_TOP = BOARD_TOP + 0.06;
const toWorld = ([c, r]) => new THREE.Vector3(c - 5, CELL_TOP, r - 5);

function boardTexture() {
  const S = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const px = v => (v + 1) * S / 12;
  g.fillStyle = '#f3e6c8';
  g.fillRect(0, 0, S, S);
  // suptilna tekstura drva
  for (let i = 0; i < 260; i++) {
    g.strokeStyle = `rgba(150,110,60,${Math.random() * 0.05})`;
    g.lineWidth = 1 + Math.random() * 3;
    const y = Math.random() * S;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(S / 3, y + 10, S * 2 / 3, y - 10, S, y + 5); g.stroke();
  }
  // obojeni kutovi s kućicama
  YARD.forEach((cells, p) => {
    const xs = cells.map(c => c[0]), ys = cells.map(c => c[1]);
    const x0 = px(Math.min(...xs) - 0.5) - 6, y0 = px(Math.min(...ys) - 0.5) - 6;
    const w = px(Math.max(...xs) + 0.5) - x0 + 6, h = px(Math.max(...ys) + 0.5) - y0 + 6;
    g.fillStyle = PLAYERS[p].css;
    g.globalAlpha = 0.35;
    roundRect(g, x0, y0, w, h, 28); g.fill();
    g.globalAlpha = 1;
    g.lineWidth = 6; g.strokeStyle = PLAYERS[p].css;
    roundRect(g, x0, y0, w, h, 28); g.stroke();
  });
  // linije staze
  g.strokeStyle = '#6b5233'; g.lineWidth = 10; g.lineCap = 'round'; g.lineJoin = 'round';
  g.beginPath();
  TRACK.forEach(([c, r], i) => (i ? g.lineTo(px(c), px(r)) : g.moveTo(px(c), px(r))));
  g.closePath(); g.stroke();
  // linije prema ciljevima
  HOME.forEach((cells, p) => {
    g.strokeStyle = PLAYERS[p].css; g.lineWidth = 14;
    const entry = TRACK[(START[p] + 39) % 40];
    g.beginPath(); g.moveTo(px(entry[0]), px(entry[1]));
    cells.forEach(([c, r]) => g.lineTo(px(c), px(r)));
    g.stroke();
  });
  // natpis
  g.fillStyle = '#6b5233';
  g.font = 'bold 34px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('Čovječe ne ljuti se', S / 2, px(10.75) + 12);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

const wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.7 });
const board = new THREE.Mesh(
  new THREE.BoxGeometry(12, BOARD_TOP, 12),
  [wood, wood, new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.85 }), wood, wood, wood],
);
board.position.y = BOARD_TOP / 2;
board.receiveShadow = true;
board.castShadow = true;
scene.add(board);

// okvir
const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1a, roughness: 0.6 });
for (const [x, z, w, d] of [[0, -6.15, 12.6, 0.3], [0, 6.15, 12.6, 0.3], [-6.15, 0, 0.3, 12], [6.15, 0, 0.3, 12]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, BOARD_TOP + 0.2, d), frameMat);
  m.position.set(x, (BOARD_TOP + 0.2) / 2, z);
  m.castShadow = m.receiveShadow = true;
  scene.add(m);
}

// stol
const table = new THREE.Mesh(
  new THREE.CylinderGeometry(22, 22, 0.4, 64),
  new THREE.MeshStandardMaterial({ color: 0x2c3242, roughness: 0.95 }),
);
table.position.y = -0.2;
table.receiveShadow = true;
scene.add(table);

// polja
const cellGeo = new THREE.CylinderGeometry(0.4, 0.42, 0.08, 40);
function addCell(cell, color, ring = false) {
  const m = new THREE.Mesh(cellGeo, new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
  const p = toWorld(cell);
  m.position.set(p.x, BOARD_TOP + 0.03, p.z);
  m.receiveShadow = true;
  scene.add(m);
  if (ring) {
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.04, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x3a2a18 }),
    );
    r.rotation.x = Math.PI / 2;
    r.position.set(p.x, BOARD_TOP + 0.07, p.z);
    scene.add(r);
  }
}
const tint = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(0xffffff), k);
TRACK.forEach((c, i) => {
  const owner = START.indexOf(i);
  addCell(c, owner >= 0 ? PLAYERS[owner].color : 0xfffaf0, true);
});
HOME.forEach((cells, p) => cells.forEach(c => addCell(c, tint(PLAYERS[p].color, 0.25), true)));
YARD.forEach((cells, p) => cells.forEach(c => addCell(c, tint(PLAYERS[p].color, 0.45))));

// ---------- Figure ----------
const pawnProfile = [
  [0, 0], [0.32, 0], [0.33, 0.05], [0.3, 0.1], [0.22, 0.16], [0.16, 0.3], [0.12, 0.48],
  [0.17, 0.53], [0.17, 0.57], [0.1, 0.6], [0, 0.6],
].map(([x, y]) => new THREE.Vector2(x, y));
const pawnBodyGeo = new THREE.LatheGeometry(pawnProfile, 32);
const pawnHeadGeo = new THREE.SphereGeometry(0.17, 32, 16);

const pawns = PLAYERS.map((pl, p) => [0, 1, 2, 3].map(i => {
  const mat = new THREE.MeshStandardMaterial({ color: pl.color, roughness: 0.25, metalness: 0.1 });
  const g = new THREE.Group();
  const body = new THREE.Mesh(pawnBodyGeo, mat);
  const head = new THREE.Mesh(pawnHeadGeo, mat);
  head.position.y = 0.72;
  for (const m of [body, head]) { m.castShadow = true; m.userData.pawnRef = { p, i }; }
  g.add(body, head);
  g.userData = { p, i, mat };
  g.visible = false;
  scene.add(g);
  return g;
}));

function placePawn(p, i, progress) {
  pawns[p][i].position.copy(toWorld(cellOf(p, i, progress)));
}

// oznake odredišta
const markerGeo = new THREE.TorusGeometry(0.36, 0.06, 10, 40);
const markers = [];
function showMarkers(moves, color) {
  clearMarkers();
  for (const m of moves) {
    const mk = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    mk.rotation.x = Math.PI / 2;
    mk.position.copy(toWorld(cellOf(G.current, m.pawn, m.to))).setY(CELL_TOP + 0.03);
    mk.userData.move = m;
    scene.add(mk);
    markers.push(mk);
  }
}
function clearMarkers() { markers.splice(0).forEach(m => scene.remove(m)); }

// ---------- Kocka ----------
function dieFace(n) {
  const S = 256, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  g.fillStyle = '#fdfdfb'; g.fillRect(0, 0, S, S);
  g.fillStyle = '#1a1a1a';
  const pos = {
    1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.25, .25], [.5, .5], [.75, .75]],
    4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]],
    5: [[.25, .25], [.75, .25], [.5, .5], [.25, .75], [.75, .75]],
    6: [[.27, .22], [.73, .22], [.27, .5], [.73, .5], [.27, .78], [.73, .78]],
  }[n];
  for (const [x, y] of pos) { g.beginPath(); g.arc(x * S, y * S, S * 0.09, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.35 });
}
// redoslijed lica BoxGeometry: +x, -x, +y, -y, +z, -z
const die = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), [3, 4, 1, 6, 2, 5].map(dieFace));
die.castShadow = true;
const DIE_REST_Y = CELL_TOP + 0.35;
die.position.set(0, DIE_REST_Y, 0);
scene.add(die);

const FACE_UP = {
  1: new THREE.Euler(0, 0, 0), 6: new THREE.Euler(Math.PI, 0, 0),
  2: new THREE.Euler(-Math.PI / 2, 0, 0), 5: new THREE.Euler(Math.PI / 2, 0, 0),
  3: new THREE.Euler(0, 0, Math.PI / 2), 4: new THREE.Euler(0, 0, -Math.PI / 2),
};

// ---------- Animacije ----------
const tweens = [];
function tween(dur, fn) {
  return new Promise(res => tweens.push({ t0: performance.now(), dur: dur * 1000, fn, res }));
}
const sleep = s => new Promise(r => setTimeout(r, s * 1000 / speed()));
const ease = t => 1 - Math.pow(1 - t, 3);
const speed = () => (G && G.fast ? 2.2 : 1);

async function rollDieAnim(value) {
  sound('roll');
  const target = new THREE.Quaternion().setFromEuler(FACE_UP[value]);
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
  target.premultiply(yaw);
  const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  const spin = Math.PI * (5 + Math.random() * 3);
  const from = toWorld(YARD[G.current][0]).multiplyScalar(0.45);
  const q = new THREE.Quaternion();
  await tween(1.0 / speed(), t => {
    const e = ease(t);
    die.position.set(from.x * (1 - e), DIE_REST_Y + Math.abs(Math.sin(t * Math.PI * 2.5)) * 1.6 * (1 - t), from.z * (1 - e));
    q.setFromAxisAngle(axis, spin * (1 - e));
    die.quaternion.copy(target).multiply(q);
  });
  die.position.set(0, DIE_REST_Y, 0);
  die.quaternion.copy(target);
  sound('land');
}

async function hop(obj, to, h = 0.55, dur = 0.2) {
  const from = obj.position.clone();
  await tween(dur / speed(), t => {
    obj.position.lerpVectors(from, to, t);
    obj.position.y = from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * h;
  });
  obj.position.copy(to);
  sound('step');
}

// ---------- Zvuk ----------
let actx = null;
function sound(kind) {
  if (!document.getElementById('soundOn').checked) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const o = actx.createOscillator(), gn = actx.createGain();
    const cfg = {
      roll: [220, 0.05, 'square', 0.12], land: [140, 0.08, 'triangle', 0.15], step: [520, 0.04, 'sine', 0.06],
      capture: [180, 0.25, 'sawtooth', 0.12], six: [880, 0.15, 'sine', 0.1], win: [660, 0.6, 'triangle', 0.15],
    }[kind];
    o.type = cfg[2]; o.frequency.value = cfg[0];
    if (kind === 'capture') o.frequency.exponentialRampToValueAtTime(60, actx.currentTime + cfg[1]);
    if (kind === 'win' || kind === 'six') o.frequency.exponentialRampToValueAtTime(cfg[0] * 1.5, actx.currentTime + cfg[1]);
    gn.gain.value = cfg[3];
    gn.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + cfg[1]);
    o.connect(gn).connect(actx.destination);
    o.start(); o.stop(actx.currentTime + cfg[1]);
  } catch { /* zvuk nije dostupan */ }
}

// ---------- Stanje igre ----------
let G = null;
const ui = {
  setup: document.getElementById('setup'),
  hud: document.getElementById('hud'),
  players: document.getElementById('players'),
  msg: document.getElementById('msg'),
  roll: document.getElementById('rollBtn'),
  win: document.getElementById('win'),
  winText: document.getElementById('winText'),
};

function buildSetup() {
  const list = document.getElementById('setupPlayers');
  const defaults = ['ai', 'ai', 'ai', 'human'];
  list.innerHTML = '';
  [3, 0, 1, 2].forEach(p => {
    const row = document.createElement('div');
    row.className = 'setup-row';
    row.innerHTML = `
      <span class="dot" style="background:${PLAYERS[p].css}"></span>
      <span class="pname">${PLAYERS[p].name}</span>
      <select data-p="${p}">
        <option value="human">Igrač</option>
        <option value="ai">Računalo</option>
        <option value="off">Ne igra</option>
      </select>`;
    row.querySelector('select').value = defaults[p];
    list.appendChild(row);
  });
}

function startGame() {
  const types = [];
  document.querySelectorAll('#setupPlayers select').forEach(s => { types[+s.dataset.p] = s.value; });
  const active = types.map(t => t !== 'off');
  if (active.filter(Boolean).length < 2) { alert('Odaberi barem dva igrača.'); return; }
  G = {
    types, state: newState(active), current: -1, roll: 0, tries: 0, phase: 'idle', moves: [],
    fast: document.getElementById('fastAi').checked, over: false,
  };
  pawns.forEach((arr, p) => arr.forEach((pw, i) => {
    pw.visible = active[p];
    placePawn(p, i, -1);
    pw.userData.mat.emissive.setHex(0);
  }));
  ui.setup.classList.add('hidden');
  ui.win.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  const order = [3, 0, 1, 2];
  G.current = order.find(p => active[p] && types[p] === 'human') ?? order.find(p => active[p]);
  G.current = (G.current + 3) % 4; // nextPlayer će ga vratiti na prvog
  nextPlayer();
}

function nextPlayer() {
  do { G.current = (G.current + 1) % 4; } while (!G.state.active[G.current]);
  startTurn(false);
}

const isAI = () => G.types[G.current] === 'ai';
const pname = p => `<b style="color:${PLAYERS[p].css}">${PLAYERS[p].name}</b>`;

function startTurn(extra) {
  G.tries = hasOnTrack(G.state, G.current) ? 1 : 3;
  G.phase = 'roll';
  renderHud();
  const who = isAI() ? `${pname(G.current)} (računalo) baca kocku…` : `${pname(G.current)}, baci kocku!`;
  setMsg(extra ? `Šestica! ${pname(G.current)} baca ponovno.` : who);
  if (isAI()) sleep(0.7).then(doRoll);
}

async function doRoll() {
  if (!G || G.phase !== 'roll' || G.over) return;
  G.phase = 'rolling';
  renderHud();
  const v = 1 + Math.floor(Math.random() * 6);
  await rollDieAnim(v);
  G.roll = v;
  if (v === 6) sound('six');
  const moves = legalMoves(G.state, G.current, v);
  if (moves.length === 0) {
    G.tries--;
    if (v === 6 || G.tries > 0) {
      G.phase = 'roll';
      setMsg(`Bačeno ${v}. Nema poteza – ${pname(G.current)} baca ponovno${G.tries > 0 && v !== 6 ? ` (još ${G.tries}×)` : ''}.`);
      renderHud();
      if (isAI()) sleep(0.7).then(doRoll);
    } else {
      setMsg(`Bačeno ${v}. ${pname(G.current)} nema mogući potez.`);
      G.phase = 'wait';
      renderHud();
      await sleep(1.0);
      nextPlayer();
    }
    return;
  }
  G.moves = moves;
  if (isAI()) {
    setMsg(`${pname(G.current)} je bacio ${v}.`);
    await sleep(0.5);
    doMove(aiChoose(G.state, G.current, moves));
  } else if (moves.length === 1 && document.getElementById('autoMove').checked) {
    setMsg(`Bačeno ${v}. Jedini mogući potez…`);
    await sleep(0.4);
    doMove(moves[0]);
  } else {
    G.phase = 'choose';
    setMsg(`Bačeno <b>${v}</b>. Klikni figuru koju želiš pomaknuti.`);
    showMarkers(moves, PLAYERS[G.current].color);
    renderHud();
  }
}

async function doMove(m) {
  if (!m || G.phase === 'moving') return;
  G.phase = 'moving';
  clearMarkers();
  renderHud();
  const p = G.current, obj = pawns[p][m.pawn];
  pawns[p].forEach(pw => pw.userData.mat.emissive.setHex(0));
  if (m.from < 0) {
    await hop(obj, toWorld(cellOf(p, m.pawn, 0)), 1.2, 0.45);
  } else {
    for (let s = m.from + 1; s <= m.to; s++) await hop(obj, toWorld(cellOf(p, m.pawn, s)));
  }
  if (m.capture) {
    const { player: cp, pawn: ci } = m.capture;
    sound('capture');
    setMsg(`${pname(p)} je izbacio figuru igrača ${pname(cp)}! Ne ljuti se 😄`);
    await hop(pawns[cp][ci], toWorld(cellOf(cp, ci, -1)), 3, 0.7);
  }
  applyMove(G.state, p, m);
  renderHud();
  if (hasWon(G.state, p)) return gameOver(p);
  if (m.capture) await sleep(0.6);
  if (G.roll === 6) startTurn(true);
  else nextPlayer();
}

function gameOver(p) {
  G.over = true;
  G.phase = 'over';
  sound('win');
  ui.winText.innerHTML = `${pname(p)} je pobijedio! 🎉`;
  ui.win.classList.remove('hidden');
  renderHud();
}

function setMsg(html) { ui.msg.innerHTML = html; }

function renderHud() {
  ui.players.innerHTML = [3, 0, 1, 2].filter(p => G.state.active[p]).map(p => {
    const done = G.state.pawns[p].filter(q => q >= 40).length;
    const t = G.types[p] === 'ai' ? '🤖' : '🙂';
    return `<div class="prow ${p === G.current ? 'cur' : ''}">
      <span class="dot" style="background:${PLAYERS[p].css}"></span>
      <span>${t} ${PLAYERS[p].name}</span>
      <span class="done">${'●'.repeat(done)}${'○'.repeat(4 - done)}</span></div>`;
  }).join('');
  const canRoll = G.phase === 'roll' && !isAI();
  ui.roll.disabled = !canRoll;
  ui.roll.style.borderColor = PLAYERS[G.current].css;
  ui.roll.textContent = G.phase === 'rolling' ? '…' : canRoll ? '🎲 Baci kocku' : G.roll ? `🎲 ${G.roll}` : '🎲';
}

// ---------- Unos ----------
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let downAt = null;
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return;
  pick(e, true);
});
canvas.addEventListener('pointermove', e => { if (G && G.phase === 'choose') pick(e, false); });

function pick(e, click) {
  if (!G) return;
  ptr.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  if (G.phase === 'roll' && !isAI()) {
    const hit = ray.intersectObject(die).length > 0;
    canvas.style.cursor = hit ? 'pointer' : '';
    if (click && hit) doRoll();
    return;
  }
  if (G.phase !== 'choose') { canvas.style.cursor = ''; return; }
  let move = null;
  const mHit = ray.intersectObjects(markers)[0];
  if (mHit) move = mHit.object.userData.move;
  else {
    const objs = pawns[G.current].filter(pw => G.moves.some(m => m.pawn === pw.userData.i));
    const hit = ray.intersectObjects(objs, true)[0];
    if (hit) move = G.moves.find(m => m.pawn === hit.object.userData.pawnRef.i);
  }
  canvas.style.cursor = move ? 'pointer' : '';
  if (click && move) doMove(move);
}

ui.roll.addEventListener('click', doRoll);
window.addEventListener('keydown', e => {
  if (!G) return;
  if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (G.phase === 'roll' && !isAI()) doRoll(); }
  if (G.phase === 'choose' && /^Digit[1-4]$/.test(e.code)) {
    const m = G.moves.find(x => x.pawn === +e.code.slice(5) - 1);
    if (m) doMove(m);
  }
});
document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('againBtn').addEventListener('click', () => {
  ui.win.classList.add('hidden');
  ui.setup.classList.remove('hidden');
  ui.hud.classList.add('hidden');
  G = null;
  clearMarkers();
});
document.getElementById('menuBtn').addEventListener('click', () => {
  if (G && !G.over && !confirm('Prekinuti igru i vratiti se na izbornik?')) return;
  G = null;
  clearMarkers();
  ui.win.classList.add('hidden');
  ui.hud.classList.add('hidden');
  ui.setup.classList.remove('hidden');
});
document.getElementById('fastAi').addEventListener('change', e => { if (G) G.fast = e.target.checked; });

buildSetup();
// figure prikazane i na izborniku, radi ugođaja
pawns.forEach((arr, p) => arr.forEach((pw, i) => { pw.visible = true; placePawn(p, i, -1); }));

// ---------- Petlja ----------
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const now = performance.now();
  for (let k = tweens.length - 1; k >= 0; k--) {
    const tw = tweens[k];
    const t = Math.min(1, (now - tw.t0) / tw.dur);
    tw.fn(t);
    if (t >= 1) { tweens.splice(k, 1); tw.res(); }
  }
  const el = clock.getElapsedTime();
  if (G && G.phase === 'choose') {
    const pulse = 0.25 + 0.25 * Math.sin(el * 6);
    for (const m of G.moves) pawns[G.current][m.pawn].userData.mat.emissive.setHex(PLAYERS[G.current].color).multiplyScalar(pulse);
    markers.forEach(mk => { mk.material.opacity = 0.5 + 0.4 * Math.sin(el * 6); mk.rotation.z = el; });
  }
  if (G && G.phase === 'roll' && !isAI()) die.position.y = DIE_REST_Y + 0.08 + Math.sin(el * 4) * 0.08;
  if (!G) controls.autoRotate = true, controls.autoRotateSpeed = 0.6;
  else controls.autoRotate = false;
  controls.update();
  renderer.render(scene, camera);
});
