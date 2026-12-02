// Pravila igre "Čovječe ne ljuti se" – čista logika, bez grafike.
// Koordinate polja su [stupac, red].

// Raspored je prepisan s prave, ručno rađene ploče (mreža 13x13, postolje u sredini).
// Ploča je simetrična: zadaje se gornji lijevi dio, a ostala tri se dobiju okretanjem za 90°.
// Staza ima 44 polja: 4 izlazna polja, a između svaka dva izlazna točno 10 polja.
export const GRID = 13;

// okret za 90° u smjeru kazaljke oko središta ploče
export const rot = ([x, y], k = 1) => {
  for (let j = 0; j < k; j++) [x, y] = [GRID - 1 - y, x];
  return [x, y];
};
const forAll = cells => [0, 1, 2, 3].map(k => cells.map(c => rot(c, k)));

// izlazno polje zelenog i 10 polja do izlaznog polja žutog
const SECTOR = [
  [0, 4],
  [1, 4], [1, 3], [2, 3], [3, 3], [3, 2], [3, 1], [3, 0], [4.5, 0], [6, 0], [7, 0],
];
export const TRACK = [0, 1, 2, 3].flatMap(k => SECTOR.map(c => rot(c, k)));

// Izlazna polja: prvo polje staze uz kućicu.
export const START = [0, 11, 22, 33];

// U cilj se ulazi s 9. polja od 10 prije vlastitog izlaznog polja.
// Cilj su 3 crna prstena na sredini strane, a 4. (najdublje) polje je gore na postolju.
export const ENTRY_BACK = 2;
export const HOME = forAll([[2, 6], [3, 6], [4, 6], [5, 6]]);

// Kućice su u kutovima ploče.
export const YARD = forAll([[0, 0], [1, 0], [0, 1], [1, 1]]);

// Zidovi (letvice i L-oblici; L ima kut u srednjoj točki), za gornji lijevi dio.
export const WALLS = [
  [[2, 0], [2, 2]],               // letvica uz kućicu
  [[1, 2], [0, 2], [0, 3]],       // L-zid uz kućicu i izlazno polje
  [[4, 1], [5, 1]],               // kratka letvica
  [[5, 3], [5, 2], [4, 2]],       // L uz cilj
  [[3, 4], [2, 4], [2, 5]],       // L između staze i cilja
  [[1, 5], [1, 5]],               // kratki blok
];

export const PLAYERS = [
  { name: 'Zeleni', color: 0x2e9e4a, css: '#2e9e4a' },
  { name: 'Žuti',   color: 0xf2c418, css: '#f2c418' },
  { name: 'Plavi',  color: 0x1f6fd1, css: '#1f6fd1' },
  { name: 'Crveni', color: 0xd7322e, css: '#d7322e' },
];

// Put svake boje: izlazno polje, zatim staza bez tuđih izlaznih polja
// (ona se preskaču i ne broje kao korak), pa 4 polja cilja.
export const PATH = [0, 1, 2, 3].map(p => {
  const cells = [];
  for (let k = 0; k < TRACK.length; k++) {
    const a = (START[p] + k) % TRACK.length;
    if (k > 0 && START.includes(a)) continue;
    cells.push({ abs: a, cell: TRACK[a] });
  }
  cells.splice(cells.length - (ENTRY_BACK - 1)); // zadnje polje prije izlaza se ne prolazi
  HOME[p].forEach((c, k) => cells.push({ home: k, cell: c }));
  return cells;
});

// Napredak figure: -1 = u kućici (start), 0..TRACK_STEPS-1 = na stazi, dalje = u cilju.
export const TRACK_STEPS = PATH[0].length - 4;
export const LAST = PATH[0].length - 1;
const IDX = PATH.map(path => {
  const m = {};
  path.forEach((c, i) => { if (c.abs !== undefined) m[c.abs] = i; });
  return m;
});

export const absAt = (player, progress) => PATH[player][progress].abs;
const onTrack = q => q >= 0 && q < TRACK_STEPS;

export function cellOf(player, pawn, progress) {
  if (progress < 0) return YARD[player][pawn];
  return PATH[player][progress].cell;
}

export function newState(active) {
  return {
    active: active.slice(),
    pawns: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]),
  };
}

export const hasOnTrack = (state, p) => state.pawns[p].some(onTrack);
export const hasWon = (state, p) => state.pawns[p].every(q => q >= TRACK_STEPS);

function occupantAt(state, abs, except) {
  for (let o = 0; o < 4; o++) {
    if (o === except || !state.active[o]) continue;
    const k = state.pawns[o].findIndex(q => onTrack(q) && absAt(o, q) === abs);
    if (k >= 0) return { player: o, pawn: k };
  }
  return null;
}

export function legalMoves(state, player, roll) {
  const pawns = state.pawns[player];
  const all = [];
  pawns.forEach((p, i) => {
    let to;
    if (p < 0) {
      if (roll !== 6) return;
      to = 0;
    } else {
      to = p + roll;
      if (to > LAST) return;
    }
    if (pawns.some((q, j) => j !== i && q === to)) return; // vlastita figura blokira
    // u cilju nema preskakanja vlastitih figura
    for (let s = Math.max(p + 1, TRACK_STEPS); s < to; s++) if (pawns.includes(s)) return;
    const capture = to < TRACK_STEPS ? occupantAt(state, absAt(player, to), player) : null;
    all.push({ pawn: i, from: p, to, capture });
  });
  // figura na izlaznom polju mora se prva maknuti
  const exitPawn = pawns.indexOf(0);
  if (exitPawn >= 0) {
    const f = all.filter(m => m.pawn === exitPawn);
    if (f.length) return f;
  }
  // šestica obavezno izvodi figuru iz kućice
  if (roll === 6) {
    const out = all.find(m => m.from < 0);
    if (out) return [out];
  }
  return all;
}

export function applyMove(state, player, m) {
  state.pawns[player][m.pawn] = m.to;
  if (m.capture) state.pawns[m.capture.player][m.capture.pawn] = -1;
}

// Koliko je polje "opasno": broj protivničkih figura 1-6 koraka iza njega.
function danger(state, player, progress) {
  if (!onTrack(progress)) return 0;
  const a = absAt(player, progress);
  let d = 0;
  for (let o = 0; o < 4; o++) {
    if (o === player || !state.active[o] || IDX[o][a] === undefined) continue;
    for (const q of state.pawns[o]) {
      if (!onTrack(q)) continue;
      const dist = IDX[o][a] - q;
      if (dist >= 1 && dist <= 6) d++;
    }
  }
  return d;
}

export function aiChoose(state, player, moves) {
  let best = null, bestScore = -Infinity;
  for (const m of moves) {
    let s = Math.random() * 3;
    if (m.capture) s += 100;
    if (m.from < 0) s += 70;
    if (m.to >= TRACK_STEPS && m.from < TRACK_STEPS) s += 60;
    if (m.to >= TRACK_STEPS && m.from >= TRACK_STEPS) s += 5 + m.to; // u cilju što dublje
    s -= danger(state, player, m.to) * 25;
    s += danger(state, player, m.from) * 20;
    if (onTrack(m.from)) s += m.from * 0.4;
    if (s > bestScore) { bestScore = s; best = m; }
  }
  return best;
}
