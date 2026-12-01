// Pravila igre "Čovječe ne ljuti se" – čista logika, bez grafike.
// Ploča je mreža 11x11, koordinate su [stupac, red].

export const TRACK = [
  [0,4],[1,4],[2,4],[3,4],[4,4],[4,3],[4,2],[4,1],[4,0],[5,0],
  [6,0],[6,1],[6,2],[6,3],[6,4],[7,4],[8,4],[9,4],[10,4],[10,5],
  [10,6],[9,6],[8,6],[7,6],[6,6],[6,7],[6,8],[6,9],[6,10],[5,10],
  [4,10],[4,9],[4,8],[4,7],[4,6],[3,6],[2,6],[1,6],[0,6],[0,5],
];

export const START = [0, 10, 20, 30];

export const HOME = [
  [[1,5],[2,5],[3,5],[4,5]],
  [[5,1],[5,2],[5,3],[5,4]],
  [[9,5],[8,5],[7,5],[6,5]],
  [[5,9],[5,8],[5,7],[5,6]],
];

export const YARD = [
  [[0,0],[1,0],[0,1],[1,1]],
  [[9,0],[10,0],[9,1],[10,1]],
  [[9,9],[10,9],[9,10],[10,10]],
  [[0,9],[1,9],[0,10],[1,10]],
];

export const PLAYERS = [
  { name: 'Zeleni', color: 0x2e9e4a, css: '#2e9e4a' },
  { name: 'Žuti',   color: 0xf2c418, css: '#f2c418' },
  { name: 'Plavi',  color: 0x1f6fd1, css: '#1f6fd1' },
  { name: 'Crveni', color: 0xd7322e, css: '#d7322e' },
];

// Napredak figure: -1 = u kućici (start), 0..39 = na stazi, 40..43 = u cilju.
export const LAST = 43;

export const absIndex = (player, progress) => (START[player] + progress) % 40;

export function cellOf(player, pawn, progress) {
  if (progress < 0) return YARD[player][pawn];
  if (progress >= 40) return HOME[player][progress - 40];
  return TRACK[absIndex(player, progress)];
}

export function newState(active) {
  return {
    active: active.slice(),
    pawns: [0, 1, 2, 3].map(() => [-1, -1, -1, -1]),
  };
}

export const hasOnTrack = (state, p) => state.pawns[p].some(q => q >= 0 && q < 40);
export const hasWon = (state, p) => state.pawns[p].every(q => q >= 40);

function occupantAt(state, abs, except) {
  for (let o = 0; o < 4; o++) {
    if (o === except || !state.active[o]) continue;
    const k = state.pawns[o].findIndex(q => q >= 0 && q < 40 && absIndex(o, q) === abs);
    if (k >= 0) return { player: o, pawn: k };
  }
  return null;
}

export function legalMoves(state, player, roll) {
  const pawns = state.pawns[player];
  const moves = [];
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
    const capture = to < 40 ? occupantAt(state, absIndex(player, to), player) : null;
    moves.push({ pawn: i, from: p, to, capture });
  });
  return moves;
}

export function applyMove(state, player, m) {
  state.pawns[player][m.pawn] = m.to;
  if (m.capture) state.pawns[m.capture.player][m.capture.pawn] = -1;
}

// Koliko je polje "opasno": broj protivničkih figura 1-6 polja iza njega.
function danger(state, player, progress) {
  if (progress < 0 || progress >= 40) return 0;
  const a = absIndex(player, progress);
  let d = 0;
  for (let o = 0; o < 4; o++) {
    if (o === player || !state.active[o]) continue;
    for (const q of state.pawns[o]) {
      if (q < 0 || q >= 40) continue;
      const dist = (a - absIndex(o, q) + 40) % 40;
      if (dist >= 1 && dist <= 6 && q + dist < 40) d++;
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
    if (m.to >= 40 && m.from < 40) s += 60;
    if (m.to >= 40 && m.from >= 40) s += 5;
    s -= danger(state, player, m.to) * 25;
    s += danger(state, player, m.from) * 20;
    if (m.from >= 0 && m.from < 40) s += m.from * 0.4;
    if (m.to === 0) s -= 0; // izlazak na start je već nagrađen
    if (s > bestScore) { bestScore = s; best = m; }
  }
  return best;
}
