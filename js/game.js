import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { hostRoom, joinRoom, cleanCode } from './net.js';
import {
  GRID, TRACK, TRACK_STEPS, ENTRY_BACK, START, HOME, YARD, PLAYERS, cellOf, newState, legalMoves, applyMove,
  hasOnTrack, hasWon, aiChoose,
} from './rules.js';

// ---------- Osnovna scena ----------
const BOARD = GRID + 2;               // ploča s rubom
const MID = (GRID - 1) / 2;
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
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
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
  const need = Math.max(18.5, (BOARD / 2 + 0.6) / Math.tan(hfov / 2) + 1.5);
  const dir = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).addScaledVector(dir, need);
  controls.maxDistance = Math.max(30, need + 6);
}
window.addEventListener('resize', resize);
resize();

// ---------- Ploča ----------
const BOARD_TOP = 0.5;
const CELL_TOP = BOARD_TOP + 0.06;
const toWorld = ([c, r]) => new THREE.Vector3(c - MID, CELL_TOP, r - MID);

function boardTexture() {
  const S = 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d');
  const px = v => (v - MID + BOARD / 2) * S / BOARD;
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
    const entry = TRACK[(START[p] + TRACK.length - ENTRY_BACK) % TRACK.length];
    g.beginPath(); g.moveTo(px(entry[0]), px(entry[1]));
    cells.forEach(([c, r]) => g.lineTo(px(c), px(r)));
    g.stroke();
  });
  // natpis
  g.fillStyle = '#6b5233';
  g.font = 'bold 34px Georgia, serif';
  g.textAlign = 'center';
  g.fillText('Čovječe ne ljuti se', S / 2, px(GRID - 0.5) + 30);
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
  new THREE.BoxGeometry(BOARD, BOARD_TOP, BOARD),
  [wood, wood, new THREE.MeshStandardMaterial({ map: boardTexture(), roughness: 0.85 }), wood, wood, wood],
);
board.position.y = BOARD_TOP / 2;
board.receiveShadow = true;
board.castShadow = true;
scene.add(board);

// okvir
const frameMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1a, roughness: 0.6 });
const H = BOARD / 2 + 0.15;
for (const [x, z, w, d] of [[0, -H, BOARD + 0.6, 0.3], [0, H, BOARD + 0.6, 0.3], [-H, 0, 0.3, BOARD], [H, 0, 0.3, BOARD]]) {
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
  // u pozadinskoj kartici animacije ne rade, pa ih odmah završimo da igra ne zastane
  if (document.hidden) { fn(1); return Promise.resolve(); }
  return new Promise(res => tweens.push({ t0: performance.now(), dur: dur * 1000, fn, res }));
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) tweens.splice(0).forEach(tw => { tw.fn(1); tw.res(); });
});
const sleep = s => new Promise(r => setTimeout(r, s * 1000 / speed()));
const ease = t => 1 - Math.pow(1 - t, 3);
const speed = () => (G && G.fast ? 2.2 : 1);

async function rollDieAnim(value, player) {
  sound('roll');
  const target = new THREE.Quaternion().setFromEuler(FACE_UP[value]);
  const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * Math.PI * 2);
  target.premultiply(yaw);
  const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
  const spin = Math.PI * (5 + Math.random() * 3);
  const from = toWorld(YARD[player][0]).multiplyScalar(0.45);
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
      capture: [180, 0.25, 'sawtooth', 0.12], turn: [660, 0.15, 'sine', 0.12], six: [880, 0.15, 'sine', 0.1], win: [660, 0.6, 'triangle', 0.15],
    }[kind];
    o.type = cfg[2]; o.frequency.value = cfg[0];
    if (kind === 'capture') o.frequency.exponentialRampToValueAtTime(60, actx.currentTime + cfg[1]);
    if (kind === 'win' || kind === 'six' || kind === 'turn') o.frequency.exponentialRampToValueAtTime(cfg[0] * 1.5, actx.currentTime + cfg[1]);
    gn.gain.value = cfg[3];
    gn.gain.exponentialRampToValueAtTime(0.001, actx.currentTime + cfg[1]);
    o.connect(gn).connect(actx.destination);
    o.start(); o.stop(actx.currentTime + cfg[1]);
  } catch { /* zvuk nije dostupan */ }
}

// ---------- Stanje ----------
let mode = null;          // 'local' | 'host' | 'client'
let myId = 'local';
let net = null;           // mrežna veza (domaćin ili gost)
let G = null;             // stanje prikaza – isto na svim uređajima
let E = null;             // stvarno stanje igre – samo lokalno ili kod domaćina
let lobbySeats = null;    // mjesta u sobi (domaćin)
let lobbyOpts = { fast: true, autoMove: true };
let inLobby = false;
const conns = new Map();  // peerId -> veza (domaćin)
const lastSeen = new Map(); // peerId -> vrijeme zadnje poruke
let lastHost = 0;
const TIMEOUT = 15000;

// provjera veze: domaćin šalje ping, gosti odgovaraju; tko se ne javi 15 s, smatra se otišlim
setInterval(() => {
  const now = Date.now();
  if (mode === 'host') {
    broadcast({ t: 'ping' });
    for (const [id, c] of conns) {
      if (now - (lastSeen.get(id) || now) > TIMEOUT) { try { c.close(); } catch { /* */ } hostLeave(c); }
    }
  } else if (mode === 'client' && lastHost && now - lastHost > TIMEOUT) {
    leaveAll();
    menuErr('Veza s domaćinom je prekinuta.');
  }
}, 2500);
window.addEventListener('pagehide', () => {
  if (mode === 'client' && net) net.send({ t: 'bye' });
  if (mode === 'host') broadcast({ t: 'closed' });
});

const $ = id => document.getElementById(id);
const ORDER = [3, 0, 1, 2];
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 16);

function show(ids) {
  ids = [].concat(ids);
  for (const x of ['menu', 'localSetup', 'lobby', 'hud', 'win']) $(x).classList.toggle('hidden', !ids.includes(x));
}

const seatName = (seats, p) => (seats[p].kind === 'ai' ? PLAYERS[p].name : seats[p].name || PLAYERS[p].name);
const pname = p => `<b style="color:${PLAYERS[p].css}">${esc(seatName(G.seats, p))}</b>`;
const isMine = p => !!G && G.seats[p].kind === 'human' && G.seats[p].owner === myId;
const setMsg = html => { $('msg').innerHTML = html; };

// ---------- Događaji: domaćin ih šalje, svi ih prikazuju ----------
function broadcast(msg) { for (const c of conns.values()) if (c.open) c.send(msg); }
async function emit(ev) {
  if (mode === 'host') broadcast({ t: 'ev', ev });
  await play(ev);
}
let playQueue = Promise.resolve();
const enqueue = ev => { playQueue = playQueue.then(() => play(ev)).catch(console.error); };

function resetPawns(visibleAll = true) {
  pawns.forEach((arr, p) => arr.forEach((pw, i) => {
    pw.visible = visibleAll || (G && G.state.active[p]);
    placePawn(p, i, G ? G.state.pawns[p][i] : -1);
    pw.userData.mat.emissive.setHex(0);
  }));
}

function orientCamera() {
  let p = ORDER.find(isMine);
  if (mode === 'local' || p === undefined) p = 3;
  const theta = -((p + 1) % 4) * Math.PI / 2; // vlastita kućica u donjem lijevom kutu
  const off = camera.position.clone().sub(controls.target);
  const r = Math.hypot(off.x, off.z);
  camera.position.set(controls.target.x + r * Math.sin(theta), camera.position.y, controls.target.z + r * Math.cos(theta));
  controls.update();
}

async function play(ev) {
  switch (ev.t) {
    case 'start': {
      clearMarkers();
      G = { seats: clone(ev.seats), state: clone(ev.state), current: -1, roll: 0, phase: 'idle', moves: [], fast: ev.fast, over: false };
      resetPawns(false);
      show('hud');
      orientCamera();
      setMsg('Igra počinje!');
      renderHud();
      break;
    }
    case 'seats':
      G.seats = clone(ev.seats);
      if (ev.note) setMsg(ev.note);
      renderHud();
      break;
    case 'turn': {
      G.current = ev.current;
      G.state = clone(ev.state);
      G.phase = 'roll'; G.roll = 0; G.moves = [];
      resetPawns(false);
      const me = isMine(G.current);
      if (ev.extra) setMsg(`Šestica! ${pname(G.current)} baca ponovno.`);
      else if (me) setMsg(`${pname(G.current)}, na redu si – baci kocku!`);
      else setMsg(`${pname(G.current)} baca kocku…`);
      if (me && mode !== 'local') sound('turn');
      renderHud();
      break;
    }
    case 'roll':
      G.phase = 'rolling';
      renderHud();
      await rollDieAnim(ev.value, ev.player);
      G.roll = ev.value;
      if (ev.value === 6) sound('six');
      setMsg(`${pname(ev.player)} je bacio <b>${ev.value}</b>.`);
      renderHud();
      break;
    case 'info':
      if (ev.key === 'retry') setMsg(`Bačeno ${ev.value}. Nema poteza – ${pname(ev.player)} baca ponovno${ev.tries > 0 ? ` (još ${ev.tries}×)` : ''}.`);
      if (ev.key === 'nomove') setMsg(`Bačeno ${ev.value}. ${pname(ev.player)} nema mogući potez.`);
      if (ev.phase) G.phase = ev.phase;
      renderHud();
      break;
    case 'choose':
      G.phase = 'choose';
      G.moves = ev.moves;
      if (isMine(ev.player)) {
        setMsg(`Bačeno <b>${G.roll}</b>. Klikni figuru koju želiš pomaknuti.`);
        showMarkers(ev.moves, PLAYERS[ev.player].color);
      } else setMsg(`${pname(ev.player)} bira figuru…`);
      renderHud();
      break;
    case 'move': {
      G.phase = 'moving';
      clearMarkers();
      renderHud();
      const p = ev.player, m = ev.move, obj = pawns[p][m.pawn];
      pawns[p].forEach(pw => pw.userData.mat.emissive.setHex(0));
      if (m.from < 0) await hop(obj, toWorld(cellOf(p, m.pawn, 0)), 1.2, 0.45);
      else for (let s = m.from + 1; s <= m.to; s++) await hop(obj, toWorld(cellOf(p, m.pawn, s)));
      if (m.capture) {
        const { player: cp, pawn: ci } = m.capture;
        sound('capture');
        setMsg(`${pname(p)} je izbacio figuru igrača ${pname(cp)}! Ne ljuti se 😄`);
        await hop(pawns[cp][ci], toWorld(cellOf(cp, ci, -1)), 3, 0.7);
      }
      applyMove(G.state, p, m);
      renderHud();
      break;
    }
    case 'over': {
      G.over = true;
      G.phase = 'over';
      clearMarkers();
      sound('win');
      $('winText').innerHTML = `${pname(ev.winner)} je pobijedio! 🎉`;
      $('againBtn').textContent = mode === 'local' ? 'Nova igra' : 'Natrag u sobu';
      $('againBtn').classList.toggle('hidden', mode === 'client');
      $('winWait').classList.toggle('hidden', mode !== 'client');
      show(['hud', 'win']);
      renderHud();
      break;
    }
  }
}

// ---------- Tijek igre (lokalno ili kod domaćina) ----------
const alive = e => E === e && !e.over;

function engineStart(seats, opts) {
  const active = seats.map(s => s.kind === 'human' || s.kind === 'ai');
  E = { seats: clone(seats), state: newState(active), current: 0, roll: 0, tries: 0, phase: 'idle', moves: [], opts, over: false };
  const first = ORDER.find(p => active[p] && seats[p].kind === 'human') ?? ORDER.find(p => active[p]);
  E.current = (first + 3) % 4;
  const e = E;
  emit({ t: 'start', seats: e.seats, state: e.state, fast: opts.fast }).then(() => { if (alive(e)) engineNext(); });
}

function engineNext() {
  do { E.current = (E.current + 1) % 4; } while (!E.state.active[E.current]);
  engineTurn(false);
}

async function engineTurn(extra) {
  const e = E;
  e.tries = hasOnTrack(e.state, e.current) ? 1 : 3;
  e.phase = 'roll';
  await emit({ t: 'turn', current: e.current, extra, state: e.state });
  if (alive(e) && e.seats[e.current].kind === 'ai') {
    await sleep(0.7);
    if (alive(e)) engineRoll();
  }
}

async function engineRoll() {
  const e = E;
  if (!e || e.phase !== 'roll' || e.over) return;
  e.phase = 'rolling';
  const v = 1 + Math.floor(Math.random() * 6);
  e.roll = v;
  await emit({ t: 'roll', player: e.current, value: v });
  if (!alive(e)) return;
  const ai = () => e.seats[e.current].kind === 'ai';
  const moves = legalMoves(e.state, e.current, v);
  if (!moves.length) {
    e.tries--;
    if (v === 6 || e.tries > 0) {
      e.phase = 'roll';
      await emit({ t: 'info', key: 'retry', player: e.current, value: v, tries: v === 6 ? 0 : e.tries, phase: 'roll' });
      if (ai()) { await sleep(0.7); if (alive(e)) engineRoll(); }
    } else {
      e.phase = 'wait';
      await emit({ t: 'info', key: 'nomove', player: e.current, value: v, phase: 'wait' });
      await sleep(1);
      if (alive(e)) engineNext();
    }
    return;
  }
  e.moves = moves;
  if (ai()) {
    e.phase = 'wait';
    await sleep(0.5);
    if (alive(e)) engineMove(aiChoose(e.state, e.current, moves));
  } else if (moves.length === 1 && e.opts.autoMove) {
    e.phase = 'wait';
    await sleep(0.4);
    if (alive(e)) engineMove(moves[0]);
  } else {
    e.phase = 'choose';
    await emit({ t: 'choose', player: e.current, moves });
  }
}

async function engineMove(m) {
  const e = E;
  if (!e || !m || e.phase === 'moving' || e.over) return;
  e.phase = 'moving';
  await emit({ t: 'move', player: e.current, move: m });
  if (E !== e) return;
  applyMove(e.state, e.current, m);
  if (hasWon(e.state, e.current)) {
    e.over = true;
    await emit({ t: 'over', winner: e.current });
    return;
  }
  if (m.capture) await sleep(0.6);
  if (!alive(e)) return;
  if (e.roll === 6) engineTurn(true);
  else engineNext();
}

function handleAction(from, a) {
  const e = E;
  if (!e || e.over) return;
  const s = e.seats[e.current];
  if (s.kind !== 'human' || s.owner !== from) return;
  if (a.t === 'roll' && e.phase === 'roll') engineRoll();
  else if (a.t === 'move' && e.phase === 'choose') {
    const m = e.moves.find(x => x.pawn === a.pawn);
    if (m) engineMove(m);
  }
}

// akcija s ovog uređaja
function act(a) {
  if (mode === 'client') {
    net.send({ t: 'act', a });
    G.phase = 'sent';
    clearMarkers();
    renderHud();
  } else handleAction(myId, a);
}

// ---------- Soba (domaćin) ----------
const openSeat = () => ({ kind: 'open', name: '', owner: null });

function pushLobby() {
  const m = { t: 'lobby', code: net.code, seats: lobbySeats, opts: lobbyOpts };
  broadcast(m);
  renderLobby(m);
}

function hostJoin(conn) {
  const deny = text => { conn.send({ t: 'deny', text }); setTimeout(() => conn.close(), 600); };
  if (!inLobby) return deny('Igra je već u tijeku. Pričekaj da završi pa se pridruži.');
  const p = ORDER.find(i => lobbySeats[i].kind === 'open');
  if (p === undefined) return deny('Soba je puna.');
  conns.set(conn.peer, conn);
  lastSeen.set(conn.peer, Date.now());
  lobbySeats[p] = { kind: 'human', name: cleanName(conn.metadata?.name) || 'Igrač', owner: conn.peer };
  conn.send({ t: 'welcome', id: conn.peer });
  sound('turn');
  pushLobby();
}

function hostData(conn, d) {
  if (!conns.has(conn.peer) || !d) return;
  lastSeen.set(conn.peer, Date.now());
  if (d.t === 'bye') { try { conn.close(); } catch { /* */ } hostLeave(conn); return; }
  if (d.t === 'act') handleAction(conn.peer, d.a);
  if (d.t === 'sit') sitAt(conn.peer, d.seat);
}

function sitAt(owner, p) {
  if (!inLobby || !lobbySeats[p] || lobbySeats[p].kind !== 'open') return;
  const old = lobbySeats.findIndex(s => s.kind === 'human' && s.owner === owner);
  if (old < 0) return;
  lobbySeats[p] = lobbySeats[old];
  lobbySeats[old] = openSeat();
  pushLobby();
}

function hostLeave(conn) {
  if (!conns.has(conn.peer)) return;
  conns.delete(conn.peer);
  lastSeen.delete(conn.peer);
  const li = lobbySeats.findIndex(s => s.kind === 'human' && s.owner === conn.peer);
  const name = li >= 0 ? lobbySeats[li].name : 'Igrač';
  if (li >= 0) lobbySeats[li] = openSeat();
  if (inLobby) { pushLobby(); return; }
  if (E && !E.over) {
    const p = E.seats.findIndex(s => s.kind === 'human' && s.owner === conn.peer);
    if (p < 0) return;
    E.seats[p] = { kind: 'ai', name: '', owner: null };
    emit({ t: 'seats', seats: E.seats, note: `${esc(name)} je napustio igru – umjesto njega igra računalo.` });
    if (E.current === p) {
      if (E.phase === 'roll') engineRoll();
      else if (E.phase === 'choose') engineMove(aiChoose(E.state, p, E.moves));
    }
  }
}

async function createRoom() {
  const name = cleanName($('name').value);
  if (!name) return menuErr('Upiši svoje ime.');
  saveName(name);
  busy(true, 'Otvaram sobu…');
  try {
    net = await hostRoom({ onJoin: hostJoin, onData: hostData, onLeave: hostLeave, onError: t => setLobbyStatus(t) });
  } catch (err) {
    busy(false);
    return menuErr(String(err));
  }
  busy(false);
  mode = 'host';
  myId = 'host';
  lobbySeats = [0, 1, 2, 3].map(openSeat);
  lobbySeats[3] = { kind: 'human', name, owner: 'host' };
  lobbyOpts = { fast: true, autoMove: true };
  inLobby = true;
  history.replaceState(null, '', `?soba=${net.code}`);
  show('lobby');
  pushLobby();
}

function startOnline() {
  const seats = lobbySeats.map(s => (s.kind === 'open' ? { kind: 'off', name: '', owner: null } : clone(s)));
  if (seats.filter(s => s.kind !== 'off').length < 2) return;
  inLobby = false;
  engineStart(seats, { ...lobbyOpts });
}

function backToLobby() {
  E = null; G = null;
  clearMarkers();
  resetPawns();
  inLobby = true;
  show('lobby');
  pushLobby();
}

// ---------- Soba (gost) ----------
async function joinGame() {
  const name = cleanName($('name').value);
  const code = cleanCode($('codeInput').value);
  if (!name) return menuErr('Upiši svoje ime.');
  if (code.length < 4) return menuErr('Upiši kod sobe.');
  saveName(name);
  busy(true, 'Spajam se u sobu…');
  try {
    net = await joinRoom(code, name, {
      onData: clientData,
      onClose: () => { if (mode === 'client') { leaveAll(); menuErr('Veza s domaćinom je prekinuta.'); } },
      onError: t => setMsg(t),
    });
  } catch (err) {
    busy(false);
    return menuErr(String(err));
  }
  busy(false);
  mode = 'client';
  myId = net.id;
  net.code = code;
  lastHost = Date.now();
  history.replaceState(null, '', `?soba=${code}`);
  show('lobby');
  $('lobbySeats').innerHTML = '';
  setLobbyStatus('Spojeno, čekam podatke o sobi…');
}

function clientData(d) {
  if (!d || mode !== 'client') return;
  lastHost = Date.now();
  if (d.t === 'ping') { net.send({ t: 'pong' }); return; }
  if (d.t === 'closed') { leaveAll(); menuErr('Domaćin je zatvorio sobu.'); return; }
  if (d.t === 'welcome') myId = d.id;
  if (d.t === 'deny') { leaveAll(); menuErr(d.text); }
  if (d.t === 'lobby') {
    playQueue = Promise.resolve();
    G = null;
    clearMarkers();
    resetPawns();
    show('lobby');
    renderLobby(d);
  }
  if (d.t === 'ev') enqueue(d.ev);
}

function sit(p) {
  if (mode === 'host') sitAt('host', p);
  else if (mode === 'client') net.send({ t: 'sit', seat: p });
}

function leaveAll() {
  if (net) { try { net.close(); } catch { /* već zatvoreno */ } }
  net = null; mode = null; E = null; G = null; inLobby = false;
  conns.clear();
  lastSeen.clear();
  lastHost = 0;
  clearMarkers();
  resetPawns();
  history.replaceState(null, '', location.pathname);
  show('menu');
}

// ---------- Sučelje: izbornik i soba ----------
function menuErr(t) { $('menuErr').textContent = t || ''; show('menu'); }
function busy(on, text = '') {
  for (const id of ['hostBtn', 'joinBtn', 'localBtn']) $(id).disabled = on;
  $('menuErr').textContent = on ? text : '';
}
function saveName(n) { try { localStorage.setItem('ljuti-ime', n); } catch { /* nije bitno */ } }
function setLobbyStatus(t) { $('lobbyStatus').textContent = t; }

function renderLobby(m) {
  const host = mode === 'host';
  $('roomCode').textContent = m.code;
  const rows = ORDER.map(p => {
    const s = m.seats[p];
    let label, ctrl = '';
    if (s.kind === 'human') {
      label = `${esc(s.name)}${s.owner === 'host' ? ' 👑' : ''}${s.owner === myId ? ' <i>(ti)</i>' : ''}`;
    } else if (s.kind === 'ai') label = '🤖 Računalo';
    else if (s.kind === 'open') label = '<span class="muted">Slobodno mjesto</span>';
    else label = '<span class="muted">Zatvoreno</span>';
    if (s.kind === 'open') ctrl += `<button class="mini" data-sit="${p}">Sjedni</button>`;
    if (host && s.kind !== 'human') {
      ctrl += `<select data-kind="${p}">
        <option value="open"${s.kind === 'open' ? ' selected' : ''}>Slobodno</option>
        <option value="ai"${s.kind === 'ai' ? ' selected' : ''}>Računalo</option>
        <option value="off"${s.kind === 'off' ? ' selected' : ''}>Zatvoreno</option></select>`;
    }
    return `<div class="setup-row ${s.owner === myId ? 'me' : ''}">
      <span class="dot" style="background:${PLAYERS[p].css}"></span>
      <span class="pname">${label}</span>${ctrl}</div>`;
  }).join('');
  $('lobbySeats').innerHTML = rows;
  $('lobbySeats').querySelectorAll('[data-sit]').forEach(b => b.addEventListener('click', () => sit(+b.dataset.sit)));
  $('lobbySeats').querySelectorAll('[data-kind]').forEach(sel => sel.addEventListener('change', () => {
    lobbySeats[+sel.dataset.kind] = { kind: sel.value, name: '', owner: null };
    pushLobby();
  }));
  const filled = m.seats.filter(s => s.kind === 'human' || s.kind === 'ai').length;
  const humans = m.seats.filter(s => s.kind === 'human').length;
  $('optFast').checked = m.opts.fast;
  $('optAuto').checked = m.opts.autoMove;
  $('optFast').disabled = $('optAuto').disabled = !host;
  $('lobbyStart').classList.toggle('hidden', !host);
  $('lobbyStart').disabled = filled < 2;
  if (host) {
    setLobbyStatus(humans < 2
      ? 'Pošalji prijateljima kod ili poveznicu. Prazna mjesta možeš popuniti računalom.'
      : `U sobi: ${humans} igrača. Pokreni igru kad ste svi spremni.`);
  } else setLobbyStatus('Čekamo da domaćin pokrene igru…');
}

function buildLocalSetup() {
  const list = $('setupPlayers');
  const defaults = ['ai', 'ai', 'ai', 'human'];
  list.innerHTML = '';
  ORDER.forEach(p => {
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

function startLocal() {
  const seats = [];
  document.querySelectorAll('#setupPlayers select').forEach(s => {
    const p = +s.dataset.p;
    seats[p] = s.value === 'human' ? { kind: 'human', name: PLAYERS[p].name, owner: 'local' }
      : { kind: s.value, name: '', owner: null };
  });
  if (seats.filter(s => s.kind !== 'off').length < 2) { alert('Odaberi barem dva igrača.'); return; }
  mode = 'local';
  myId = 'local';
  engineStart(seats, { fast: $('fastAi').checked, autoMove: $('autoMove').checked });
}

function renderHud() {
  if (!G) return;
  $('players').innerHTML = ORDER.filter(p => G.state.active[p]).map(p => {
    const done = G.state.pawns[p].filter(q => q >= TRACK_STEPS).length;
    const t = G.seats[p].kind === 'ai' ? '🤖' : '🙂';
    return `<div class="prow ${p === G.current ? 'cur' : ''}">
      <span class="dot" style="background:${PLAYERS[p].css}"></span>
      <span>${t} ${esc(seatName(G.seats, p))}${isMine(p) && mode !== 'local' ? ' <i>(ti)</i>' : ''}</span>
      <span class="done">${'●'.repeat(done)}${'○'.repeat(4 - done)}</span></div>`;
  }).join('') + (mode !== 'local' && net ? `<div class="room">Soba: <b>${esc(net.code)}</b></div>` : '');
  const canRoll = G.phase === 'roll' && isMine(G.current);
  const btn = $('rollBtn');
  btn.disabled = !canRoll;
  if (G.current >= 0) btn.style.borderColor = PLAYERS[G.current].css;
  btn.textContent = G.phase === 'rolling' ? '…' : canRoll ? '🎲 Baci kocku' : G.roll ? `🎲 ${G.roll}` : '🎲';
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
canvas.addEventListener('pointermove', e => { if (G) pick(e, false); });

function pick(e, click) {
  if (!G || G.over) return;
  ptr.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const mine = isMine(G.current);
  if (G.phase === 'roll' && mine) {
    const hit = ray.intersectObject(die).length > 0;
    canvas.style.cursor = hit ? 'pointer' : '';
    if (click && hit) act({ t: 'roll' });
    return;
  }
  if (G.phase !== 'choose' || !mine) { canvas.style.cursor = ''; return; }
  let move = null;
  const mHit = ray.intersectObjects(markers)[0];
  if (mHit) move = mHit.object.userData.move;
  else {
    const objs = pawns[G.current].filter(pw => G.moves.some(m => m.pawn === pw.userData.i));
    const hit = ray.intersectObjects(objs, true)[0];
    if (hit) move = G.moves.find(m => m.pawn === hit.object.userData.pawnRef.i);
  }
  canvas.style.cursor = move ? 'pointer' : '';
  if (click && move) act({ t: 'move', pawn: move.pawn });
}

$('rollBtn').addEventListener('click', () => { if (G && G.phase === 'roll' && isMine(G.current)) act({ t: 'roll' }); });
window.addEventListener('keydown', e => {
  if (!G || e.target.tagName === 'INPUT') return;
  if ((e.code === 'Space' || e.code === 'Enter') && G.phase === 'roll' && isMine(G.current)) {
    e.preventDefault();
    act({ t: 'roll' });
  }
  if (G.phase === 'choose' && isMine(G.current) && /^Digit[1-4]$/.test(e.code)) {
    const m = G.moves.find(x => x.pawn === +e.code.slice(5) - 1);
    if (m) act({ t: 'move', pawn: m.pawn });
  }
});

$('hostBtn').addEventListener('click', createRoom);
$('joinBtn').addEventListener('click', joinGame);
$('codeInput').addEventListener('keydown', e => { if (e.key === 'Enter') joinGame(); });
$('localBtn').addEventListener('click', () => { $('menuErr').textContent = ''; show('localSetup'); });
$('localBack').addEventListener('click', () => show('menu'));
$('startBtn').addEventListener('click', startLocal);
$('lobbyStart').addEventListener('click', startOnline);
$('lobbyLeave').addEventListener('click', () => {
  if (mode === 'host' && conns.size && !confirm('Ako izađeš, soba se zatvara za sve. Izaći?')) return;
  leaveAll();
});
$('optFast').addEventListener('change', e => { lobbyOpts.fast = e.target.checked; pushLobby(); });
$('optAuto').addEventListener('change', e => { lobbyOpts.autoMove = e.target.checked; pushLobby(); });
$('copyLink').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}?soba=${$('roomCode').textContent}`;
  try {
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ title: 'Čovječe ne ljuti se', text: 'Dođi igrati!', url });
    else { await navigator.clipboard.writeText(url); $('copyLink').textContent = '✓ Kopirano'; setTimeout(() => { $('copyLink').textContent = '🔗 Kopiraj poveznicu'; }, 1800); }
  } catch { prompt('Kopiraj poveznicu:', url); }
});
$('againBtn').addEventListener('click', () => {
  if (mode === 'host') backToLobby();
  else { E = null; G = null; clearMarkers(); resetPawns(); mode = null; show('localSetup'); }
});
$('winLeave').addEventListener('click', () => {
  if (mode === 'host' && conns.size && !confirm('Ako izađeš, soba se zatvara za sve. Izaći?')) return;
  leaveAll();
});
$('menuBtn').addEventListener('click', () => {
  const warn = mode === 'host' && conns.size ? 'Izlaskom se igra prekida za sve igrače. Izaći?' : 'Prekinuti igru i vratiti se na izbornik?';
  if (G && !G.over && !confirm(warn)) return;
  leaveAll();
});

// početno stanje
buildLocalSetup();
try { $('name').value = localStorage.getItem('ljuti-ime') || ''; } catch { /* nije bitno */ }
const roomParam = cleanCode(new URLSearchParams(location.search).get('soba'));
if (roomParam) {
  $('codeInput').value = roomParam;
  $('joinHint').classList.remove('hidden');
}
resetPawns();
show('menu');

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
  if (G && G.phase === 'choose' && isMine(G.current)) {
    const pulse = 0.25 + 0.25 * Math.sin(el * 6);
    for (const m of G.moves) pawns[G.current][m.pawn].userData.mat.emissive.setHex(PLAYERS[G.current].color).multiplyScalar(pulse);
    markers.forEach(mk => { mk.material.opacity = 0.5 + 0.4 * Math.sin(el * 6); mk.rotation.z = el; });
  }
  if (G && G.phase === 'roll' && isMine(G.current)) die.position.y = DIE_REST_Y + 0.08 + Math.sin(el * 4) * 0.08;
  if (!G) controls.autoRotate = true, controls.autoRotateSpeed = 0.6;
  else controls.autoRotate = false;
  controls.update();
  renderer.render(scene, camera);
});
