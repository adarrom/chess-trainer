/* Board Vision: a notation game, from naming squares to reading moves.
   Loaded before the trainer's own script; the trainer passes its helpers in window.OT
   (app root, esc, pieceHTML, ICON, courses(), toast). Progress lives in localStorage. */
window.Vision = (() => {
  const KEY = 'opening-trainer:vision';
  const FILES = 'abcdefgh';
  const ALL = [...Array(64)].map((_, i) => FILES[i % 8] + (Math.floor(i / 8) + 1));
  const $ = (s, r = document) => r.querySelector(s);
  const ot = () => window.OT;
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fi = sq => sq.charCodeAt(0) - 97, ri = sq => +sq[1] - 1;
  const sqOf = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8 ? FILES[f] + (r + 1) : null;
  const dark = sq => (fi(sq) + ri(sq)) % 2 === 0;
  const sameDiag = (a, b) => a !== b && Math.abs(fi(a) - fi(b)) === Math.abs(ri(a) - ri(b));
  const knightTo = sq => [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]].map(([df, dr]) => sqOf(fi(sq) + df, ri(sq) + dr)).filter(Boolean);
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const yesterday = () => { const d = new Date(Date.now() - 864e5); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

  /* ---------- saved progress ---------- */
  let S = {};
  try { S = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { S = {}; }
  S = {stars: {}, xp: 0, streak: {n: 0, day: ''}, rush: {best: 0}, sq: {}, ...S};
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  function touchStreak() {
    const t = today();
    if (S.streak.day === t) return;
    S.streak = {n: S.streak.day === yesterday() ? S.streak.n + 1 : 1, day: t};
  }
  const streakNow = () => (S.streak.day === today() || S.streak.day === yesterday()) ? S.streak.n : 0;
  const TITLES = [[0, 'Pawn'], [300, 'Knight'], [1000, 'Bishop'], [2500, 'Rook'], [5000, 'Queen'], [10000, 'King']];
  function title() {
    let k = 0; while (k + 1 < TITLES.length && S.xp >= TITLES[k + 1][0]) k++;
    const next = TITLES[k + 1];
    return {name: TITLES[k][1], next: next && next[1], pct: next ? (S.xp - TITLES[k][0]) / (next[0] - TITLES[k][0]) : 1, need: next ? next[0] - S.xp : 0};
  }

  /* ---------- the path ---------- */
  const UNITS = [
    {id: 'u1', name: 'Squares', sub: 'Know every square by name', levels: [
      {id: 'u1l1', name: 'Find it', sub: 'Tap the square. Coordinates shown', kinds: ['find'], side: 'w', coords: true, n: 10, par: 3500},
      {id: 'u1l2', name: 'Find it', sub: 'Now without coordinates', kinds: ['find'], side: 'w', n: 12, par: 3000},
      {id: 'u1l3', name: 'Name it', sub: 'Pick the name of the square', kinds: ['name'], side: 'w', n: 12, par: 3000},
      {id: 'u1l6', name: 'Find it as Black', sub: 'The board is turned around. Coordinates shown', kinds: ['find'], side: 'b', coords: true, n: 10, par: 3500},
      {id: 'u1l4', name: 'Find it as Black', sub: 'Now without coordinates', kinds: ['find'], side: 'b', n: 12, par: 3500},
      {id: 'u1l5', name: 'Name it as Black', sub: 'Pick the name of the square', kinds: ['name'], side: 'b', n: 12, par: 3500},
      {id: 'u1b', name: 'Boss: Flip', sub: 'Random side, 6 seconds each. Type the names', kinds: ['find', 'type'], side: 'x', n: 15, time: 6, boss: true, par: 3000}
    ]},
    {id: 'u2', name: 'Square sense', sub: 'Picture the board without seeing it', levels: [
      {id: 'u2l1', name: 'Light or dark', sub: 'No board: what colour is the square?', kinds: ['color'], n: 12, par: 3000},
      {id: 'u2l2', name: 'Same colour?', sub: 'Are both squares the same colour?', kinds: ['same'], n: 12, par: 4000},
      {id: 'u2l3', name: 'Same diagonal?', sub: 'Could one bishop move between them?', kinds: ['diag'], n: 12, par: 4500},
      {id: 'u2l4', name: 'Knight jumps', sub: 'Where can the knight go?', kinds: ['knight'], n: 10, par: 5000},
      {id: 'u2b', name: 'Boss: In your head', sub: 'All of it, 7 seconds each. Type the knight’s square', kinds: ['color', 'same', 'diag', 'kway'], n: 15, time: 7, boss: true, par: 4000}
    ]},
    {id: 'u3', name: 'Reading moves', sub: 'Turn notation into a move on the board', levels: [
      {id: 'u3l1', name: 'Simple moves', sub: 'Play the move you read: Nf3, e4, Bb5', kinds: ['play'], filter: 'simple', side: 'w', n: 10, par: 5000},
      {id: 'u3l2', name: 'Captures and checks', sub: 'x means takes, + means check', kinds: ['play'], filter: 'capcheck', side: 'w', n: 10, par: 5000},
      {id: 'u3l3', name: 'Castling and promotion', sub: 'O-O, O-O-O and e8=Q', kinds: ['play'], filter: 'special', side: 'w', n: 10, par: 5000},
      {id: 'u3l4', name: 'Which piece?', sub: 'Nbd2 and R1e1 name the piece that moves', kinds: ['play'], filter: 'disamb', side: 'w', n: 10, par: 6000},
      {id: 'u3l5', name: 'Simple moves as Black', sub: 'Now from Black’s side: Nf6, e5, Bb4', kinds: ['play'], filter: 'simple', side: 'b', n: 10, par: 5000},
      {id: 'u3l6', name: 'Captures and checks as Black', sub: 'x means takes, + means check', kinds: ['play'], filter: 'capcheck', side: 'b', n: 10, par: 5000},
      {id: 'u3l7', name: 'Castling and promotion as Black', sub: 'O-O, O-O-O and e1=Q', kinds: ['play'], filter: 'special', side: 'b', n: 10, par: 5000},
      {id: 'u3l8', name: 'Which piece? as Black', sub: 'Nbd7 and R8e8 name the piece that moves', kinds: ['play'], filter: 'disamb', side: 'b', n: 10, par: 6000},
      {id: 'u3b', name: 'Boss: Read fast', sub: 'Random side, 8 seconds each', kinds: ['play'], filter: 'any', side: 'x', n: 12, time: 8, boss: true, par: 5000}
    ]}
  ];
  const SOON = [
    {name: 'Writing moves', sub: 'Turn a move into notation'},
    {name: 'Hidden board', sub: 'Follow moves in your head'},
    {name: 'Blindfold', sub: 'Text only: routes, threats and mates'}
  ];
  const LEVELS = UNITS.flatMap(u => u.levels.map(l => ({...l, unit: u})));
  const starsOf = id => S.stars[id] || 0;
  function unlocked(l) {
    const k = LEVELS.findIndex(x => x.id === l.id);
    return k === 0 || starsOf(l.id) > 0 || starsOf(LEVELS[k - 1].id) > 0;
  }
  const nextLevel = () => LEVELS.find(l => unlocked(l) && !starsOf(l.id)) || null;
  const rushOpen = () => starsOf('u1l2') > 0;
  const blackOpen = () => starsOf('u1l6') > 0 || starsOf('u1l4') > 0;
  const totalStars = () => LEVELS.reduce((s, l) => s + starsOf(l.id), 0);

  /* ---------- weak squares: wrong or slow squares come up more often ---------- */
  function noteSq(sq, ok, ms) {
    const s = S.sq[sq] || {n: 0, w: 0, t: 0};
    s.n++; if (!ok) s.w++;
    s.t = s.t ? Math.round(s.t * .7 + Math.min(ms, 10000) * .3) : Math.min(ms, 10000);
    S.sq[sq] = s;
  }
  function weakness(sq) {
    const s = S.sq[sq]; if (!s || !s.n) return null;
    return Math.min(1, (s.w / s.n) * 1.6 + Math.max(0, (s.t - 1500) / 5000));
  }
  function weightedSq(avoid, only) {
    const pool = (only || ALL).filter(q => !avoid.includes(q));
    const w = pool.map(q => { const k = weakness(q); return k === null ? 1.6 : 0.5 + k * 3; });
    let t = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { t -= w[i]; if (t <= 0) return pool[i]; }
    return pool[pool.length - 1];
  }

  /* ---------- positions with moves to read ---------- */
  const DISAMB = /^[NBRQ][a-h1-8]x?[a-h][1-8]/;
  const FILTERS = {
    simple: m => !/[x+#=]|O-O/.test(m.san) && !DISAMB.test(m.san),
    capcheck: m => /[x+]/.test(m.san) && !DISAMB.test(m.san),
    special: m => /O-O|=/.test(m.san),
    disamb: m => DISAMB.test(m.san)
  };
  const CASTLE_FENS = [
    'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 6 9',
    'r3k2r/ppp2ppp/2nqbn2/3pp3/1b1PP3/2NBBN2/PPPQ1PPP/R3K2R w KQkq - 4 9',
    'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 1 5',
    'rnbqk2r/ppp1bppp/4pn2/3p4/2PP4/2N2N2/PP2PPPP/R1BQKB1R w KQkq - 2 5'
  ];
  function promoFen(color) {
    for (let k = 0; k < 50; k++) {
      const board = Array(64).fill(null), set = (sq, p) => { board[(7 - ri(sq)) * 8 + fi(sq)] = p; };
      const f = rnd(8), w = color === 'w';
      const from = FILES[f] + (w ? 7 : 2);
      set(from, w ? 'P' : 'p');
      const ks = pick(ALL.filter(q => ri(q) > 0 && ri(q) < 7 && Math.abs(fi(q) - f) > 1));
      set(ks, w ? 'K' : 'k');
      const ko = pick(ALL.filter(q => !board[(7 - ri(q)) * 8 + fi(q)] && Math.max(Math.abs(fi(q) - fi(ks)), Math.abs(ri(q) - ri(ks))) > 1 && ri(q) > 1 && ri(q) < 6));
      set(ko, w ? 'k' : 'K');
      if (Math.random() < .5) { const cf = f + (Math.random() < .5 ? -1 : 1); if (cf >= 0 && cf < 8) set(FILES[cf] + (w ? 8 : 1), w ? pick(['r', 'n', 'b']) : pick(['R', 'N', 'B'])); }
      let fen = '';
      for (let r = 0; r < 8; r++) { let e = 0; for (let c = 0; c < 8; c++) { const p = board[r * 8 + c]; if (p) { if (e) fen += e; e = 0; fen += p; } else e++; } if (e) fen += e; if (r < 7) fen += '/'; }
      fen += ` ${color} - - 0 50`;
      const g = new Chess(); if (!g.load(fen) || g.in_check()) continue;
      const ms = g.moves({verbose: true}).filter(m => m.promotion);
      if (!ms.length) continue;
      const opts = ms.filter(m => m.promotion === 'q' || (m.promotion === 'n' && Math.random() < .3));
      return {fen, move: pick(opts.length ? opts : ms)};
    }
    return null;
  }
  function courseSpots() {
    const out = [];
    const cs = ot() && ot().courses ? ot().courses() : [];
    for (const c of cs) for (const l of c.lines || []) for (const n of l.nodes || []) if (n.parent && n.parent.fen) out.push({fen: n.parent.fen, san: n.san});
    return out;
  }
  function spot(filter, side) {
    const want = side === 'x' ? pick(['w', 'b']) : side;
    const f = filter === 'any' ? pick(['simple', 'capcheck', 'capcheck', 'special', 'disamb']) : filter;
    if (f === 'special' && Math.random() < .35) { const p = promoFen(want); if (p) return p; }
    if (f === 'special') {
      const g = new Chess(pick(CASTLE_FENS));
      if (want === 'b') { const parts = g.fen().split(' '); parts[1] = 'b'; g.load(parts.join(' ')); }
      const ms = g.moves({verbose: true}).filter(m => /O-O/.test(m.san));
      if (ms.length) return {fen: g.fen(), move: pick(ms)};
    }
    /* positions from your courses, then random games */
    if (f === 'simple' || f === 'capcheck') {
      const ss = shuffle(courseSpots()).slice(0, 400);
      for (const s of ss) {
        const g = new Chess(s.fen); if (g.turn() !== want) continue;
        const m = g.moves({verbose: true}).find(x => x.san === s.san || x.san === s.san.replace(/[+#]$/, '') + (s.san.match(/[+#]$/) || [''])[0]);
        if (m && FILTERS[f](m) && Math.random() < .7) return {fen: s.fen, move: m};
      }
    }
    for (let k = 0; k < 400; k++) {
      const g = new Chess(), plies = 6 + rnd(f === 'disamb' ? 50 : 30);
      for (let i = 0; i < plies; i++) {
        const ms = g.moves({verbose: true}); if (!ms.length || g.game_over()) break;
        const caps = ms.filter(m => m.captured);
        g.move(caps.length && Math.random() < .25 ? pick(caps) : pick(ms));
      }
      if (g.game_over() || g.turn() !== want) continue;
      const ms = g.moves({verbose: true}).filter(FILTERS[f]);
      if (ms.length) return {fen: g.fen(), move: pick(ms)};
    }
    return null;
  }

  /* ---------- questions ---------- */
  function orientFor(l) { return l.side === 'x' ? (blackOpen() ? pick(['w', 'b']) : 'w') : (l.side || 'w'); }
  function makeQ(l, recent, only) {
    const kind = pick(l.kinds);
    if (kind === 'find' || kind === 'name' || kind === 'type') {
      const sq = weightedSq(recent, only), orient = orientFor(l);
      if (kind === 'find') return {kind, sq, orient, board: true, coords: !!l.coords};
      if (kind === 'type') return {kind, sq, orient, board: true, mark: sq};
      const mirror = sqOf(7 - fi(sq), 7 - ri(sq));
      const near = [sqOf(fi(sq), 7 - ri(sq)), sqOf(7 - fi(sq), ri(sq)), mirror, sqOf(fi(sq) + 1, ri(sq)), sqOf(fi(sq), ri(sq) + 1), sqOf(fi(sq) - 1, ri(sq))].filter(q => q && q !== sq);
      const ch = shuffle([sq, ...shuffle([...new Set(near)]).slice(0, 3)]);
      return {kind, sq, orient, board: true, mark: sq, choices: ch};
    }
    if (kind === 'color') { const sq = weightedSq(recent); return {kind, sq, choices: ['Light', 'Dark'], answer: dark(sq) ? 'Dark' : 'Light'}; }
    if (kind === 'same') {
      const a = pick(ALL); let b = pick(ALL); while (b === a) b = pick(ALL);
      return {kind, a, b, choices: ['Same', 'Different'], answer: dark(a) === dark(b) ? 'Same' : 'Different'};
    }
    if (kind === 'diag') {
      const a = pick(ALL); let b;
      if (Math.random() < .5) { const d = ALL.filter(q => sameDiag(a, q)); b = pick(d); }
      else { const d = ALL.filter(q => q !== a && !sameDiag(a, q) && dark(q) === dark(a) && Math.abs(fi(q) - fi(a)) + Math.abs(ri(q) - ri(a)) <= 7); b = pick(d.length ? d : ALL.filter(q => q !== a && !sameDiag(a, q))); }
      return {kind, a, b, choices: ['Yes', 'No'], answer: sameDiag(a, b) ? 'Yes' : 'No'};
    }
    if (kind === 'knight' || kind === 'kway') {
      const sq = pick(ALL), to = knightTo(sq);
      if (kind === 'kway') return {kind, sq, to};
      const right = pick(to);
      const wrong = shuffle(ALL.filter(q => q !== sq && !to.includes(q) && Math.max(Math.abs(fi(q) - fi(sq)), Math.abs(ri(q) - ri(sq))) <= 2)).slice(0, 3);
      return {kind, sq, choices: shuffle([right, ...wrong]), answer: right};
    }
    if (kind === 'play') {
      const key = m => m.san.replace(/[+#]$/, '');
      let s = null;
      for (let k = 0; k < 8; k++) { s = spot(l.filter, l.side === 'x' ? (blackOpen() ? 'x' : 'w') : l.side); if (!s || !recent.includes(key(s.move))) break; }
      if (!s) return makeQ({...l, filter: 'simple'}, recent);
      const g = new Chess(s.fen);
      return {kind, fen: s.fen, move: s.move, orient: g.turn(), board: true, num: (g.turn() === 'w' ? `${s.fen.split(' ')[5]}.` : `${s.fen.split(' ')[5]}…`)};
    }
  }

  /* ---------- styles ---------- */
  const CSS = `
.vis{max-width:640px;margin:0 auto;padding:calc(14px + min(env(safe-area-inset-top),64px)) 14px calc(40px + env(safe-area-inset-bottom))}
.vhead{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.vhead .back{background:transparent;border:0;padding:6px;min-height:36px}
.vhead h1{margin:0;font-size:26px;letter-spacing:-.02em;font-weight:800;flex:1}
.vchips{display:flex;gap:8px;align-items:center;font-weight:800;font-size:14px}
.vchip{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:99px;background:var(--panel2)}
.vtitle{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:12px 14px;margin-bottom:12px}
.vtitle b{font-size:17px}.vtitle small{color:var(--mute);font-weight:600;display:block}
.vbar{height:8px;border-radius:8px;background:var(--track);overflow:hidden;margin-top:8px}.vbar i{display:block;height:100%;background:var(--acc);border-radius:8px}
.vtools{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:18px}
.vtool{display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:12px 14px;min-height:72px;border-radius:var(--r);background:var(--panel);border:1px solid var(--line)}
.vtool b{font-size:16px}.vtool small{color:var(--mute);font-weight:600;font-size:12.5px}
.vtool:disabled{opacity:.5;cursor:default}
.vunit{background:var(--panel);border:1px solid var(--line);border-radius:calc(var(--r) + 4px);padding:14px;margin-bottom:12px}
.vunit.lock{opacity:.55}
.vunit h2{margin:0;font-size:18px;display:flex;justify-content:space-between;gap:10px}.vunit h2 small{color:var(--mute);font-size:13px;font-weight:700;white-space:nowrap}
.vunit>p{margin:2px 0 12px;color:var(--mute);font-weight:600;font-size:13.5px}
.vlv{display:grid;grid-template-columns:36px minmax(0,1fr) auto;align-items:center;gap:12px;width:100%;text-align:left;justify-content:stretch;padding:9px 10px;margin-top:6px;border-radius:var(--r);background:var(--panel2);min-height:56px}
.vlv .no{display:grid;place-items:center;width:36px;height:36px;border-radius:50%;background:var(--bg);font-weight:800}
.vlv.boss .no{background:var(--acc);color:var(--accInk)}
.vlv.next{outline:2px solid var(--acc)}
.vlv b{display:block;font-size:15px}.vlv small{display:block;color:var(--mute);font-weight:600;font-size:12.5px}
.vlv:disabled{opacity:.45;cursor:default}
.vst{letter-spacing:1px;font-size:15px;color:var(--mute);white-space:nowrap}.vst .on{color:#f5b82e}
.vplay{max-width:560px;margin:0 auto;min-height:100svh;display:flex;flex-direction:column;gap:10px;padding:calc(10px + min(env(safe-area-inset-top),64px)) 12px calc(24px + env(safe-area-inset-bottom))}
.vtop{display:flex;align-items:center;gap:12px}
.vtop .x{background:transparent;border:0;padding:6px;min-height:36px;font-size:20px;color:var(--mute)}
.vprog{flex:1;height:10px;border-radius:10px;background:var(--track);overflow:hidden}.vprog i{display:block;height:100%;background:var(--ok);border-radius:10px;transition:width .3s}
.hearts{font-size:18px;letter-spacing:2px;color:#ff5c6c;white-space:nowrap}.hearts .gone{opacity:.2}
.hearts.hit{animation:vshake .4s}
@keyframes vshake{20%{transform:translateX(-5px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(3px)}}
.vmeta{display:flex;justify-content:space-between;align-items:center;min-height:24px;font-weight:800;font-size:14px;color:var(--mute)}
.vside{display:inline-flex;align-items:center;gap:8px;padding:4px 16px 4px 5px;border-radius:22px;font-size:15px;font-weight:800;white-space:nowrap}
.vside.w{background:#eef1f7;color:#1d2330}.vside.b{background:#0c0f15;color:#eef1f7;box-shadow:inset 0 0 0 1.5px #59647a}
.vside i{display:block;width:32px;height:32px;border-radius:50%;background:#c3cad8;padding:2px}.vside.b i{background:#9aa4b8}
.vside piece{position:relative!important;display:block;width:28px!important;height:28px!important;transform:none!important;left:auto!important;top:auto!important}
#vside{display:flex;justify-content:center;min-height:40px}.vplay.nb #vside{display:none}
.vcombo{color:#f5a524;white-space:nowrap;transition:transform .15s;transform-origin:left center}.vcombo.vpop{transform:scale(1.25)}
.vclock{height:6px;border-radius:6px;background:var(--track);overflow:hidden}.vclock i{display:block;height:100%;background:#f5a524;width:100%}
.vq{text-align:center;min-height:86px;display:flex;flex-direction:column;justify-content:center;align-items:center;gap:2px}
.vq .big{font-size:clamp(40px,12vw,64px);font-weight:800;letter-spacing:-.02em;line-height:1.05}
.vq .mid{font-size:clamp(24px,7vw,34px);font-weight:800;line-height:1.15}
.vq .lab{color:var(--mute);font-weight:700;font-size:14px}
.vq.ok .big,.vq.ok .mid{color:var(--ok)}.vq.bad .big,.vq.bad .mid{color:var(--bad)}
.vbd{width:min(100%,calc(100svh - 330px));aspect-ratio:1;margin:0 auto;position:relative}
.vbd .bd{cursor:pointer}
.sq.vmark{box-shadow:inset 0 0 0 100cqi color-mix(in srgb,var(--acc) 55%,transparent),inset 0 0 0 .9cqi var(--acc)}
.sq.vok{box-shadow:inset 0 0 0 100cqi rgba(76,196,106,.7)}
.sq.vbad{box-shadow:inset 0 0 0 100cqi rgba(255,92,92,.7)}
.sq.vsel{box-shadow:inset 0 0 0 100cqi color-mix(in srgb,var(--acc) 45%,transparent)}
.vplay.nb .vq{flex:1;max-height:46svh}.vplay.nb .vq .big{font-size:clamp(56px,18vw,88px)}.vplay.nb .vans button,.vplay.nb .vkeys button{min-height:68px}
.vans{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.vans button{min-height:58px;font-size:20px;font-weight:800;border-radius:var(--r)}
.vans button.ok{background:var(--ok);border-color:var(--ok);color:#fff}.vans button.bad{background:var(--bad);border-color:var(--bad);color:#fff}
.vkeys{display:flex;flex-direction:column;gap:8px}
.vkeys .row{display:grid;grid-template-columns:repeat(8,1fr);gap:6px}
.vkeys button{min-height:46px;padding:0;font-size:18px;font-weight:800}
.vkeys button.on{background:var(--acc);border-color:var(--acc);color:var(--accInk)}
.vtyped{text-align:center;font-size:28px;font-weight:800;min-height:38px;letter-spacing:.04em}
.vfloat{position:fixed;left:50%;top:38%;translate:-50% 0;font-weight:800;font-size:22px;color:var(--ok);pointer-events:none;animation:vfloat .8s ease-out forwards;z-index:30}
@keyframes vfloat{to{transform:translateY(-50px);opacity:0}}
.vend{text-align:center;padding:30px 10px}
.vend h2{font-size:28px;margin:6px 0}
.vend .bigst{font-size:46px;letter-spacing:6px}.vend .bigst span{display:inline-block;color:var(--track);transition:transform .3s,color .3s}.vend .bigst span.on{color:#f5b82e;animation:vstar .45s both}
@keyframes vstar{0%{transform:scale(0)}70%{transform:scale(1.3)}100%{transform:scale(1)}}
.vend .nums{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:18px 0}
.vend .nums div{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:10px 4px}.vend .nums b{display:block;font-size:22px}.vend .nums small{color:var(--mute);font-weight:700}
.vend .btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}.vend .btns button{min-width:140px;min-height:50px}
.vmap{display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1;width:min(100%,460px);margin:10px auto;border-radius:8px;overflow:hidden}
.vmap div{display:grid;place-items:center;font-weight:800;font-size:13px;color:rgba(0,0,0,.65)}
.vlegend{display:flex;gap:12px;justify-content:center;color:var(--mute);font-weight:700;font-size:12.5px;flex-wrap:wrap}
.vlegend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-1px}
.vpromo{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.vpromo button{min-height:56px;font-size:30px}
.vcard{display:grid;grid-template-columns:34px minmax(0,1fr) auto;align-items:center;gap:12px;width:100%;text-align:left;justify-content:stretch;padding:12px 16px;margin:0 0 18px;min-height:64px;border-radius:var(--r);background:var(--panel);border:1px solid var(--line)}
.vcard .ic{width:28px;height:28px;color:var(--acc2)}
.vcard b{display:block;font-size:16px}.vcard small{display:block;color:var(--mute);font-weight:600;font-size:13px}
.vcard .vchip{font-size:13px}
`;
  function css() { if (!$('#vcss')) document.head.insertAdjacentHTML('beforeend', `<style id="vcss">${CSS}</style>`); }
  const EYE = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const stars = n => `<span class="vst">${[1, 2, 3].map(k => `<span class="${k <= n ? 'on' : ''}">★</span>`).join('')}</span>`;

  /* ---------- home card ---------- */
  function card() {
    css();
    const nx = nextLevel(), st = streakNow(), t = title();
    return `<button class="vcard" id="vcard">${EYE}<span><b>Board Vision</b><small>${nx ? `Next: ${ot().esc(nx.unit.name)} · ${ot().esc(nx.name)}` : 'Every level done. Keep your streak with Rush'}</small></span><span class="vchips">${st ? `<span class="vchip">🔥 ${st}</span>` : ''}<span class="vchip">${t.name}</span></span></button>`;
  }

  /* ---------- path page ---------- */
  function open() {
    css(); stop();
    const app = ot().app, esc = ot().esc, t = title(), nx = nextLevel(), st = streakNow();
    document.title = 'Board Vision';
    let html = `<div class="vis"><div class="vhead"><button class="back" id="vback" aria-label="All courses">${ot().ICON.back}</button><h1>Board Vision</h1><span class="vchips">${st ? `<span class="vchip" title="Days in a row">🔥 ${st}</span>` : ''}<span class="vchip">★ ${totalStars()}</span></span></div>
      <div class="vtitle"><b>${t.name}</b> <span class="vst">· ${S.xp} XP</span><small>${t.next ? `${t.need} XP to ${t.next}` : 'Top title reached'}</small><div class="vbar"><i style="width:${(t.pct * 100).toFixed(1)}%"></i></div></div>
      <div class="vtools"><button class="vtool" id="vrush" ${rushOpen() ? '' : 'disabled'}><b>⚡ Rush</b><small>${rushOpen() ? `60 seconds of squares · best ${S.rush.best}` : 'Unlocks after Squares level 2'}</small></button>
      <button class="vtool" id="vmap"><b>▦ Board map</b><small>Your weak squares</small></button></div>`;
    UNITS.forEach((u, ui) => {
      const open = unlocked(u.levels[0]), got = u.levels.reduce((s, l) => s + starsOf(l.id), 0);
      html += `<section class="vunit ${open ? '' : 'lock'}"><h2>${ui + 1}. ${esc(u.name)} <small>★ ${got}/${u.levels.length * 3}</small></h2><p>${open ? esc(u.sub) : `Finish ${esc(UNITS[ui - 1].name)} to unlock`}</p>`;
      u.levels.forEach((l, li) => {
        const can = unlocked(l);
        html += `<button class="vlv ${l.boss ? 'boss' : ''} ${nx && nx.id === l.id ? 'next' : ''}" data-l="${l.id}" ${can ? '' : 'disabled'}><span class="no">${l.boss ? '♛' : li + 1}</span><span><b>${esc(l.name)}</b><small>${esc(l.sub)}</small></span>${can ? stars(starsOf(l.id)) : '<span class="vst">🔒</span>'}</button>`;
      });
      html += '</section>';
    });
    SOON.forEach((u, k) => { html += `<section class="vunit lock"><h2>${UNITS.length + k + 1}. ${esc(u.name)} <small>Coming soon</small></h2><p>${esc(u.sub)}</p></section>`; });
    app.innerHTML = html + '</div>';
    $('#vback').onclick = () => { location.hash = ''; };
    $('#vrush').onclick = () => play({id: 'rush', name: 'Rush', kinds: ['find'], side: blackOpen() ? 'x' : 'w', rush: 60});
    $('#vmap').onclick = boardMap;
    app.querySelectorAll('[data-l]').forEach(b => b.onclick = () => play(LEVELS.find(l => l.id === b.dataset.l)));
    window.scrollTo(0, 0);
  }

  function boardMap() {
    const app = ot().app;
    const col = q => { const k = weakness(q); return k === null ? 'var(--track)' : `hsl(${Math.round(120 - k * 120)} 65% 55%)`; };
    const seen = ALL.filter(q => S.sq[q]).length;
    const weak = ALL.filter(q => weakness(q) !== null).sort((a, b) => weakness(b) - weakness(a)).slice(0, 12).filter(q => weakness(q) > .15);
    let cells = '';
    for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) { const q = FILES[f] + (r + 1); cells += `<div style="background:${col(q)}" title="${q}">${q}</div>`; }
    app.innerHTML = `<div class="vis"><div class="vhead"><button class="back" id="vback" aria-label="Back">${ot().ICON.back}</button><h1>Board map</h1></div>
      <p style="color:var(--mute);font-weight:600;margin:0">Each square is coloured by how fast and how surely you know it. Weak squares come up more often in every level.</p>
      <div class="vmap">${cells}</div>
      <div class="vlegend"><span><i style="background:hsl(120 65% 55%)"></i>Solid</span><span><i style="background:hsl(60 65% 55%)"></i>Shaky</span><span><i style="background:hsl(0 65% 55%)"></i>Weak</span><span><i style="background:var(--track)"></i>Not seen yet</span></div>
      <p style="text-align:center;color:var(--mute);font-weight:700">${seen} of 64 squares seen</p>
      <div class="vend" style="padding:6px"><div class="btns">${weak.length >= 4 ? `<button class="pri" id="vweak">Practice ${weak.length} weak squares</button>` : '<button disabled>Play a few levels first</button>'}</div></div></div>`;
    $('#vback').onclick = open;
    if ($('#vweak')) $('#vweak').onclick = () => play({id: 'weak', name: 'Weak squares', kinds: ['find', 'name'], side: blackOpen() ? 'x' : 'w', n: 12, only: weak, par: 3000});
  }

  /* ---------- playing a level ---------- */
  let G = null;
  function stop() { if (G) { clearInterval(G.tick); clearTimeout(G.qt); clearTimeout(G.wait); G.dead = true; } G = null; }
  function play(l) {
    stop(); css();
    G = {l, i: 0, hearts: l.rush ? 0 : 3, mistakes: 0, combo: 0, best: 0, score: 0, times: [], recent: [], q: null, busy: false, t0: 0, sel: null, typed: '', dead: false};
    const app = ot().app;
    app.innerHTML = `<div class="vplay"><div class="vtop"><button class="x" id="vx" aria-label="Quit">✕</button><div class="vprog"><i id="vpi" style="width:0"></i></div><span class="hearts" id="vh"></span></div>
      <div class="vmeta"><span class="vcombo" id="vco"></span><span id="vsc">0</span></div>
      <div class="vclock" id="vcl" style="visibility:hidden"><i id="vci"></i></div>
      <div class="vq" id="vq"></div>
      <div class="vbd" id="vbw"><div class="bd" id="vbd"><div class="sqs cg-wrap" id="vsqs"></div></div></div>
      <div id="vside"></div>
      <div id="va"></div></div>`;
    $('#vx').onclick = () => { stop(); open(); };
    bindBoard();
    if (l.rush) { G.end = Date.now() + l.rush * 1000; $('#vcl').style.visibility = ''; G.tick = setInterval(rushTick, 100); }
    hearts(); next();
  }
  function hearts(hit) {
    const h = $('#vh'); if (!h) return;
    h.innerHTML = G.l.rush ? '' : [0, 1, 2].map(k => `<span class="${k < G.hearts ? '' : 'gone'}">♥</span>`).join('');
    if (hit) { h.classList.remove('hit'); void h.offsetWidth; h.classList.add('hit'); }
  }
  function rushTick() {
    if (!G || G.dead) return;
    const left = G.end - Date.now();
    $('#vci').style.width = Math.max(0, left / (G.l.rush * 10)) + '%';
    $('#vpi').style.width = Math.max(0, 100 - left / (G.l.rush * 10)) + '%';
    if (left <= 0) { clearInterval(G.tick); finish(); }
  }
  function next() {
    if (!G || G.dead) return;
    if (!G.l.rush && (G.i >= (G.l.n || 10) || G.hearts <= 0)) return finish();
    G.q = makeQ(G.l, G.recent, G.l.only);
    if (G.q.sq) { G.recent.push(G.q.sq); if (G.recent.length > 4) G.recent.shift(); }
    if (G.q.move) { G.recent.push(G.q.move.san.replace(/[+#]$/, '')); if (G.recent.length > 4) G.recent.shift(); }
    G.busy = false; G.sel = null; G.typed = ''; G.promo = null;
    render();
    G.t0 = Date.now();
    if (G.l.time) {
      clearTimeout(G.qt); const cl = $('#vcl'), ci = $('#vci'); cl.style.visibility = '';
      ci.style.transition = 'none'; ci.style.width = '100%'; void ci.offsetWidth;
      ci.style.transition = `width ${G.l.time}s linear`; ci.style.width = '0%';
      const tok = G.q; G.qt = setTimeout(() => { if (G && G.q === tok && !G.busy) answer(false, 'Out of time'); }, G.l.time * 1000);
    }
  }
  function render() {
    const q = G.q, esc = ot().esc;
    const vq = $('#vq'); vq.className = 'vq';
    const bw = $('#vbw'), va = $('#va');
    bw.style.display = q.board ? '' : 'none';
    $('.vplay').classList.toggle('nb', !q.board);
    va.className = ''; va.innerHTML = '';
    const bs = '';
    const sd = q.board ? q.orient || 'w' : '';
    $('#vside').innerHTML = sd ? `<span class="vside ${sd}"><i class="cg-wrap">${ot().pieceHTML(sd === 'w' ? 'K' : 'k')}</i>You’re ${sd === 'w' ? 'White' : 'Black'}</span>` : '';
    if (q.kind === 'find') vq.innerHTML = `<span class="lab">Tap the square${bs}</span><span class="big">${q.sq}</span>`;
    else if (q.kind === 'name') vq.innerHTML = `<span class="lab">Which square is marked?${bs}</span><span class="mid">&nbsp;</span>`;
    else if (q.kind === 'type') vq.innerHTML = `<span class="lab">Type the marked square${bs}</span><span class="vtyped" id="vty">_ _</span>`;
    else if (q.kind === 'color') vq.innerHTML = `<span class="lab">Light or dark?</span><span class="big">${q.sq}</span>`;
    else if (q.kind === 'same') vq.innerHTML = `<span class="lab">Same colour?</span><span class="big">${q.a} · ${q.b}</span>`;
    else if (q.kind === 'diag') vq.innerHTML = `<span class="lab">On the same diagonal?</span><span class="big">${q.a} · ${q.b}</span>`;
    else if (q.kind === 'knight') vq.innerHTML = `<span class="lab">A knight on ${q.sq} can jump to…</span><span class="big">N${q.sq}</span>`;
    else if (q.kind === 'kway') vq.innerHTML = `<span class="lab">Type a square a knight on ${q.sq} can reach</span><span class="vtyped" id="vty">_ _</span>`;
    else if (q.kind === 'play') vq.innerHTML = `<span class="lab">${q.orient === 'w' ? 'White' : 'Black'} to move. Play</span><span class="big">${esc(q.num)}${esc(q.move.san)}</span>`;
    if (q.board) draw();
    if (q.choices) {
      va.className = 'vans';
      va.innerHTML = q.choices.map(c => `<button data-c="${c}">${c}</button>`).join('');
      va.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
        if (G.busy) return;
        const right = q.kind === 'name' ? q.sq : q.answer;
        b.classList.add(b.dataset.c === right ? 'ok' : 'bad');
        if (b.dataset.c !== right) va.querySelector(`[data-c="${right}"]`).classList.add('ok');
        answer(b.dataset.c === right, q.kind === 'name' ? `That was ${q.sq}` : '');
      });
    }
    if (q.kind === 'type' || q.kind === 'kway') {
      va.className = 'vkeys';
      va.innerHTML = `<div class="row">${[...FILES].map(f => `<button data-k="${f}">${f}</button>`).join('')}</div><div class="row">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button data-k="${n}">${n}</button>`).join('')}</div>`;
      va.querySelectorAll('[data-k]').forEach(b => b.onclick = () => key(b.dataset.k));
    }
  }
  function key(k) {
    if (G.busy) return;
    const q = G.q;
    if (/[a-h]/.test(k)) G.typed = k + (G.typed[1] || ''); else G.typed = (G.typed[0] || '') + k;
    $('#vty').textContent = (G.typed[0] || '_') + ' ' + (G.typed[1] || '_');
    $('#va').querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', G.typed.includes(b.dataset.k)));
    if (G.typed.length < 2 || !/[a-h]/.test(G.typed[0]) || !/[1-8]/.test(G.typed[1])) return;
    const ok = q.kind === 'type' ? G.typed === q.sq : q.to.includes(G.typed);
    $('#vty').textContent = G.typed;
    if (q.kind === 'type') { G.marks = {[q.sq]: ok ? 'vok' : 'vmark'}; if (!ok) G.marks[G.typed] = 'vbad'; draw(); }
    answer(ok, ok ? '' : q.kind === 'type' ? `That was ${q.sq}` : `It reaches ${q.to.join(', ')}`);
  }
  function draw() {
    const q = G.q, el = $('#vsqs'); if (!el) return;
    const fen = q.fen || '8/8/8/8/8/8/8/8 w - - 0 1', rows = fen.split(' ')[0].split('/'), pc = {};
    rows.forEach((row, i) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { pc[FILES[f] + (8 - i)] = ch; f++; } } });
    const marks = G.marks || (q.mark ? {[q.mark]: 'vmark'} : {});
    const showCo = q.kind === 'play' || q.coords;
    let h = '';
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const f = q.orient === 'b' ? 7 - x : x, r = q.orient === 'b' ? y : 7 - y, sq = FILES[f] + (r + 1), p = pc[sq];
      h += `<div class="sq ${(f + r) % 2 === 0 ? 'd' : ''} ${marks[sq] || ''} ${G.sel === sq ? 'vsel' : ''}" data-sq="${sq}">${p ? ot().pieceHTML(p) : ''}${showCo && x === 0 ? `<span class="co r">${r + 1}</span>` : ''}${showCo && y === 7 ? `<span class="co f">${FILES[f]}</span>` : ''}</div>`;
    }
    el.innerHTML = h;
  }
  function sqAt(ev) {
    const r = $('#vbd').getBoundingClientRect(), x = Math.floor((ev.clientX - r.left) / r.width * 8), y = Math.floor((ev.clientY - r.top) / r.height * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return G.q.orient === 'b' ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
  }
  function bindBoard() {
    const bd = $('#vbd'); let down = null;
    bd.addEventListener('pointerdown', ev => {
      if (!G || G.busy || !G.q || !G.q.board) return;
      const sq = sqAt(ev); if (!sq) return;
      const q = G.q;
      if (q.kind === 'find') {
        const ok = sq === q.sq; G.marks = {[q.sq]: 'vok'}; if (!ok) G.marks[sq] = 'vbad'; draw();
        return answer(ok, ok ? '' : `You tapped ${sq}`);
      }
      if (q.kind !== 'play') return;
      down = sq;
      const g = new Chess(q.fen), p = g.get(sq);
      if (G.sel && G.sel !== sq && !(p && p.color === g.turn())) { const from = G.sel; G.sel = null; return tryMove(from, sq); }
      if (p && p.color === g.turn()) { G.sel = sq; draw(); }
      try { bd.setPointerCapture(ev.pointerId); } catch (e) {}
    });
    bd.addEventListener('pointerup', ev => {
      if (!G || G.busy || !down) return;
      const sq = sqAt(ev), from = down; down = null;
      if (sq && sq !== from && G.sel === from) { G.sel = null; tryMove(from, sq); }
    });
  }
  function tryMove(from, to) {
    const q = G.q, g = new Chess(q.fen);
    const legal = g.moves({verbose: true}).filter(m => m.from === from && m.to === to);
    if (!legal.length) { draw(); return; }
    if (legal[0].promotion && legal.length > 1) {
      const va = $('#va'); va.className = 'vpromo cg-wrap';
      const col = g.turn();
      va.innerHTML = ['q', 'r', 'b', 'n'].map(p => `<button data-p="${p}" aria-label="${p}">${ot().pieceHTML(col === 'w' ? p.toUpperCase() : p).replace('<piece', '<piece style="position:relative;display:block;width:44px;height:44px"')}</button>`).join('');
      va.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { va.innerHTML = ''; va.className = ''; done(legal.find(m => m.promotion === b.dataset.p)); });
      return;
    }
    done(legal[0]);
    function done(m) {
      const ok = m.from === q.move.from && m.to === q.move.to && (m.promotion || '') === (q.move.promotion || '');
      const after = new Chess(q.fen); after.move(ok ? q.move : m);
      G.q = {...q, fen: after.fen()};
      G.marks = ok ? {[m.from]: 'vok', [m.to]: 'vok'} : {[m.from]: 'vbad', [m.to]: 'vbad'};
      draw();
      if (!ok) {
        G.wait = setTimeout(() => { if (!G) return; G.q = {...q, fen: q.fen}; G.marks = {[q.move.from]: 'vok', [q.move.to]: 'vok'}; draw(); }, 650);
      }
      answer(ok, ok ? '' : `${q.move.san} goes ${q.move.from}–${q.move.to}`);
    }
  }
  function answer(ok, why) {
    if (!G || G.busy) return;
    G.busy = true; clearTimeout(G.qt);
    if (!G.l.rush) { const ci = $('#vci'); if (ci) { const w = getComputedStyle(ci).width; ci.style.transition = 'none'; ci.style.width = w; } }
    const ms = Date.now() - G.t0, q = G.q;
    if (q.sq && (q.kind === 'find' || q.kind === 'name' || q.kind === 'type' || q.kind === 'color')) noteSq(q.sq, ok, ms);
    G.i++;
    const vq = $('#vq');
    if (ok) {
      G.combo++; G.best = Math.max(G.best, G.combo); G.times.push(ms);
      const mult = Math.min(3, 1 + Math.floor(G.combo / 3) * .5), pts = Math.round((100 + Math.max(0, 60 - ms / 100)) * mult);
      G.score += pts;
      vq.classList.add('ok');
      if (q.kind === 'name') vq.querySelector('.mid').textContent = q.sq;
      float(`+${pts}`);
    } else {
      G.combo = 0; G.mistakes++;
      if (G.l.rush) G.end -= 2000; else { G.hearts--; hearts(true); }
      try { navigator.vibrate && navigator.vibrate(40); } catch (e) {}
      vq.classList.add('bad');
      if (q.kind === 'name') vq.querySelector('.mid').textContent = q.sq;
      if (why) vq.insertAdjacentHTML('beforeend', `<span class="lab">${ot().esc(why)}</span>`);
    }
    const co = $('#vco'); co.textContent = G.combo >= 2 ? `🔥 ${G.combo} in a row${G.combo >= 3 ? ` ×${Math.min(3, 1 + Math.floor(G.combo / 3) * .5)}` : ''}` : '';
    co.classList.remove('vpop'); void co.offsetWidth; if (ok && G.combo >= 2) co.classList.add('vpop');
    $('#vsc').textContent = G.score;
    if (!G.l.rush) $('#vpi').style.width = (100 * G.i / (G.l.n || 10)) + '%';
    G.wait = setTimeout(() => { if (!G || G.dead) return; G.marks = null; next(); }, ok ? (G.l.rush ? 220 : 520) : (G.l.rush ? 700 : 1500));
  }
  function float(t) {
    const d = document.createElement('div'); d.className = 'vfloat'; d.textContent = t; document.body.appendChild(d);
    setTimeout(() => d.remove(), 850);
  }
  function finish() {
    const g = G; stop(); if (!g) return;
    const l = g.l, esc = ot().esc, app = ot().app;
    const n = l.n || 10, avg = g.times.length ? g.times.reduce((a, b) => a + b, 0) / g.times.length : 0;
    let st = 0, head, sub;
    const xp = l.rush ? g.times.length * 4 : Math.round(g.score / 25);
    if (l.rush) {
      const right = g.times.length, best = right > S.rush.best;
      if (best) S.rush.best = right;
      head = best ? 'New best!' : 'Time!'; sub = `${right} squares in 60 seconds${best ? '' : ` · best ${S.rush.best}`}`;
    } else if (g.hearts <= 0) { head = 'Out of hearts'; sub = 'Have another go: weak squares come up more often'; }
    else {
      st = g.mistakes === 0 && avg <= (l.par || 4000) ? 3 : g.mistakes <= 1 ? 2 : 1;
      head = ['', 'Level done', 'Nice!', 'Perfect!'][st]; sub = st < 3 ? (g.mistakes ? `${g.mistakes} mistake${g.mistakes > 1 ? 's' : ''}. Three stars need no mistakes and speed` : 'No mistakes. Go a bit faster for three stars') : 'No mistakes, and fast';
      if (!l.id.startsWith('weak') && st > starsOf(l.id)) S.stars[l.id] = st;
    }
    S.xp += xp; touchStreak(); save();
    const nextL = LEVELS.some(x => x.id === l.id) && st ? LEVELS[LEVELS.findIndex(x => x.id === l.id) + 1] : null;
    app.innerHTML = `<div class="vplay"><div class="vend">
      ${l.rush ? '<div class="bigst" style="font-size:40px">⚡</div>' : `<div class="bigst">${[1, 2, 3].map(k => `<span class="${k <= st ? 'on' : ''}" style="animation-delay:${k * .18}s">★</span>`).join('')}</div>`}
      <h2>${esc(head)}</h2><p style="color:var(--mute);font-weight:600;margin:0">${esc(sub)}</p>
      <div class="nums"><div><b>${g.score}</b><small>score</small></div><div><b>${g.best}</b><small>best streak</small></div><div><b>${avg ? (avg / 1000).toFixed(1) + 's' : '–'}</b><small>avg answer</small></div></div>
      <p style="font-weight:800;color:var(--acc2)">+${xp} XP · 🔥 ${streakNow()} day${streakNow() === 1 ? '' : 's'}</p>
      <div class="btns"><button id="vagain">${l.rush ? 'Go again' : 'Retry'}</button>${nextL && unlocked(nextL) ? '<button class="pri" id="vnext">Next level</button>' : '<button class="pri" id="vpath">Back to the path</button>'}</div></div></div>`;
    $('#vagain').onclick = () => play(l);
    if ($('#vnext')) $('#vnext').onclick = () => play(nextL);
    if ($('#vpath')) $('#vpath').onclick = open;
  }

  return {open, card, stop};
})();
