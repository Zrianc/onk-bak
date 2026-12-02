// Pravila igre "Čovječe ne ljuti se" – čista logika, bez grafike.
// Koordinate polja su [stupac, red].

// Staza je križ na mreži 12x12 s krakovima širine 6, a kutovi ploče (3x3)
// ostaju slobodni za kućice. Staza ima 44 polja: 4 izlazna polja,
// a između svaka dva izlazna točno 10 polja na koja figure mogu stati.
// U svakom kraku je cilj, s pregradom s obje strane prema stazi.
export const GRID = 12;
export const TRACK = (() => {
  const t = [];
  const seg = (x0, y0, x1, y1) => {
    const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0);
    for (let x = x0, y = y0; ; x += dx, y += dy) { t.push([x, y]); if (x === x1 && y === y1) break; }
  };
  seg(0, 3, 3, 3);   seg(3, 2, 3, 0);   seg(4, 0, 8, 0);   seg(8, 1, 8, 3);
  seg(9, 3, 11, 3);  seg(11, 4, 11, 8); seg(10, 8, 8, 8);  seg(8, 9, 8, 11);
  seg(7, 11, 3, 11); seg(3, 10, 3, 8);  seg(2, 8, 0, 8);   seg(0, 7, 0, 4);
  return t;
})();

// okret za 90° u smjeru kazaljke oko središta ploče
export const rot = ([x, y], k = 1) => {
  for (let j = 0; j < k; j++) [x, y] = [GRID - 1 - y, x];
  return [x, y];
};
const forAll = cells => [0, 1, 2, 3].map(k => cells.map(c => rot(c, k)));

// Izlazna polja: prvo polje staze ispred kućice u kutu ploče.
export const START = [0, 11, 22, 33];

// Ulaz u cilj je s 9. polja od 10 prije vlastitog izlaznog polja
// (10. polje ispred izlaza vlastite figure ne prolaze).
// Zadnje polje cilja je gore na postolju u sredini.
export const ENTRY_BACK = 2; // ulaz je 2 polja prije vlastitog izlaznog polja
export const HOME = forAll([[1, 5], [2, 5], [3, 5], [4, 5]]);

// Kućice su u samim kutovima ploče.
export const YARD = forAll([[0.3, 0.3], [1.25, 0.3], [0.3, 1.25], [1.25, 1.25]]);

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
