/* Backup: keeps a copy of all progress in a private GitHub Gist, plus file export and import.
   Every app key in localStorage that starts with "opening-trainer:" is backed up. A change is
   pushed a few seconds later; on start the app pulls a newer copy saved from another device.
   Loaded before the main script, so a restore can write localStorage and reload. */
(() => {
  const PRE = 'opening-trainer:', TOK = 'ot-sync:token', GID = 'ot-sync:gist', BASE = 'ot-sync:base', EDIT = 'ot-sync:edit', LAST = 'ot-sync:last', ERR = 'ot-sync:err';
  const FILE = 'chess-trainer-progress.json', CFILE = 'chess-trainer-courses.json', API = 'https://api.github.com';
  const CK = PRE + 'courses', CDIRTY = 'ot-sync:cdirty';  /* your own courses: a separate Gist file, sent only when they change */
  const ls = window.localStorage, rawSet = Storage.prototype.setItem;
  const get = k => { try { return ls.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { rawSet.call(ls, k, String(v)); } catch (e) {} };
  const del = k => { try { ls.removeItem(k); } catch (e) {} };
  let timer = null, busy = false, conflict = null;

  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

  /* ---------- what is saved ---------- */
  const keys = () => { const out = []; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.startsWith(PRE)) out.push(k); } return out.sort(); };
  const snapshot = (all = true) => ({app: 'chess-trainer', v: 1, at: Date.now(), data: Object.fromEntries(keys().filter(k => all || k !== CK).map(k => [k, get(k)]))});
  const files = blob => { const f = {[FILE]: {content: JSON.stringify(blob)}}; if (get(CDIRTY)) f[CFILE] = {content: get(CK) || '[]'}; return f; };
  function hasProgress(data) {
    try {
      const p = JSON.parse(data[PRE + 'v1'] || '{}');
      if (Object.values(p).some(c => c && ((c.lines && Object.keys(c.lines).length) || (c.quiz && Object.keys(c.quiz).length)))) return true;
      const v = JSON.parse(data[PRE + 'vision'] || '{}');
      return !!(v.xp || (v.stars && Object.keys(v.stars).length));
    } catch (e) { return false; }
  }
  const localData = () => Object.fromEntries(keys().map(k => [k, get(k)]));
  function apply(blob, send) {
    for (const k of keys()) if (!(k in blob.data)) del(k);
    for (const [k, v] of Object.entries(blob.data)) if (k.startsWith(PRE) && typeof v === 'string') put(k, v);
    put(BASE, blob.at); put(EDIT, send ? blob.at + 1 : blob.at); put(LAST, Date.now()); del(ERR);
    if (send) put(CDIRTY, 1); else del(CDIRTY);
    location.reload();
  }

  /* every real change to the app's data marks it for backup */
  Storage.prototype.setItem = function (k, v) {
    const changed = this === ls && typeof k === 'string' && k.startsWith(PRE) && get(k) !== String(v);
    rawSet.call(this, k, v);
    if (changed) { if (k === CK) put(CDIRTY, 1); put(EDIT, Date.now()); schedule(); }
  };
  function schedule(ms = 4000) { if (!get(TOK)) return; clearTimeout(timer); timer = setTimeout(push, ms); }
  const pending = () => +(get(EDIT) || 0) > +(get(BASE) || 0);

  /* ---------- GitHub ---------- */
  async function gh(path, opt = {}, tries = 4) {
    let r;
    for (let k = 0; k < tries; k++) {
      r = await fetch(API + path, {...opt, headers: {Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + get(TOK), ...(opt.body ? {'Content-Type': 'application/json'} : {})}});
      /* 409: two saves reached the Gist at once; 5xx: GitHub hiccup. Wait and try again */
      if (r.status !== 409 && r.status < 500) break;
      await new Promise(res => setTimeout(res, 1500 * (k + 1)));
    }
    if (r.status === 401) throw new Error('GitHub did not accept the token. It may have expired: make a new one.');
    if (r.status === 403 || r.status === 404) throw new Error('The token cannot use Gists. Make one with the "gist" box ticked.');
    if (!r.ok) throw new Error('GitHub answered ' + r.status + '. Try again later.');
    return r.status === 204 ? null : r.json();
  }
  async function readGist(id) {
    const g = await gh('/gists/' + id), f = g.files && g.files[FILE];
    if (!f) return null;
    const txt = f.truncated ? await (await fetch(f.raw_url)).text() : f.content;
    const blob = JSON.parse(txt);
    if (!blob || blob.app !== 'chess-trainer' || !blob.data) return null;
    const cf = g.files[CFILE];
    if (cf) blob.data[CK] = cf.truncated ? await (await fetch(cf.raw_url)).text() : cf.content;
    else if (get(CK)) blob.data[CK] = get(CK);
    return blob;
  }
  async function findGist() {
    for (let page = 1; page <= 5; page++) {
      const list = await gh(`/gists?per_page=100&page=${page}`);
      const g = list.find(x => x.files && x.files[FILE]);
      if (g) return g.id;
      if (list.length < 100) break;
    }
    return null;
  }
  async function push() {
    if (busy || !get(TOK)) return;
    busy = true;
    try {
      const blob = snapshot(false), fs = files(blob);
      if (get(GID)) await gh('/gists/' + get(GID), {method: 'PATCH', body: JSON.stringify({files: fs})});
      else { const g = await gh('/gists', {method: 'POST', body: JSON.stringify({description: 'Chess Opening Trainer progress (backup)', public: false, files: fs})}); put(GID, g.id); }
      if (fs[CFILE]) del(CDIRTY);
      put(BASE, blob.at); if (+(get(EDIT) || 0) < blob.at) put(EDIT, blob.at);
      put(LAST, Date.now()); del(ERR);
    } catch (e) { put(ERR, e.message || 'Could not reach GitHub.'); }
    busy = false; refresh();
  }
  /* on start: take a newer copy from another device, or send ours */
  async function pull() {
    if (!get(TOK) || !get(GID)) return;
    try {
      const remote = await readGist(get(GID));
      if (!remote) { if (pending()) push(); return; }
      if (remote.at > +(get(BASE) || 0)) {
        if (!pending() || !hasProgress(localData())) return apply(remote);
        conflict = remote; refresh(); return;
      }
      if (pending()) push();
      else { put(LAST, Date.now()); del(ERR); refresh(); }
    } catch (e) { put(ERR, e.message || 'Could not reach GitHub.'); refresh(); }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { pull(); return; }
    if (busy || !pending() || !get(TOK) || !get(GID)) return;
    clearTimeout(timer);
    const blob = snapshot(false);
    try {
      fetch(API + '/gists/' + get(GID), {method: 'PATCH', keepalive: true, headers: {Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + get(TOK), 'Content-Type': 'application/json'},
        body: JSON.stringify({files: {[FILE]: {content: JSON.stringify(blob)}}})}).then(r => { if (r.ok) { put(BASE, blob.at); put(LAST, Date.now()); } }).catch(() => {});
    } catch (e) {}
  });

  /* ---------- words ---------- */
  function ago(t) {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' days ago';
  }
  function line() {
    if (!get(TOK)) return 'Progress is only on this device. Set up a backup ›';
    if (conflict) return 'Another device saved newer progress. Choose which to keep ›';
    if (get(ERR)) return 'Backup paused: ' + get(ERR) + ' ›';
    if (pending()) return 'Backing up to GitHub…';
    return 'Backed up to GitHub ' + (get(LAST) ? ago(+get(LAST)) : '') + ' ›';
  }
  const alert = () => !!(get(TOK) && (get(ERR) || conflict));
  function refresh() {
    document.querySelectorAll('.gearbtn').forEach(el => el.classList.toggle('alert', alert()));
    if (location.hash === '#settings' && window.OT && !document.activeElement.closest('.bk input')) open();
  }

  /* ---------- page ---------- */
  let css = false;
  function style() {
    if (css) return; css = true;
    const s = document.createElement('style');
    s.textContent = `.bk{max-width:620px;margin:0 auto;padding:calc(18px + min(env(safe-area-inset-top),64px)) 16px calc(40px + env(safe-area-inset-bottom))}
.bkh{display:flex;align-items:center;gap:10px;margin:0 0 16px}.bkh h1{margin:0;font-size:clamp(24px,3vw,32px);font-weight:800;letter-spacing:-.02em}
.bkh .back{background:transparent;border:0;padding:6px;min-height:40px;color:var(--ink);display:flex}.bkh .back svg{width:24px;height:24px}
.bk h3{font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--mute);margin:22px 0 8px}
.bk .opt{display:flex;justify-content:space-between;align-items:center;gap:12px;min-height:46px;font-weight:700;border-bottom:1px solid var(--line)}.bk .opt:last-child{border-bottom:0}
.bk .opt select{font:inherit;font-size:15px;color:var(--ink);background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px 8px}
.bk section{background:var(--panel);border:1px solid var(--line);border-radius:var(--r,14px);padding:16px;margin:0 0 14px}
.bk h2{font-size:17px;margin:0 0 6px}.bk section p{margin:0 0 12px;color:var(--mute);font-weight:600;line-height:1.45}
.bk ol{margin:0 0 12px;padding-left:20px;line-height:1.55;font-weight:600}.bk ol a,.bk p a{color:var(--acc2);font-weight:800}
.bk input[type=password]{width:100%;box-sizing:border-box;font:inherit;font-size:16px;padding:11px 12px;border-radius:10px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);margin:0 0 10px}
.bk .row{display:flex;flex-wrap:wrap;gap:8px}.bk .ok{color:var(--ok);font-weight:800}.bk .err{color:var(--bad);font-weight:800}
.bk .warn{border-color:var(--acc)}.sync a{color:inherit;text-decoration:none}.sync a:hover{text-decoration:underline}`;
    document.head.appendChild(s);
  }
  function open() {
    style();
    const app = window.OT.app, esc = window.OT.esc, tok = get(TOK);
    document.title = 'Settings';
    let mine = []; try { mine = JSON.parse(get(CK) || '[]'); } catch (e) {}
    let box = '';
    if (!tok) {
      box = `<p>Your progress is saved to a private Gist in your GitHub account after every change, and loads back when you set this up again on a new phone or after reinstalling.</p>
        <ol><li><a href="https://github.com/settings/tokens/new?scopes=gist&description=Chess%20Trainer%20backup" target="_blank" rel="noopener">Make a GitHub token</a> with only the <b>gist</b> box ticked. Set Expiration to <b>No expiration</b>.</li>
        <li>Copy the token and paste it here. Keep a copy in your password manager: you need it to restore.</li></ol>
        <input type="password" id="bktok" placeholder="ghp_…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="GitHub token">
        <div class="row"><button class="pri" id="bkcon">Connect</button></div><p id="bkmsg" style="margin:10px 0 0"></p>`;
    } else {
      box = `${conflict ? `<section class="warn" style="margin:0 0 12px"><h2>Two versions</h2><p>Another device backed up progress ${ago(conflict.at)}, and this device has changes that are not backed up yet. Which do you want to keep?</p>
          <div class="row"><button class="pri" id="bkuse">Use the GitHub copy</button><button id="bkkeep">Keep this device’s</button></div></section>` : ''}
        <p>${get(ERR) ? `<span class="err">${esc(get(ERR))}</span>` : pending() ? 'Changes are waiting to be backed up.' : `<span class="ok">✓ Backed up</span> ${get(LAST) ? ago(+get(LAST)) : ''}`}</p>
        <p>Every change is saved to a private Gist${get(GID) ? ` (<a href="https://gist.github.com/${esc(get(GID))}" target="_blank" rel="noopener">open it</a>)` : ''}. On a new phone, paste the same token here to bring everything back.</p>
        <div class="row"><button class="pri" id="bknow">Back up now</button><button id="bkpull">Load from GitHub</button><button class="ghost" id="bkoff">Disconnect</button></div>`;
    }
    app.innerHTML = `<nav class="nav"><a class="logo" href="#"><b>♞</b>Opening Trainer</a><span class="pbar" style="visibility:hidden"></span><span class="navr"></span></nav>
      <main class="bk"><div class="bkh"><button class="back" id="bkback" aria-label="Back to your courses">${window.OT.ICON.back}</button><h1>Settings</h1></div>
      <h3>Training</h3><section>${window.OT.prefsHTML()}</section>
      <h3>Your own courses</h3><p style="color:var(--mute);font-weight:600;margin:0 0 10px">Courses you add here stay on this device and in your private backup. They are never put on the public site.</p>
      <section>${mine.length ? mine.map((c, i) => `<div class="opt"><span>${esc(c.title)} <small style="color:var(--mute)">· ${c.side === 'b' ? 'Black' : 'White'}${c.chapters ? ` · ${c.chapters.length} chapter${c.chapters.length === 1 ? '' : 's'}` : ''}</small></span><button class="ghost" data-rm="${i}">Remove</button></div>`).join('') : '<p style="margin:0 0 12px">No courses of your own yet.</p>'}
        <div id="cform"></div><div class="row" style="margin-top:10px"><button id="cadd">Add a course file</button><input type="file" id="cfile" accept=".pgn,.json,application/json" hidden></div></section>
      <h3>Backup</h3><p style="color:var(--mute);font-weight:600;margin:0 0 10px">Progress is stored on this device. If the app is deleted from the Home Screen, iOS deletes it too, so keep a backup.</p>
      <section><h2>GitHub backup</h2>${box}</section>
      <section><h2>Backup file</h2><p>Save everything to a file (to Files, iCloud Drive or Notes), and load it back later.</p>
        <div class="row"><button id="bkexp">Export to a file</button><button id="bkimp">Import a file</button><input type="file" id="bkfile" accept="application/json,.json" hidden></div></section>
      <p class="vpinfo" style="color:var(--mute);font-size:12px;text-align:center;margin-top:24px">${esc(window.OT.vpInfo ? window.OT.vpInfo() : '')}</p></main>`;
    const $ = s => app.querySelector(s), msg = (t, bad) => { const m = $('#bkmsg'); if (m) m.innerHTML = `<span class="${bad ? 'err' : 'ok'}">${esc(t)}</span>`; };
    $('#bkback').onclick = () => { location.hash = ''; };
    window.OT.bindPrefs(app);
    if ($('#bkcon')) $('#bkcon').onclick = () => connect($('#bktok').value.trim(), msg);
    if ($('#bknow')) $('#bknow').onclick = () => { conflict = null; put(EDIT, Date.now()); push(); };
    if ($('#bkpull')) $('#bkpull').onclick = async () => {
      try { const r = await readGist(get(GID)); if (!r) return window.OT.toast('No backup found on GitHub yet');
        if (confirm(`Replace this device’s progress with the GitHub copy from ${ago(r.at)}?`)) apply(r); } catch (e) { window.OT.toast(e.message); }
    };
    if ($('#bkuse')) $('#bkuse').onclick = () => apply(conflict);
    if ($('#bkkeep')) $('#bkkeep').onclick = () => { conflict = null; put(EDIT, Date.now()); push(); };
    if ($('#bkoff')) $('#bkoff').onclick = () => { if (confirm('Stop backing up to GitHub on this device? The Gist stays in your account.')) { [TOK, GID, BASE, LAST, ERR].forEach(del); conflict = null; open(); } };
    $('#bkexp').onclick = exportFile;
    app.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => {
      const c = mine[+b.dataset.rm];
      if (!confirm(`Remove “${c.title}” from this device? Its progress is removed too.`)) return;
      mine.splice(+b.dataset.rm, 1); localStorage.setItem(CK, JSON.stringify(mine)); location.reload();
    });
    $('#cadd').onclick = () => $('#cfile').click();
    $('#cfile').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const txt = await f.text(); let c = null;
      try { const j = JSON.parse(txt); if (j && (j.pgn || j.chapters)) c = j; } catch (err) {}
      const add = c => {
        const n = window.OT.lineCount(c);
        if (!n) return window.OT.toast('No lines found in that file');
        c.id = 'my-' + (c.id || c.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^my-/, '');
        const all = mine.filter(x => x.id !== c.id); all.push(c);
        try { localStorage.setItem(CK, JSON.stringify(all)); } catch (err) { return window.OT.toast('Not enough space on this device for that course'); }
        window.OT.toast(`Added ${c.title}: ${n} lines`); setTimeout(() => location.reload(), 700);
      };
      if (c) return add({quizzes: [], notes: '', author: '', full: true, ...c, title: c.title || f.name.replace(/\.\w+$/, ''), side: c.side === 'b' ? 'b' : 'w'});
      $('#cform').innerHTML = `<div class="opt">Title <input type="text" id="ctitle" value="${esc(f.name.replace(/\.\w+$/, ''))}" style="flex:1;max-width:60%;font:inherit;font-size:16px;padding:8px;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--ink)"></div>
        <div class="opt">You play <select id="cside"><option value="w">White</option><option value="b">Black</option></select></div><div class="row" style="margin-top:8px"><button class="pri" id="cok">Add course</button></div>`;
      $('#cok').onclick = () => add({quizzes: [], notes: '', author: '', full: true, title: $('#ctitle').value.trim() || 'My course', side: $('#cside').value, pgn: txt});
    };
    $('#bkimp').onclick = () => $('#bkfile').click();
    $('#bkfile').onchange = e => importFile(e.target.files[0]);
    window.scrollTo(0, 0);
  }
  async function connect(token, msg) {
    if (!/^(ghp_|github_pat_|gho_)\w+/.test(token)) return msg('That does not look like a GitHub token. It starts with ghp_ or github_pat_.', true);
    put(TOK, token); msg('Connecting…');
    try {
      const id = await findGist();
      if (id) {
        put(GID, id);
        const remote = await readGist(id);
        if (remote && hasProgress(remote.data) && (!hasProgress(localData()) || confirm(`Found a backup from ${ago(remote.at)}. Load it? This replaces the progress on this device. Choose Cancel to keep this device’s progress and overwrite the backup.`))) return apply(remote);
      }
      put(EDIT, Date.now()); await push();
      if (get(ERR)) throw new Error(get(ERR));
      window.OT.toast('Backup is on'); open();
    } catch (e) { del(TOK); del(GID); del(ERR); msg(e.message || 'Could not reach GitHub.', true); }
  }
  async function exportFile() {
    const blob = snapshot(), txt = JSON.stringify(blob), name = `chess-trainer-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([txt], name, {type: 'application/json'});
    try { if (navigator.canShare && navigator.canShare({files: [file]})) { await navigator.share({files: [file], title: 'Chess Trainer backup'}); return; } } catch (e) { if (e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function importFile(f) {
    if (!f) return;
    try {
      const blob = JSON.parse(await f.text());
      if (!blob || blob.app !== 'chess-trainer' || !blob.data) throw new Error();
      if (confirm(`Load the backup from ${new Date(blob.at).toLocaleString()}? This replaces the progress on this device.`)) { blob.at = Date.now(); apply(blob, true); }
    } catch (e) { window.OT.toast('That file is not a Chess Trainer backup'); }
  }

  window.Backup = {open, line, pull, alert};
  if (get(TOK)) { if (get(GID)) pull(); else schedule(1000); }
})();
