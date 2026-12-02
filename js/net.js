// Mrežni sloj: igrači se spajaju izravno (WebRTC) preko PeerJS-a.
// Domaćin (host) drži stvarno stanje igre, ostali mu šalju akcije.

const PREFIX = 'onkbak-ljuti-se-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const randomCode = () =>
  Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

export const cleanCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);

// Za lokalno testiranje: ?peerhost=localhost&peerport=9000
function peerOptions() {
  const q = new URLSearchParams(location.search);
  const opts = { debug: 0 };
  if (q.get('peerhost')) {
    Object.assign(opts, {
      host: q.get('peerhost'), port: +q.get('peerport') || 9000,
      path: q.get('peerpath') || '/', secure: q.get('peersecure') === '1',
    });
  }
  return opts;
}

const errText = e => ({
  'peer-unavailable': 'Arena s tim kodom ne postoji (ili je domaćin izašao).',
  'unavailable-id': 'Kod sobe je zauzet.',
  network: 'Nema veze s poslužiteljem za spajanje. Provjeri internet.',
  'server-error': 'Poslužitelj za spajanje trenutno ne radi. Pokušaj ponovno.',
  'browser-incompatible': 'Ovaj preglednik ne podržava online igru.',
  'socket-error': 'Veza s poslužiteljem je prekinuta.',
}[e?.type] || `Greška veze (${e?.type || e}).`);

function newPeer(id) {
  if (!window.Peer) throw new Error('PeerJS se nije učitao. Provjeri internet.');
  return id ? new window.Peer(id, peerOptions()) : new window.Peer(peerOptions());
}

// Domaćin: otvara sobu. handlers: { onJoin(conn), onData(conn, data), onLeave(conn), onError(text) }
export function hostRoom(handlers, tries = 4) {
  return new Promise((resolve, reject) => {
    const code = randomCode();
    let peer;
    try { peer = newPeer(PREFIX + code); } catch (e) { reject(e.message); return; }
    let opened = false;
    peer.on('open', () => {
      opened = true;
      resolve({
        code,
        peer,
        close: () => peer.destroy(),
      });
    });
    peer.on('connection', conn => {
      conn.on('open', () => handlers.onJoin(conn));
      conn.on('data', d => handlers.onData(conn, d));
      conn.on('close', () => handlers.onLeave(conn));
      conn.on('error', () => handlers.onLeave(conn));
    });
    peer.on('disconnected', () => { if (opened && !peer.destroyed) peer.reconnect(); });
    peer.on('error', e => {
      if (!opened) {
        peer.destroy();
        if (e.type === 'unavailable-id' && tries > 0) hostRoom(handlers, tries - 1).then(resolve, reject);
        else reject(errText(e));
      } else if (e.type !== 'peer-unavailable') handlers.onError(errText(e));
    });
  });
}

// Gost: spaja se u sobu. handlers: { onData(data), onClose(), onError(text) }
export function joinRoom(code, name, handlers) {
  return new Promise((resolve, reject) => {
    let peer;
    try { peer = newPeer(); } catch (e) { reject(e.message); return; }
    let connected = false;
    const timer = setTimeout(() => {
      if (!connected) { peer.destroy(); reject('Spajanje traje predugo. Provjeri kod sobe.'); }
    }, 15000);
    peer.on('open', id => {
      const conn = peer.connect(PREFIX + code, { reliable: true, metadata: { name } });
      conn.on('open', () => {
        connected = true;
        clearTimeout(timer);
        resolve({ id, send: d => conn.open && conn.send(d), close: () => peer.destroy() });
      });
      conn.on('data', d => handlers.onData(d));
      conn.on('close', () => { if (connected) handlers.onClose(); });
    });
    peer.on('error', e => {
      if (!connected) { clearTimeout(timer); peer.destroy(); reject(errText(e)); }
      else handlers.onError(errText(e));
    });
  });
}
