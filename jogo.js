/* 100 Tugas — salas, leilão ao vivo, bots, chat, táticas e jogos. */
(function () {
  'use strict';
  const M = window.MOTOR;
  const CFG = window.FIREBASE_CONFIG || {};
  const URLP = new URLSearchParams(location.search);
  const LOCAL_TEST = URLP.has('local');
  const FB_OK = !!(CFG && CFG.apiKey && CFG.databaseURL);
  const ONLINE_OK = LOCAL_TEST || FB_OK;
  const FB_VER = '12.11.0';

  const CORES = ['#e63946', '#2f80ed', '#f4c542', '#2fd27a', '#9b5de5', '#ff8c42', '#00c2d1', '#f15bb5'];
  const BOT_NOMES = ['Zé', 'Tó', 'Quim', 'Manel', 'Xico', 'Nelo', 'Lena', 'Becas', 'Fafá', 'Juca', 'Miro', 'Tina', 'Dinis', 'Gusto'];
  const BOT_FRASES = ['Este é meu! 💸', 'Ninguém me tira este.', 'Barato, barato!', 'Vai para o meu onze.', 'Que negócio 😎', 'Toma lá, tugas bem gastos.'];
  let T_INICIAL = 10000, T_LANCE = 3000, T_COLOCAR = 5000, T_AJUSTES = 30000;
  const RAPIDO = URLP.get('teste') === 'rapido'; // só para testes: tempos curtos
  if (RAPIDO) { T_INICIAL = 1800; T_LANCE = 700; T_COLOCAR = 1500; T_AJUSTES = 2500; }

  // ───────────── utilidades ─────────────
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  };
  const sstore = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { } }
  };
  function el(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const k in props) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'html') e.innerHTML = v; // só texto estático do próprio jogo
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
    return e;
  }
  const $ = (s, r = document) => r.querySelector(s);
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = Math.random;
  const pushKey = () => Date.now().toString(36).padStart(9, '0') + Math.random().toString(36).slice(2, 8);
  function toast(msg, ms = 2600) {
    const t = el('div', { class: 'toast' }, msg); document.body.append(t); setTimeout(() => t.remove(), ms);
  }
  function copiar(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(() => toast('Link copiado!'), () => window.prompt('Copia o link:', txt));
    window.prompt('Copia o link:', txt);
  }
  const split = p => String(p).split('/').filter(Boolean);
  const norm = p => split(p).join('/');
  function getP(o, p) { for (const k of split(p)) { if (o == null) return undefined; o = o[k]; } return o; }
  function setP(o, p, v) {
    const ks = split(p); if (!ks.length) return;
    let cur = o;
    for (let i = 0; i < ks.length - 1; i++) { if (cur[ks[i]] == null || typeof cur[ks[i]] !== 'object') cur[ks[i]] = {}; cur = cur[ks[i]]; }
    const last = ks[ks.length - 1];
    if (v == null) delete cur[last]; else cur[last] = v;
  }

  // ───────────── rede: local (solo e teste em separadores) ─────────────
  class LocalNet {
    constructor(chan) {
      this.kind = chan ? 'local' : 'solo';
      this.tree = {}; this.ls = []; this.cls = []; this.disc = [];
      if (chan) {
        let id = sstore.get('tugas_uid_local'); if (!id) { id = 'u' + pushKey(); sstore.set('tugas_uid_local', id); }
        this.uid = id;
        this.bc = new BroadcastChannel('tugas-' + chan);
        this.bc.onmessage = ev => this._msg(ev.data);
        this.bc.postMessage({ t: 'hello' });
        addEventListener('beforeunload', () => { if (this.disc.length) this._apply(this.disc.map(d => [d.p, d.v]), false); });
      } else this.uid = 'eu';
    }
    _msg(d) {
      if (d.t === 'hello') { if (Object.keys(this.tree).length) this.bc.postMessage({ t: 'tree', tree: this.tree }); }
      else if (d.t === 'tree') { if (!Object.keys(this.tree).length) { this.tree = d.tree; this._notify(null); } }
      else if (d.t === 'ops') this._apply(d.ops, true);
    }
    now() { return Date.now(); }
    _apply(ops, remote) {
      ops.forEach(([p, v]) => setP(this.tree, p, clone(v)));
      if (!remote && this.bc) this.bc.postMessage({ t: 'ops', ops: clone(ops) });
      queueMicrotask(() => this._notify(ops));
    }
    _rel(a, b) { return !a || !b || a === b || a.startsWith(b + '/') || b.startsWith(a + '/'); }
    _notify(ops) {
      const touch = l => !ops || ops.some(([p]) => this._rel(norm(p), l.p));
      for (const l of this.ls.slice()) if (touch(l)) { const v = getP(this.tree, l.p); l.cb(v === undefined ? null : clone(v)); }
      for (const l of this.cls.slice()) {
        if (!touch(l)) continue;
        const cur = getP(this.tree, l.p) || {};
        for (const k of Object.keys(cur)) if (!l.seen.has(k)) { l.seen.add(k); l.cb(k, clone(cur[k])); }
      }
    }
    async set(p, v) { this._apply([[p, v]]); }
    async update(p, o) { this._apply(Object.entries(o).map(([k, v]) => [norm(p + '/' + k), v])); }
    async push(p, v) { const k = pushKey(); this._apply([[p + '/' + k, v]]); return k; }
    async remove(p) { this._apply([[p, null]]); }
    async get(p) { const v = getP(this.tree, p); return v === undefined ? null : clone(v); }
    on(p, cb) { const l = { p: norm(p), cb }; this.ls.push(l); queueMicrotask(() => { const v = getP(this.tree, l.p); cb(v === undefined ? null : clone(v)); }); return () => { this.ls = this.ls.filter(x => x !== l); }; }
    onChild(p, cb) {
      const l = { p: norm(p), cb, seen: new Set() }; this.cls.push(l);
      queueMicrotask(() => { const cur = getP(this.tree, l.p) || {}; for (const k of Object.keys(cur)) { l.seen.add(k); cb(k, clone(cur[k])); } });
      return () => { this.cls = this.cls.filter(x => x !== l); };
    }
    onDisconnectRemove(p) { this.disc.push({ p, v: null }); }
    onDisconnectSet(p, v) { this.disc.push({ p, v }); }
    async queryBefore() { return {}; }
    onConnected(cb) { queueMicrotask(() => cb(true)); return () => { }; }
  }

  // ───────────── rede: Firebase Realtime Database (grátis, plano Spark) ─────────────
  async function makeFirebaseNet() {
    const base = `https://www.gstatic.com/firebasejs/${FB_VER}/`;
    const [fa, fd, fu] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-database.js'), import(base + 'firebase-auth.js')]);
    const app = fa.initializeApp(CFG);
    const auth = fu.getAuth(app);
    const cred = await fu.signInAnonymously(auth);
    const db = fd.getDatabase(app);
    let off = 0;
    fd.onValue(fd.ref(db, '.info/serverTimeOffset'), s => { off = s.val() || 0; });
    const r = p => fd.ref(db, p);
    return {
      kind: 'firebase', uid: cred.user.uid,
      now: () => Date.now() + off,
      set: (p, v) => fd.set(r(p), v == null ? null : clone(v)),
      update: (p, o) => fd.update(r(p), clone(o)),
      push: async (p, v) => { const ref = fd.push(r(p)); await fd.set(ref, clone(v)); return ref.key; },
      remove: p => fd.remove(r(p)),
      get: async p => (await fd.get(r(p))).val(),
      on: (p, cb) => fd.onValue(r(p), s => cb(s.val())),
      onChild: (p, cb) => fd.onChildAdded(r(p), s => cb(s.key, s.val())),
      onDisconnectRemove: p => fd.onDisconnect(r(p)).remove(),
      onDisconnectSet: (p, v) => fd.onDisconnect(r(p)).set(v),
      queryBefore: async (p, field, ts, n) => (await fd.get(fd.query(r(p), fd.orderByChild(field), fd.endAt(ts), fd.limitToFirst(n)))).val() || {},
      onConnected: cb => fd.onValue(r('.info/connected'), s => cb(!!s.val()))
    };
  }
  function erroFirebase(e) {
    const c = (e && (e.code || e.message)) || String(e);
    if (/operation-not-allowed|admin-restricted|configuration-not-found/.test(c)) return 'Falta ativar o início de sessão "Anónimo" no Firebase (Authentication → Sign-in method). Vê o passo 3 do LEIAME.';
    if (/api-key|invalid-api-key/.test(c)) return 'A apiKey do config.js não está certa. Volta a copiar a configuração do Firebase (passo 4).';
    if (/permission_denied|PERMISSION_DENIED/i.test(c)) return 'A base de dados recusou o acesso. Confirma que colaste as regras do ficheiro regras-firebase.json (passo 2).';
    if (/unauthorized-domain/.test(c)) return 'Este endereço não está autorizado no Firebase. Junta o teu domínio em Authentication → Settings → Authorized domains (passo 8).';
    if (/Failed to fetch|import|network/i.test(c)) return 'Não consegui ligar ao Firebase. Verifica a ligação à internet.';
    return 'Erro de ligação: ' + c;
  }

  // ───────────── estado da aplicação ─────────────
  const A = {
    net: null, uid: null, code: null, room: null, unsub: [], host: null, phase: null, solo: false,
    nome: store.get('tugas_nome', ''), tab: 'onze', sel: null, swap: null, tela: null, presT: {}
  };
  const R = p => `rooms/${A.code}` + (p ? '/' + p : '');
  let onlineNet = null;
  async function getOnline() {
    if (onlineNet) return onlineNet;
    if (LOCAL_TEST) { onlineNet = new LocalNet('teste'); await new Promise(ok => setTimeout(ok, 450)); return onlineNet; }
    onlineNet = await makeFirebaseNet();
    return onlineNet;
  }

  // ───────────── desenho: avatar e carta ─────────────
  function avatarSVG(p) {
    const c = M.CLUBS[p.c] || { c1: '#2fd27a', c2: '#fff' };
    const ini = esc(M.initials(p.n));
    const claro = c => { const h = c.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(x => x + x).join('') : h, 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150; };
    const txt = claro(c.c1) ? '#111' : '#fff';
    return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g${p.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.c2}" stop-opacity=".55"/><stop offset="1" stop-color="${c.c1}" stop-opacity=".35"/></linearGradient></defs>
<rect width="100" height="100" fill="url(#g${p.id})"/><circle cx="50" cy="40" r="17" fill="#1d2a24" opacity=".88"/>
<path d="M14,100 C14,74 30,62 50,62 C70,62 86,74 86,100Z" fill="${c.c1}" stroke="${c.c2}" stroke-width="2.5"/>
<path d="M40,63 L50,74 L60,63" fill="none" stroke="${c.c2}" stroke-width="3"/>
<text x="50" y="93" text-anchor="middle" font-family="system-ui,Arial" font-weight="900" font-size="15" fill="${txt}">${ini}</text></svg>`;
  }
  function avatarNode(p) {
    const f = M.foto(p);
    if (f && /^https:\/\//.test(f)) { const i = el('img', { src: f, alt: '' }); i.onerror = () => { i.replaceWith(el('div', { html: avatarSVG(p), style: 'width:100%;height:100%' })); }; return i; }
    return el('div', { html: avatarSVG(p), style: 'width:100%;height:100%' });
  }
  const tier = o => o >= 88 ? 'tier-elite' : o >= 83 ? 'tier-ouro' : o >= 76 ? 'tier-prata' : 'tier-bronze';
  function carta(p) {
    const c = M.CLUBS[p.c];
    const labs = p.pos === 'GR' ? M.ATTR_GR : M.ATTR;
    return el('div', { class: 'carta ' + tier(p.ovr) },
      el('div', { class: 'c-ovr' }, p.ovr), el('div', { class: 'c-pos' }, p.pos),
      el('div', { class: 'c-av' }, avatarNode(p)),
      el('div', { class: 'c-nome' }, p.n),
      el('div', { class: 'c-clube' }, el('i', { style: `background:${c.c1}` }), `${c.n} · ${c.lg}`),
      el('div', { class: 'c-attr' }, p.a.map((v, i) => el('div', null, el('b', null, v), labs[i]))));
  }
  const curto = n => { const w = n.split(' '); return w.length > 1 && n.length > 12 ? w.slice(1).join(' ') : n; };

  // ───────────── informação da sala ─────────────
  const players = r => (r && r.players) || {};
  const nome = (r, u) => { const p = players(r)[u]; return p ? (p.bot ? '🤖 ' : '') + p.name : '—'; };
  const cor = (r, u) => { const p = players(r)[u]; return CORES[(p && p.cor) || 0] || '#888'; };
  const ordem = r => Object.keys(players(r)).sort((a, b) => (players(r)[a].at || 0) - (players(r)[b].at || 0));
  const online = (r, u) => { const p = players(r)[u]; if (!p) return false; if (p.bot) return true; if (A.solo) return true; return !!(r.presence && r.presence[u]); };
  const humanos = r => ordem(r).filter(u => !players(r)[u].bot);
  const equipa = (r, u) => (r && r.state && r.state.teams && r.state.teams[u]) || { money: 100, roster: [] };
  const roster = (r, u) => (equipa(r, u).roster || []).filter(Boolean);
  const lineupDe = (r, u) => M.normalizar((r.lineups || {})[u], roster(r, u));
  const onzeSem = (r, u, pid) => M.normalizar((r.lineups || {})[u], roster(r, u).filter(x => x !== pid));
  const souHost = () => A.room && A.room.meta && A.room.meta.host === A.uid;

  // ───────────── HOST: corre no browser do anfitrião ─────────────
  class Host {
    constructor() {
      this.q = []; this.botT = {}; this.st = null; this.tour = null; this.live = null; this.nextTick = 0; this.lobbyT = 0; this.botTat = {};
      this.unI = A.net.onChild(R('intents'), (k, v) => this.q.push([k, v]));
      this.iv = setInterval(() => this.tick(), 100);
      if (!A.solo && A.net.onDisconnectRemove) A.net.onDisconnectRemove('lobby/' + A.code);
    }
    stop() { clearInterval(this.iv); if (this.unI) this.unI(); }
    now() { return A.net.now(); }
    ctlBot(r, u) { const p = players(r)[u]; if (!p) return true; return !!p.bot || !online(r, u); }
    tick() {
      const r = A.room; if (!r || !r.meta) return;
      if (r.meta.host !== A.uid) return;
      if (!A.solo && this.now() - (this.hbT || 0) > 2000) { this.hbT = this.now(); A.net.set(R('meta/hb'), this.hbT); }
      try {
        const ph = r.meta.phase;
        this.intents(r);
        if (ph === 'lobby') this.lobby(r);
        else if (ph === 'leilao') this.leilao(r);
        else if (ph === 'ajustes') this.ajustes(r);
        else if (ph === 'jogos') this.jogos(r);
      } catch (e) { console.error('host', e); }
    }
    // ── lobby: anuncia a sala na lista pública ──
    lobby(r) {
      if (A.solo) return;
      const now = this.now();
      const n = ordem(r).length;
      const sig = JSON.stringify([r.meta.name, n, r.meta.max, r.meta.pub, r.meta.mode]);
      if (now - this.lobbyT > 30000 || sig !== this.lobbySig) {
        this.lobbyT = now; this.lobbySig = sig;
        if (r.meta.pub && n < r.meta.max) A.net.set('lobby/' + A.code, { name: r.meta.name, host: nome(r, r.meta.host), n, max: r.meta.max, mode: r.meta.mode, t: now });
        else A.net.remove('lobby/' + A.code);
      }
    }
    // ── leilão ──
    loadState(r) { if (!this.st && r.state) this.st = clone(r.state); if (this.st) { this.st.teams = this.st.teams || {}; for (const u in this.st.teams) this.st.teams[u].roster = (this.st.teams[u].roster || []).filter(Boolean); } return this.st; }
    wLot() { A.net.set(R('state/lot'), this.st.lot); }
    log(txt) { this.st.log = [txt].concat(this.st.log || []).slice(0, 12); A.net.set(R('state/log'), this.st.log); }
    need() { const l = this.st.lot; return l.price > 0 ? l.price + 1 : 1; }
    elegivel(u) {
      const l = this.st.lot, t = this.st.teams[u]; if (!t) return false;
      if (l.passed && l.passed[u]) return false;
      if (t.roster.length >= M.PLANTEL) return false;
      return M.maxBid(t) >= this.need();
    }
    canBid(u, v, now) {
      const l = this.st && this.st.lot; if (!l || l.st !== 'bid') return false;
      if (now > l.ends + 250) return false;
      if (l.lead === u) return false;
      if (!this.elegivel(u)) return false;
      v = Math.floor(v);
      return v >= this.need() && v <= M.maxBid(this.st.teams[u]);
    }
    applyBid(u, v) {
      const l = this.st.lot;
      l.price = Math.floor(v); l.lead = u; l.ends = this.now() + T_LANCE;
      l.h = [[u, l.price]].concat(l.h || []).slice(0, 4);
      this.wLot();
    }
    intents(r) {
      while (this.q.length) {
        const [k, v] = this.q.shift();
        A.net.remove(R('intents/' + k));
        if (!v || r.meta.phase !== 'leilao' || !this.loadState(r)) continue;
        const l = this.st.lot; if (!l || v.n !== l.n) continue;
        if (v.k === 'bid') { if (this.canBid(v.u, v.v, this.now())) this.applyBid(v.u, v.v); }
        else if (v.k === 'pass') { if (l.st === 'bid' && l.lead !== v.u) { l.passed = l.passed || {}; l.passed[v.u] = true; this.wLot(); } }
      }
    }
    leilao(r) {
      if (!this.loadState(r) || this.st.fim) return;
      const now = this.now(), l = this.st.lot;
      if (!l) return this.nextLot(r);
      if (l.st === 'bid') {
        this.bots(r, now);
        const outros = Object.keys(this.st.teams).filter(u => u !== l.lead && this.elegivel(u));
        if (now >= l.ends || !outros.length) this.closeLot(r);
      } else if (l.st === 'place') {
        const placed = M.slotsOf((r.lineups || {})[l.lead]).includes(l.pid);
        if (placed || now >= l.ends || this.ctlBot(r, l.lead)) {
          if (!placed) this.autoPlace(r, l.lead);
          l.st = 'ok'; l.ends = now + 700; this.wLot();
        }
      } else if (now >= l.ends) this.nextLot(r);
    }
    nextLot(r) {
      const st = this.st, now = this.now();
      const cheio = Object.values(st.teams).every(t => t.roster.length >= M.PLANTEL);
      st.i = (st.i == null ? -1 : st.i) + 1;
      if (cheio || st.i >= st.pool.length) return this.fimLeilao(r);
      st.lot = { pid: st.pool[st.i], st: 'bid', price: 0, lead: '', ends: now + T_INICIAL, n: st.i + 1 };
      this.botT = {};
      A.net.update(R('state'), { i: st.i, lot: st.lot });
    }
    closeLot(r) {
      const st = this.st, l = st.lot, now = this.now(), p = M.BYID[l.pid];
      if (l.lead) {
        const t = st.teams[l.lead];
        t.money -= l.price; t.roster.push(l.pid);
        A.net.set(R('state/teams/' + l.lead), t);
        this.log(`${nome(r, l.lead)} comprou ${p.n} por ${l.price}`);
        if (this.ctlBot(r, l.lead)) {
          this.autoPlace(r, l.lead); l.st = 'ok'; l.ends = now + 1300;
          if (players(r)[l.lead] && players(r)[l.lead].bot && rnd() < .12) this.botChat(r, l.lead, BOT_FRASES[Math.floor(rnd() * BOT_FRASES.length)]);
        } else { l.st = 'place'; l.ends = now + T_COLOCAR; }
      } else { l.st = 'none'; l.ends = now + 1100; this.log(`Ninguém licitou ${p.n}`); }
      this.wLot();
    }
    botChat(r, u, txt) { A.net.push(R('chat'), { u, name: nome(r, u), text: txt, t: this.now() }); }
    autoPlace(r, u) {
      const lu = M.normalizar((r.lineups || {})[u] || M.emptyLineup(), this.st.teams[u].roster);
      A.room.lineups = A.room.lineups || {}; A.room.lineups[u] = lu;
      A.net.set(R('lineups/' + u), lu);
    }
    bots(r, now) {
      const l = this.st.lot;
      for (const u of Object.keys(this.st.teams)) {
        if (!this.ctlBot(r, u) || u === l.lead || !this.elegivel(u)) continue;
        const key = l.n + ':' + l.price;
        let bt = this.botT[u];
        if (!bt || bt.key !== key) {
          const d = RAPIDO ? (l.price === 0 ? 150 + rnd() * 900 : 80 + rnd() * 400) : (l.price === 0 ? 700 + rnd() * 3800 : 350 + rnd() * 1500);
          bt = this.botT[u] = { key, at: Math.max(now + 120, Math.min(now + d, l.ends - 200 - rnd() * 350)) };
        }
        if (now < bt.at) continue;
        bt.at = Infinity;
        const t = this.st.teams[u];
        const lu = M.normalizar((r.lineups || {})[u], t.roster);
        const aggr = .86 + (M.hash(u) % 38) / 100;
        const r01 = (M.hash(u + ':' + l.pid) % 1000) / 1000;
        const max = M.botValor(l.pid, lu, t, aggr, r01);
        const need = this.need();
        if (max >= need) {
          const folga = max - need;
          let v = need;
          if (l.price === 0 && max >= 4 && rnd() < .6) v = Math.max(1, Math.floor(max * (.3 + .35 * rnd())));
          else if (folga > 4 && rnd() < .6) v = need + Math.floor(rnd() * Math.min(6, folga / 2.5));
          this.applyBid(u, Math.min(max, Math.max(need, v)));
        }
        else { l.passed = l.passed || {}; l.passed[u] = true; this.wLot(); }
      }
    }
    fimLeilao(r) {
      const st = this.st, now = this.now();
      const usados = new Set(); Object.values(st.teams).forEach(t => t.roster.forEach(id => usados.add(id)));
      const upd = {};
      for (const u of Object.keys(st.teams)) {
        const t = st.teams[u];
        const lu = M.normalizar((r.lineups || {})[u], t.roster);
        const F = M.FORM[lu.f];
        lu.s.forEach((id, i) => {
          if (id) return;
          const sp = F[i].p;
          const cand = M.PLAYERS.filter(p => !usados.has(p.id) && p.ovr < 82);
          let boas = cand.filter(p => M.fit(p.pos, sp) >= .95);
          if (!boas.length) boas = cand.sort((a, b) => M.fit(b.pos, sp) - M.fit(a.pos, sp)).slice(0, 10);
          const p = boas[Math.floor(rnd() * boas.length)];
          usados.add(p.id); t.roster.push(p.id); lu.s[i] = p.id;
          this.log(`${nome(r, u)} recebeu ${p.n} (preenchimento automático)`);
        });
        if (this.ctlBot(r, u)) {
          const rs = M.resumo(lu);
          lu.m = rs.ata > rs.def + 6 ? 'ofensiva' : rs.def > rs.ata + 4 ? 'contra' : ['equilibrada', 'posse', 'pressao'][M.hash(u) % 3];
        }
        upd['lineups/' + u] = lu;
      }
      st.lot = null; st.fim = true;
      upd['state/teams'] = st.teams; upd['state/lot'] = null;
      upd['meta/phase'] = 'ajustes'; upd['meta/adj'] = now + T_AJUSTES; upd['ready'] = null;
      A.net.update(R(), upd);
    }
    // ── ajustes (30 s) ──
    ajustes(r) {
      const now = this.now();
      const hs = humanos(r).filter(u => online(r, u));
      const prontos = hs.length && hs.every(u => r.ready && r.ready[u]);
      if (now >= (r.meta.adj || 0) || prontos || !hs.length) this.comecarTorneio(r);
    }
    comecarTorneio(r) {
      if (this.tour) return;
      const teams = ordem(r).filter(u => r.state && r.state.teams && r.state.teams[u]);
      const tour = { mode: r.meta.mode, teams, r: 0, st: 'play', res: {}, rounds: {} };
      if (tour.mode === 'taca') {
        const sh = M.shuffle(teams.slice(), rnd);
        let P = 1; while (P < sh.length) P *= 2;
        const byes = P - sh.length;
        tour.bye = sh.slice(0, byes);
        tour.rounds[0] = pares(sh.slice(byes));
      } else {
        const rr = roundRobin(teams);
        rr.forEach((rd, i) => { tour.rounds[i] = rd; });
        tour.nr = rr.length;
        tour.table = {}; teams.forEach(u => { tour.table[u] = { j: 0, v: 0, e: 0, d: 0, gm: 0, gs: 0, p: 0 }; });
      }
      this.tour = tour;
      this.startRound(r, true);
    }
    startRound(r, first) {
      const tour = this.tour, now = this.now();
      const pairs = tour.rounds[tour.r] || [];
      this.live = { r: tour.r, ph: '1', min: 0, m: pairs.filter(([h, a]) => h !== 'BYE' && a !== 'BYE').map(([h, a]) => Object.assign({ h, a }, M.novoJogo())) };
      tour.st = 'play';
      this.nextTick = now + (RAPIDO ? 300 : 2200);
      const upd = { tour, live: this.live };
      if (first) upd['meta/phase'] = 'jogos';
      A.net.update(R(), upd);
    }
    jogos(r) {
      if (!this.tour) { this.tour = clone(r.tour); this.live = clone(r.live); if (!this.tour) return; this.nextTick = this.now() + 500; }
      const tour = this.tour, now = this.now();
      if (tour.st === 'play') {
        if (now < this.nextTick) return;
        const lv = this.live;
        if (lv.ph === 'int') lv.ph = '2';
        const tickMs = (RAPIDO ? 4 : (r.meta.secs || 45)) * 1000 / 90;
        for (const m of lv.m) {
          m.c = m.c || []; m.st = m.st || [0, 0, 0, 0];
          const luH = lineupDe(r, m.h), luA = lineupDe(r, m.a);
          M.simMinuto(m, M.strength(luH), M.strength(luA), luH.m, luA.m, rnd, [nome(r, m.h), nome(r, m.a)]);
          if (m.min === 60 || m.min === 75) { this.botTatica(r, m.h, m.gh - m.ga, m.min); this.botTatica(r, m.a, m.ga - m.gh, m.min); }
        }
        lv.min = lv.m.length ? lv.m[0].min : lv.min + 1;
        if (lv.min === 45) { lv.ph = 'int'; lv.m.forEach(m => { m.c.push(`45' Intervalo: ${nome(r, m.h)} ${m.gh}-${m.ga} ${nome(r, m.a)}`); if (m.c.length > 5) m.c.shift(); }); this.nextTick = now + 2200; }
        else this.nextTick = now + tickMs;
        if (lv.min >= 90) return this.fimRonda(r);
        A.net.set(R('live'), lv);
      } else if (tour.st === 'pause') {
        if (now >= tour.pe) { tour.r += 1; this.startRound(r); }
      } else if (tour.st === 'done') {
        if (now >= tour.pe && r.meta.phase !== 'fim') A.net.update(R(), { 'meta/phase': 'fim' });
      }
    }
    botTatica(r, u, dif, min) {
      if (!this.ctlBot(r, u)) return;
      const lu = lineupDe(r, u);
      let m = lu.m;
      if (dif <= -2) m = 'ultraofensiva'; else if (dif === -1) m = 'ofensiva';
      else if (dif >= 2 && min >= 75) m = 'autocarro'; else if (dif >= 1 && min >= 75) m = 'contra';
      if (m !== lu.m) { lu.m = m; A.room.lineups = A.room.lineups || {}; A.room.lineups[u] = lu; A.net.set(R('lineups/' + u), lu); }
    }
    fimRonda(r) {
      const tour = this.tour, lv = this.live, now = this.now();
      lv.ph = 'fim';
      const res = [];
      for (const m of lv.m) {
        const x = { h: m.h, a: m.a, gh: m.gh, ga: m.ga };
        if (tour.mode === 'taca' && m.gh === m.ga) {
          x.pen = M.penaltis(M.strength(lineupDe(r, m.h)), M.strength(lineupDe(r, m.a)), rnd);
          m.c.push(`90' Penáltis: ${nome(r, m.h)} ${x.pen[0]}-${x.pen[1]} ${nome(r, m.a)}`); if (m.c.length > 5) m.c.shift();
        } else { m.c.push(`90' Fim do jogo: ${nome(r, m.h)} ${m.gh}-${m.ga} ${nome(r, m.a)}`); if (m.c.length > 5) m.c.shift(); }
        res.push(x);
        if (tour.mode !== 'taca') {
          const H = tour.table[m.h], Aw = tour.table[m.a];
          H.j++; Aw.j++; H.gm += m.gh; H.gs += m.ga; Aw.gm += m.ga; Aw.gs += m.gh;
          if (m.gh > m.ga) { H.v++; H.p += 3; Aw.d++; } else if (m.gh < m.ga) { Aw.v++; Aw.p += 3; H.d++; } else { H.e++; Aw.e++; H.p++; Aw.p++; }
        }
      }
      tour.res[tour.r] = res;
      let acabou = false;
      if (tour.mode === 'taca') {
        const venc = res.map(x => (x.gh > x.ga || (x.pen && x.pen[0] > x.pen[1])) ? x.h : x.a);
        const vivos = (tour.r === 0 ? (tour.bye || []) : []).concat(venc);
        if (vivos.length <= 1) { acabou = true; tour.champ = vivos[0]; }
        else tour.rounds[tour.r + 1] = pares(vivos);
      } else {
        if (tour.r + 1 >= tour.nr) { acabou = true; tour.champ = tabelaOrdenada(tour)[0]; }
      }
      if (acabou) { tour.st = 'done'; tour.pe = now + (RAPIDO ? 800 : 4500); }
      else { tour.st = 'pause'; tour.pe = now + (RAPIDO ? 800 : 8000); }
      A.net.update(R(), { live: lv, tour });
    }
  }
  function pares(list) { const out = []; for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]); return out; }
  function roundRobin(teams) {
    if (teams.length === 2) return [[[teams[0], teams[1]]], [[teams[1], teams[0]]]];
    const t = M.shuffle(teams.slice(), rnd); if (t.length % 2) t.push('BYE');
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const rd = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; rd.push(r % 2 ? [b, a] : [a, b]); }
      rounds.push(rd.filter(([a, b]) => a !== 'BYE' && b !== 'BYE'));
      t.splice(1, 0, t.pop());
    }
    return rounds;
  }
  function tabelaOrdenada(tour) {
    const T = tour.table || {};
    return Object.keys(T).sort((a, b) => (T[b].p - T[a].p) || ((T[b].gm - T[b].gs) - (T[a].gm - T[a].gs)) || (T[b].gm - T[a].gm));
  }
  function nomeRonda(tour) {
    if (!tour) return '';
    if (tour.mode === 'taca') {
      const n = (tour.rounds[tour.r] || []).length * 2 + (tour.r === 0 ? (tour.bye || []).length : 0);
      return n <= 2 ? 'Final' : n <= 4 ? 'Meias-finais' : n <= 8 ? 'Quartos de final' : `Ronda ${tour.r + 1}`;
    }
    return `Jornada ${tour.r + 1} de ${tour.nr}`;
  }

  // ───────────── entrar / criar / sair ─────────────
  function codigoNovo() { const ch = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += ch[Math.floor(rnd() * ch.length)]; return s; }
  async function criarSala(opts, solo) {
    try {
      A.solo = !!solo;
      A.net = solo ? new LocalNet(null) : await getOnline();
      A.uid = A.net.uid;
      A.code = solo ? 'SOLO' : codigoNovo();
      if (!solo) {
        A.net.queryBefore('rooms', 'createdAt', A.net.now() - 6 * 3600 * 1000, 20).then(old => Object.keys(old || {}).forEach(k => A.net.remove('rooms/' + k))).catch(() => { });
      }
      const now = A.net.now();
      const room = {
        createdAt: now,
        meta: { name: opts.name || `Sala de ${A.nome}`, host: A.uid, pub: !!opts.pub, max: opts.max, mode: opts.mode, secs: opts.secs, phase: 'lobby' },
        players: { [A.uid]: { name: A.nome, bot: false, at: now, cor: 0 } }
      };
      if (solo) for (let i = 0; i < opts.bots; i++) { const id = 'bot_' + i; room.players[id] = { name: BOT_NOMES[i], bot: true, at: now + i + 1, cor: i + 1 }; }
      A.net.set(R(), room).catch(e => toast(erroFirebase(e), 6000));
      await ligarSala();
      if (solo) setTimeout(() => comecarLeilao(), 300);
      else history.replaceState(null, '', location.pathname + '?sala=' + A.code + (LOCAL_TEST ? '&local' : ''));
    } catch (e) { console.error(e); toast(erroFirebase(e), 6000); }
  }
  async function entrarSala(code) {
    code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length < 4) return toast('Escreve o código da sala.');
    if (!A.nome) return toast('Escreve primeiro o teu nome.');
    try {
      A.solo = false;
      A.net = await getOnline(); A.uid = A.net.uid; A.code = code;
      const meta = await A.net.get(R('meta'));
      if (!meta) { A.code = null; return toast('Essa sala não existe (ou já acabou).'); }
      const ps = (await A.net.get(R('players'))) || {};
      if (!ps[A.uid]) {
        if (meta.phase !== 'lobby') { A.code = null; return toast('Esse jogo já começou.'); }
        if (Object.keys(ps).length >= meta.max) { A.code = null; return toast('A sala está cheia.'); }
        const usadas = new Set(Object.values(ps).map(p => p.cor));
        let c = 0; while (usadas.has(c) && c < 7) c++;
        A.net.set(R('players/' + A.uid), { name: A.nome, bot: false, at: A.net.now(), cor: c }).catch(e => toast(erroFirebase(e), 6000));
      }
      await ligarSala();
      history.replaceState(null, '', location.pathname + '?sala=' + A.code + (LOCAL_TEST ? '&local' : ''));
    } catch (e) { console.error(e); toast(erroFirebase(e), 6000); }
  }
  async function ligarSala() {
    A.unsub.forEach(f => { try { f(); } catch (e) { } }); A.unsub = [];
    A.phase = null; A.room = null;
    if (!A.solo) {
      const pres = R('presence/' + A.uid);
      A.unsub.push(A.net.onConnected(c => { if (c) { A.net.set(pres, true); A.net.onDisconnectRemove(pres); } }));
    }
    A.unsub.push(A.net.on(R(), snap => {
      if (!snap || !snap.meta) { if (A.code) { sairLocal(); toast('A sala foi fechada.'); } return; }
      A.room = snap;
      if (snap.meta.host === A.uid && !A.host) A.host = new Host();
      else if (snap.meta.host !== A.uid && A.host) { A.host.stop(); A.host = null; }
      pedirRender();
    }));
    if (!A.solo) {
      const iv = setInterval(verificarHost, 2000);
      A.unsub.push(() => clearInterval(iv));
    }
  }
  // se o anfitrião sair, o primeiro jogador ligado passa a anfitrião
  // (o anfitrião escreve um sinal de vida a cada 2 s; se parar 8 s — saiu, fechou ou o telemóvel adormeceu — outro jogador assume)
  function verificarHost() {
    const r = A.room; if (!r || !r.meta || A.solo) return;
    const h = r.meta.host, now = A.net.now();
    if (h === A.uid) return;
    const vivo = r.presence && r.presence[h];
    const hb = r.meta.hb || 0;
    if (!A.presT.t0) A.presT.t0 = now;
    if (now - A.presT.t0 < 8000) return; // acabei de entrar
    if (vivo && now - hb < 8000) return;
    if (!vivo && now - hb < 4000) return;
    const cand = humanos(r).find(u => u !== h && r.presence && r.presence[u]);
    if (cand === A.uid) { A.net.update(R('meta'), { host: A.uid, hb: now }); A.presT.t0 = now; }
  }
  function sairLocal() {
    A.unsub.forEach(f => { try { f(); } catch (e) { } }); A.unsub = [];
    if (A.host) { A.host.stop(); A.host = null; }
    A.code = null; A.room = null; A.phase = null; A.solo = false;
    history.replaceState(null, '', location.pathname + (LOCAL_TEST ? '?local' : ''));
    telaInicio();
  }
  async function sairSala() {
    const r = A.room;
    if (r && !A.solo) {
      const ign = () => { };
      if (r.meta.phase === 'lobby') {
        const resto = humanos(r).filter(u => u !== A.uid);
        if (!resto.length) { A.net.remove(R()).catch(ign); A.net.remove('lobby/' + A.code).catch(ign); }
        else {
          A.net.remove(R('players/' + A.uid)).catch(ign); A.net.remove(R('presence/' + A.uid)).catch(ign);
          if (r.meta.host === A.uid) A.net.update(R('meta'), { host: resto[0], hb: A.net.now() }).catch(ign);
        }
      } else A.net.remove(R('presence/' + A.uid)).catch(ign);
    }
    sairLocal();
  }
  function addBot() {
    const r = A.room; const ps = players(r);
    if (Object.keys(ps).length >= r.meta.max) return toast('A sala está cheia.');
    const usadosN = new Set(Object.values(ps).map(p => p.name));
    const n = BOT_NOMES.find(x => !usadosN.has(x)) || 'Bot';
    const usadas = new Set(Object.values(ps).map(p => p.cor)); let c = 0; while (usadas.has(c) && c < 7) c++;
    A.net.set(R('players/bot_' + pushKey()), { name: n, bot: true, at: A.net.now(), cor: c });
  }
  function comecarLeilao() {
    const r = A.room; if (!r) return;
    const teams = ordem(r);
    if (teams.length < 2) return toast('São precisos pelo menos 2 jogadores (podes juntar bots).');
    const pool = M.buildPool(teams.length);
    const st = { pool, i: -1, teams: {}, log: ['O leilão começou! Cada equipa tem 100 tugas.'] };
    const lineups = {};
    teams.forEach(u => {
      st.teams[u] = { money: 100, roster: [] };
      const ant = (r.lineups || {})[u];
      lineups[u] = players(r)[u].bot ? M.emptyLineup(M.FORM_LIST[M.hash(u) % M.FORM_LIST.length]) : M.emptyLineup(ant && ant.f);
    });
    if (A.host) { A.host.st = clone(st); A.host.tour = null; A.host.live = null; }
    A.net.update(R(), { 'meta/phase': 'leilao', state: st, lineups, tour: null, live: null, ready: null });
    if (!A.solo) A.net.remove('lobby/' + A.code);
  }
  function novaPartida() {
    if (A.host) { A.host.st = null; A.host.tour = null; A.host.live = null; }
    A.net.update(R(), { 'meta/phase': 'lobby', state: null, tour: null, live: null, ready: null });
    if (A.solo) setTimeout(comecarLeilao, 300);
  }
  // ações do jogador
  function licitar(v) {
    const l = A.room && A.room.state && A.room.state.lot; if (!l) return;
    A.net.push(R('intents'), { u: A.uid, k: 'bid', v: Math.floor(v), n: l.n });
  }
  function passar() {
    const l = A.room && A.room.state && A.room.state.lot; if (!l) return;
    A.net.push(R('intents'), { u: A.uid, k: 'pass', n: l.n });
  }
  function gravarOnze(lu) {
    A.room.lineups = A.room.lineups || {}; A.room.lineups[A.uid] = lu;
    A.net.set(R('lineups/' + A.uid), lu);
    pedirRender();
  }
  function enviarChat(txt) {
    txt = String(txt || '').trim().slice(0, 200); if (!txt) return;
    A.net.push(R('chat'), { u: A.uid, name: A.nome, text: txt, t: A.net.now() });
  }

  // ───────────── render ─────────────
  let rq = false;
  function pedirRender() { if (rq) return; rq = true; requestAnimationFrame(() => { rq = false; render(); }); }
  function render() {
    const r = A.room; if (!r || !r.meta) return;
    const ph = r.meta.phase;
    if (ph !== A.phase) {
      A.phase = ph; A.swap = null; A.sel = null;
      ({ lobby: telaSala, leilao: telaLeilao, ajustes: telaAjustes, jogos: telaJogos, fim: telaFim }[ph] || telaSala)();
    }
    if (A.tela && A.tela.update) A.tela.update(r);
  }
  const app = () => $('#app');
  function topo(extra) {
    return el('div', { class: 'topo' },
      el('img', { class: 'nota-mini', src: 'nota-100-tugas.svg', alt: '100 Tugas' }),
      el('div', { class: 'marca' }, el('b', null, '100'), ' TUGAS'),
      el('div', { class: 'dir' }, extra || null));
  }

  // ── ecrã inicial ──
  function telaInicio() {
    A.tela = null; A.phase = null;
    const root = app(); root.textContent = '';
    const cod0 = (URLP.get('sala') || '').toUpperCase();
    const inNome = el('input', { type: 'text', maxlength: 16, placeholder: 'ex.: Roberto', value: A.nome });
    inNome.addEventListener('input', () => { A.nome = inNome.value.trim(); store.set('tugas_nome', A.nome); });
    const inCod = el('input', { type: 'text', class: 'cod', maxlength: 5, placeholder: 'CÓDIGO', value: cod0 });
    const precisaNome = () => { if (!A.nome) { toast('Escreve primeiro o teu nome.'); inNome.focus(); return true; } return false; };
    const salas = el('div', { class: 'salas' }, el('div', { class: 'vazio-txt' }, ONLINE_OK ? 'A procurar salas…' : 'Liga o modo online para veres salas abertas.'));
    const form = el('div');
    const mostrarForm = solo => { form.textContent = ''; form.append(formSala(solo, opts => { if (precisaNome()) return; criarSala(opts, solo); })); form.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); };
    root.append(
      topo(),
      el('div', { class: 'hero' },
        el('img', { src: 'nota-100-tugas.svg', alt: 'Nota de 100 Tugas' }),
        el('p', null, 'Leilão de futebol. Cada equipa começa com 100 tugas, licita ao vivo pelos melhores jogadores da Europa e monta o seu onze. No fim, a bola decide.')),
      el('div', { class: 'home' },
        el('div', { class: 'card' },
          !ONLINE_OK ? el('div', { class: 'banner' }, 'O modo online ainda não está ligado. Segue o LEIAME para ligares a base de dados gratuita. Entretanto podes jogar contra bots.') : null,
          el('div', null, el('label', { class: 'lb' }, 'O teu nome'), inNome),
          el('div', { class: 'row' },
            el('button', { class: 'btn pri grow', disabled: !ONLINE_OK, onclick: () => { if (!precisaNome()) mostrarForm(false); } }, 'Criar sala'),
            el('button', { class: 'btn ouro grow', onclick: () => { if (!precisaNome()) mostrarForm(true); } }, 'Jogar contra bots')),
          el('div', null, el('label', { class: 'lb' }, 'Entrar numa sala'),
            el('div', { class: 'row' }, inCod, el('button', { class: 'btn', disabled: !ONLINE_OK, onclick: () => { if (!precisaNome()) entrarSala(inCod.value); } }, 'Entrar'))),
          form),
        el('div', { class: 'col' },
          el('div', { class: 'card' }, el('h3', null, 'Salas abertas'), salas),
          el('div', { class: 'card regras' }, el('h3', null, 'Como se joga'),
            el('ol', { html: '<li>Escolhe a tática. Podes mudá-la sempre que quiseres.</li><li>Aparece um jogador: tens 10 segundos para licitar. Cada lance põe o relógio nos 3 segundos.</li><li>Quem der mais leva-o e tem 5 segundos para o pôr no onze.</li><li>Tens 100 tugas para 11 jogadores. Guarda pelo menos 1 tuga por cada lugar que te falte.</li><li>No fim há 30 segundos para acertar o onze, e depois os jogos são simulados com as táticas de cada um.</li>' }))))
    );
    if (cod0 && ONLINE_OK) setTimeout(() => { if (A.nome) entrarSala(cod0); else { toast('Escreve o teu nome e carrega em Entrar.'); inNome.focus(); } }, 50);
    if (ONLINE_OK) {
      getOnline().then(net => {
        if (A.code) return;
        const un = net.on('lobby', v => {
          if (A.code) { un(); return; }
          const now = net.now();
          const lst = Object.entries(v || {}).filter(([, s]) => s && now - s.t < 90000 && s.n < s.max).sort((a, b) => b[1].t - a[1].t);
          salas.textContent = '';
          if (!lst.length) salas.append(el('div', { class: 'vazio-txt' }, 'Ainda não há salas abertas. Cria uma e partilha o link!'));
          for (const [code, s] of lst) salas.append(el('div', { class: 'sala-item' },
            el('div', { class: 'grow' }, el('div', { class: 'nm' }, s.name), el('div', { class: 'small mut' }, `${s.host} · ${s.n}/${s.max} jogadores · ${s.mode === 'taca' ? 'Eliminatórias' : 'Campeonato'}`)),
            el('button', { class: 'btn peq pri', onclick: () => { if (!precisaNome()) entrarSala(code); } }, 'Entrar')));
          Object.entries(v || {}).forEach(([code, s]) => { if (s && now - s.t > 300000) net.remove('lobby/' + code); });
        });
      }).catch(e => { salas.textContent = ''; salas.append(el('div', { class: 'vazio-txt' }, erroFirebase(e))); });
    }
  }
  function seg(opts, val, on) {
    const box = el('div', { class: 'seg' });
    const draw = v => { box.textContent = ''; opts.forEach(([k, t]) => box.append(el('button', { class: k === v ? 'on' : '', type: 'button', onclick: () => { on(k); draw(k); } }, t))); };
    draw(val); return box;
  }
  function formSala(solo, go) {
    const o = { name: '', pub: true, max: 4, mode: 'liga', secs: 45, bots: 3 };
    const nm = el('input', { type: 'text', maxlength: 28, placeholder: `Sala de ${A.nome || '…'}` });
    nm.addEventListener('input', () => { o.name = nm.value.trim(); });
    const sel = (vals, v, on, fmt) => { const s = el('select', { onchange: () => on(+s.value) }, vals.map(x => el('option', { value: x }, fmt(x)))); s.value = v; return s; };
    return el('div', { class: 'card', style: 'background:#0a1d14;margin-top:4px' },
      el('h3', null, solo ? 'Jogo contra bots' : 'Nova sala'),
      el('div', { class: 'form' },
        solo ? null : el('div', null, el('label', { class: 'lb' }, 'Nome da sala'), nm),
        solo ? null : el('div', null, el('label', { class: 'lb' }, 'Visibilidade'), seg([[true, 'Pública'], [false, 'Privada']], true, v => { o.pub = v; })),
        solo ? el('div', null, el('label', { class: 'lb' }, 'Número de bots'), sel([1, 2, 3, 4, 5, 6, 7], 3, v => { o.bots = v; }, x => `${x} bot${x > 1 ? 's' : ''}`))
          : el('div', null, el('label', { class: 'lb' }, 'Máximo de equipas'), sel([2, 3, 4, 5, 6, 7, 8], 4, v => { o.max = v; }, x => `${x} equipas`)),
        el('div', null, el('label', { class: 'lb' }, 'Formato'), seg([['liga', 'Campeonato'], ['taca', 'Eliminatórias']], 'liga', v => { o.mode = v; })),
        el('div', null, el('label', { class: 'lb' }, 'Duração de cada jogo'), sel([30, 45, 60, 90], 45, v => { o.secs = v; }, x => `${x} segundos`))),
      el('div', { class: 'small mut', style: 'margin:8px 0' }, 'Cada equipa tem 100 tugas e 11 lugares. No leilão aparecem 22 jogadores por equipa (pelo menos 2 por posição).'),
      el('button', { class: 'btn pri', style: 'width:100%', onclick: () => { if (solo) o.max = o.bots + 1; go(o); } }, solo ? 'Começar o leilão' : 'Criar e entrar na sala'));
  }

  // ── chat ──
  function chatBox() {
    const msgs = el('div', { class: 'msgs' });
    const inp = el('input', { type: 'text', maxlength: 200, placeholder: 'Escreve uma mensagem…', class: 'grow' });
    const send = () => { enviarChat(inp.value); inp.value = ''; };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    const box = el('div', { class: 'chat' }, msgs, el('div', { class: 'row' }, inp, el('button', { class: 'btn peq', onclick: send }, 'Enviar')));
    let last = '';
    box.update = r => {
      const lst = Object.values(r.chat || {}).filter(Boolean).sort((a, b) => a.t - b.t).slice(-60);
      const sig = lst.length + ':' + (lst.length ? lst[lst.length - 1].t : 0);
      if (sig === last) return; last = sig;
      const fim = msgs.scrollTop + msgs.clientHeight >= msgs.scrollHeight - 30;
      msgs.textContent = '';
      if (!lst.length) msgs.append(el('div', { class: 'm sis' }, 'Ainda não há mensagens.'));
      for (const m of lst) msgs.append(el('div', { class: 'm' }, el('b', { style: `color:${cor(r, m.u)}` }, String(m.name || '?').slice(0, 20) + ':'), String(m.text || '')));
      if (fim) msgs.scrollTop = msgs.scrollHeight;
    };
    return box;
  }

  // ── sala (lobby) ──
  function telaSala() {
    const root = app(); root.textContent = '';
    const link = location.origin + location.pathname + '?sala=' + A.code + (LOCAL_TEST ? '&local' : '');
    const lug = el('div', { class: 'lugares' });
    const ctrl = el('div', { class: 'row' });
    const info = el('div', { class: 'small mut' });
    const titulo = el('h2');
    const chat = chatBox();
    const partilhar = () => { if (navigator.share) navigator.share({ title: '100 Tugas', text: `Entra na minha sala do 100 Tugas! Código ${A.code}`, url: link }).catch(() => { }); else copiar(link); };
    root.append(topo(el('button', { class: 'btn peq verm', onclick: sairSala }, 'Sair')),
      el('div', { class: 'lobby' },
        el('div', { class: 'card col' },
          titulo,
          el('div', { class: 'row' }, el('div', null, el('div', { class: 'lb' }, 'Código da sala'), el('div', { class: 'codigo-grande' }, A.code)),
            el('div', { class: 'row', style: 'margin-left:auto' }, el('button', { class: 'btn peq', onclick: () => copiar(link) }, 'Copiar link'), el('button', { class: 'btn peq ouro', onclick: partilhar }, 'Partilhar'))),
          info, lug, ctrl),
        el('div', { class: 'card' }, el('h3', null, 'Chat'), chat)));
    A.tela = {
      update(r) {
        titulo.textContent = r.meta.name;
        info.textContent = `${r.meta.mode === 'taca' ? 'Eliminatórias' : 'Campeonato'} · jogos de ${r.meta.secs} s · ${r.meta.pub ? 'sala pública' : 'sala privada'} · máximo ${r.meta.max} equipas`;
        const us = ordem(r);
        lug.textContent = '';
        us.forEach(u => {
          const p = players(r)[u];
          lug.append(el('div', { class: 'lugar' }, el('span', { class: 'dot', style: `background:${cor(r, u)}` }),
            el('div', { class: 'grow' }, el('div', { style: 'font-weight:700' }, nome(r, u)), el('div', { class: 'tiny mut' }, u === r.meta.host ? 'anfitrião' : p.bot ? 'bot' : online(r, u) ? 'ligado' : 'desligado')),
            souHost() && p.bot ? el('button', { class: 'x', title: 'Tirar bot', onclick: () => A.net.remove(R('players/' + u)) }, '✕') : null));
        });
        for (let i = us.length; i < r.meta.max; i++) lug.append(el('div', { class: 'lugar livre' }, 'Lugar livre'));
        ctrl.textContent = '';
        if (souHost()) {
          ctrl.append(el('button', { class: 'btn', disabled: us.length >= r.meta.max, onclick: addBot }, '+ Juntar bot'),
            el('button', { class: 'btn pri grow', disabled: us.length < 2, onclick: comecarLeilao }, us.length < 2 ? 'À espera de jogadores…' : `Começar o leilão (${us.length} equipas)`));
        } else ctrl.append(el('div', { class: 'mut' }, `À espera que ${nome(r, r.meta.host)} comece o leilão…`));
        chat.update(r);
      }
    };
  }

  // ── componente: campo com o onze ──
  function campoOnze(opts) {
    const wrap = el('div', { class: 'campo-wrap' });
    const ctl = el('div', { class: 'row', style: 'margin-bottom:8px' });
    const fsel = el('select', null, M.FORM_LIST.map(f => el('option', { value: f }, f)));
    const msel = el('select', { class: 'grow' }, M.MENT_LIST.map(k => el('option', { value: k }, M.MENT[k].n)));
    const mdesc = el('div', { class: 'tiny mut', style: 'margin:-2px 0 6px' });
    const res = el('div', { class: 'resumo' });
    const aviso = el('div');
    const campo = el('div', { class: 'campo' });
    [['left:4%;right:4%;top:50%;height:0;border-width:2px 0 0 0'], ['left:50%;top:50%;width:22%;aspect-ratio:1;transform:translate(-50%,-50%);border-radius:50%'],
     ['left:22%;right:22%;top:0;height:15%;border-top:0'], ['left:22%;right:22%;bottom:0;height:15%;border-bottom:0'],
     ['left:37%;right:37%;top:0;height:6%;border-top:0'], ['left:37%;right:37%;bottom:0;height:6%;border-bottom:0']].forEach(([s]) => campo.append(el('div', { class: 'ln', style: s })));
    const toks = el('div', { style: 'position:absolute;inset:0' });
    campo.append(toks);
    if (opts.editavel) {
      ctl.append(el('label', { class: 'lb', style: 'margin:0' }, 'Tática'), fsel, msel);
      fsel.addEventListener('change', () => { const lu = opts.get(); gravarOnze(M.reformar(lu, fsel.value)); A.swap = null; });
      msel.addEventListener('change', () => { const lu = opts.get(); lu.m = msel.value; gravarOnze(lu); });
      wrap.append(ctl, mdesc);
    }
    wrap.append(aviso, res, campo);
    wrap.update = (lu, placing) => {
      if (opts.editavel) { if (document.activeElement !== fsel) fsel.value = lu.f; if (document.activeElement !== msel) msel.value = lu.m; mdesc.textContent = M.MENT[lu.m].d; }
      const rs = M.resumo(lu);
      res.textContent = '';
      [['MÉD', rs.med], ['ATA', rs.ata], ['MEI', rs.mei], ['DEF', rs.def], ['GR', rs.gr]].forEach(([k, v]) => res.append(el('div', null, el('b', null, v), el('span', null, k))));
      aviso.textContent = '';
      const gi = M.FORM[lu.f].findIndex(x => x.p === 'GR'), gp = M.BYID[M.slotsOf(lu)[gi]];
      if (opts.editavel && !placing && gp && gp.pos !== 'GR') aviso.append(el('div', { class: 'colocar', style: 'border-color:var(--verm);background:#2a1212' }, `⚠️ ${gp.n} não é guarda-redes! Compra um ou troca-o de lugar.`));
      if (placing) aviso.append(el('div', { class: 'colocar' }, `Toca no lugar onde queres pôr ${M.BYID[placing].n}`));
      else if (opts.editavel && A.swap != null) aviso.append(el('div', { class: 'colocar', style: 'border-color:var(--verde);background:#0d2a1d' }, 'Agora toca noutro lugar para trocar.'));
      toks.textContent = '';
      const F = M.FORM[lu.f], s = M.slotsOf(lu);
      F.forEach((slot, i) => {
        const p = M.BYID[s[i]];
        const f = p ? M.fit(p.pos, slot.p) : 0;
        const fc = !p ? '' : f >= .99 ? 'f1' : f >= .9 ? 'f2' : f >= .8 ? 'f3' : 'f4';
        const bola = el('div', { class: 'bola' });
        let prev = '';
        if (p) { const fo = M.foto(p); if (fo && /^https:\/\//.test(fo)) bola.append(el('img', { src: fo, alt: '' }), el('div', { class: 'ef' }, M.eff(p, slot.p))); else bola.append(M.eff(p, slot.p)); }
        else if (placing) { const np = M.BYID[placing], nf = M.fit(np.pos, slot.p); prev = nf >= .99 ? 'f1' : nf >= .9 ? 'f2' : nf >= .8 ? 'f3' : 'f4'; bola.append(M.eff(np, slot.p)); }
        else bola.append(slot.p);
        const cls = ['tok', p ? fc : 'vazio', A.swap === i && opts.editavel && !placing ? 'sel' : '', placing && !p ? 'alvo ' + prev : ''].join(' ');
        const t = el('div', { class: cls, style: `left:${slot.x}%;top:${100 - slot.y}%`, onclick: () => opts.tap && opts.tap(i, placing) },
          bola, p ? el('div', { class: 'nm' }, curto(p.n)) : null, el('div', { class: 'ps' }, p ? (p.pos === slot.p ? slot.p : `${p.pos}→${slot.p}`) : ''));
        toks.append(t);
      });
    };
    return wrap;
  }
  function tapOnze(i, placing) {
    const r = A.room;
    const lu = placing ? onzeSem(r, A.uid, placing) : lineupDe(r, A.uid);
    if (placing) {
      const s = lu.s.map(x => x === placing ? '' : x);
      const antigo = s[i];
      s[i] = placing;
      const nl = { f: lu.f, m: lu.m, s };
      if (antigo) { const b = M.bestSlot(nl, antigo); if (b.i >= 0) nl.s[b.i] = antigo; }
      gravarOnze(nl); return;
    }
    if (A.swap == null) { if (lu.s[i]) A.swap = i; pedirRender(); A.tela && A.tela.update && A.tela.update(r); return; }
    if (A.swap === i) { A.swap = null; A.tela.update(r); return; }
    const s = lu.s.slice(); [s[A.swap], s[i]] = [s[i], s[A.swap]];
    A.swap = null;
    gravarOnze({ f: lu.f, m: lu.m, s });
  }
  function verOnze(r, u) {
    const c = campoOnze({ editavel: false });
    const ov = el('div', { class: 'overlay', onclick: e => { if (e.target === ov) ov.remove(); } },
      el('div', { class: 'card' }, el('div', { class: 'row', style: 'margin-bottom:8px' }, el('span', { class: 'dot', style: `background:${cor(r, u)}` }), el('h2', { style: 'margin:0' }, nome(r, u)), el('button', { class: 'btn peq', style: 'margin-left:auto', onclick: () => ov.remove() }, 'Fechar')),
        el('div', { class: 'small mut', style: 'margin-bottom:6px' }, `${lineupDe(r, u).f} · ${M.MENT[lineupDe(r, u).m].n} · ${equipa(r, u).money} tugas`), c));
    document.body.append(ov);
    c.update(lineupDe(r, u));
  }

  // ── leilão ──
  function telaLeilao() {
    const root = app(); root.textContent = '';
    const grid = el('div', { class: 'leilao', 'data-tab': A.tab });
    const tabs = el('div', { class: 'tabs' });
    const desenharTabs = () => { tabs.textContent = '';[['onze', 'O meu onze'], ['equipas', 'Equipas'], ['chat', 'Chat'], ['registo', 'Registo']].forEach(([k, t]) => tabs.append(el('button', { class: A.tab === k ? 'on' : '', onclick: () => { A.tab = k; grid.dataset.tab = k; desenharTabs(); } }, t))); };
    desenharTabs();
    // painel do lote
    const lTopo = el('div', { class: 'lote-topo' });
    const cartaBox = el('div');
    const preco = el('div', { class: 'preco' });
    const bar = el('div', { class: 'bar' }); const timer = el('div', { class: 'timer' }, bar); const ttxt = el('div', { class: 'timer-txt' });
    const bts = el('div', { class: 'lances' });
    const inC = el('input', { type: 'number', min: 1, placeholder: 'valor' });
    const custom = el('div', { class: 'lance-custom' }, inC, el('button', { class: 'btn grow', onclick: () => { const v = +inC.value; if (v > 0) { licitar(v); inC.value = ''; } } }, 'Licitar este valor'));
    const linfo = el('div', { class: 'lote-info' });
    const estado = el('div', { class: 'estado-lote hidden' });
    const painel = el('div', { class: 'card painel-lote' }, lTopo, cartaBox, preco, timer, ttxt, bts, custom, linfo, estado);
    const registo = el('div', { class: 'registo' });
    const eqs = el('div', { class: 'equipas' });
    const onze = campoOnze({ editavel: true, get: () => lineupDe(A.room, A.uid), tap: tapOnze });
    const meu = el('div', { class: 'row small', style: 'margin-bottom:6px' });
    const chat = chatBox();
    grid.append(
      el('div', { class: 'col' }, painel, el('div', { class: 'card pn pn-registo' }, el('h3', null, 'Registo'), registo)),
      el('div', { class: 'card pn pn-onze' }, el('h3', null, 'O meu onze'), meu, onze),
      el('div', { class: 'col' }, el('div', { class: 'card pn pn-equipas' }, el('h3', null, 'Equipas'), eqs), el('div', { class: 'card pn pn-chat' }, el('h3', null, 'Chat'), chat)));
    root.append(topo(el('button', { class: 'btn peq verm', onclick: () => { if (confirm('Sair do jogo? A tua equipa passa a ser controlada por um bot.')) sairSala(); } }, 'Sair')), tabs, grid);
    let pidMostrado = null, raf = 0;
    const animarTimer = () => {
      const r = A.room; const l = r && r.state && r.state.lot;
      if (!l || A.phase !== 'leilao') return;
      const restam = Math.max(0, l.ends - A.net.now());
      const total = l.st === 'bid' ? (l.price > 0 ? T_LANCE : T_INICIAL) : l.st === 'place' ? T_COLOCAR : 1000;
      bar.style.width = Math.min(100, 100 * restam / total) + '%';
      timer.classList.toggle('urg', restam < 1500);
      ttxt.textContent = l.st === 'bid' ? `${(restam / 1000).toFixed(1)} s` : l.st === 'place' ? `A colocar no onze… ${(restam / 1000).toFixed(1)} s` : '';
      raf = requestAnimationFrame(animarTimer);
    };
    A.tela = {
      update(r) {
        const st = r.state || {}; const l = st.lot; const eu = equipa(r, A.uid); const rs = roster(r, A.uid);
        const mx = M.maxBid({ money: eu.money, roster: rs });
        meu.textContent = '';
        meu.append(el('span', { class: 'badge' }, el('span', { class: 't' }, eu.money), ' tugas'), el('span', { class: 'badge' }, `${rs.length}/11 jogadores`), el('span', { class: 'badge' }, `licitas até `, el('span', { class: 't' }, mx)));
        // equipas
        eqs.textContent = '';
        ordem(r).forEach(u => {
          const t = equipa(r, u), n = roster(r, u).length;
          let stt = '';
          if (l && l.st === 'bid') { if (l.lead === u) stt = 'lidera'; else if (l.passed && l.passed[u]) stt = 'passou'; else if (n >= 11) stt = 'completo'; }
          eqs.append(el('div', { class: 'eq' + (u === A.uid ? ' eu' : '') + (l && l.lead === u && l.st === 'bid' ? ' lider' : ''), onclick: () => verOnze(r, u) },
            el('span', { class: 'dot', style: `background:${cor(r, u)}` }), el('span', { class: 'nm' }, nome(r, u) + (online(r, u) ? '' : ' (bot)')),
            stt ? el('span', { class: 'st' }, stt) : null, el('span', { class: 'small mut' }, `${n}/11`), el('span', { class: 't' }, t.money)));
        });
        registo.textContent = '';
        (st.log || []).forEach(x => registo.append(el('div', null, x)));
        chat.update(r);
        // lote
        const placing = l && l.st === 'place' && l.lead === A.uid ? l.pid : null;
        onze.update(placing ? onzeSem(r, A.uid, placing) : lineupDe(r, A.uid), placing);
        if (placing && A.tab !== 'onze' && window.innerWidth <= 980) { A.tab = 'onze'; grid.dataset.tab = 'onze'; desenharTabs(); }
        if (placing && A.placingVisto !== placing) { A.placingVisto = placing; if (window.innerWidth <= 980) setTimeout(() => onze.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30); }
        if (!l) { lTopo.textContent = ''; cartaBox.textContent = ''; preco.textContent = ''; bts.textContent = ''; linfo.textContent = 'A preparar o próximo jogador…'; return; }
        const p = M.BYID[l.pid];
        lTopo.textContent = '';
        lTopo.append(el('span', { class: 'badge' }, `Jogador ${l.n} de ${st.pool.length}`), el('span', { class: 'badge' }, M.POS_NOME[p.pos]));
        if (pidMostrado !== l.pid) { pidMostrado = l.pid; cartaBox.textContent = ''; cartaBox.append(carta(p)); }
        preco.textContent = '';
        if (l.lead) preco.append(el('span', { class: 'v' }, l.price), el('span', null, 'tugas'), el('span', { class: 'lid', style: `color:${cor(r, l.lead)}` }, '· ' + nome(r, l.lead)));
        else preco.append(el('span', { class: 'v', style: 'color:var(--mut)' }, '—'), el('span', { class: 'mut' }, 'sem lances · mínimo 1 tuga'));
        const need = l.price > 0 ? l.price + 1 : 1;
        const passei = l.passed && l.passed[A.uid];
        const pode = l.st === 'bid' && l.lead !== A.uid && !passei && rs.length < 11 && mx >= need;
        bts.textContent = '';
        [1, 2, 5].forEach(inc => { const v = (l.price || 0) + inc; bts.append(el('button', { class: 'btn pri', disabled: !pode || v > mx, onclick: () => licitar(v) }, `${v}`)); });
        bts.append(el('button', { class: 'btn verm', disabled: !(l.st === 'bid' && l.lead !== A.uid && !passei), onclick: passar }, 'Passar'));
        custom.classList.toggle('hidden', !pode);
        linfo.textContent = rs.length >= 11 ? 'O teu onze está completo. Agora é ver os outros a licitar.' :
          passei ? 'Passaste este jogador.' : l.lead === A.uid ? 'Estás a ganhar! Espera que o tempo acabe.' : mx < need ? 'Não tens tugas suficientes para este lance.' : `Podes licitar até ${mx} tugas.`;
        estado.classList.toggle('hidden', !(l.st === 'place' || l.st === 'ok' || l.st === 'none'));
        estado.textContent = '';
        if (l.st === 'none') estado.append(el('div', { class: 'big' }, 'Ninguém licitou'), el('div', { class: 'mut' }, `${p.n} sai do leilão.`));
        else if (l.st === 'place' || l.st === 'ok') {
          estado.append(el('div', { class: 'big', style: 'color:var(--ouro)' }, 'VENDIDO!'), el('div', null, `${p.n} vai para `, el('b', { style: `color:${cor(r, l.lead)}` }, nome(r, l.lead)), ` por ${l.price} tugas`));
          if (l.st === 'place' && l.lead === A.uid) estado.append(el('div', { class: 'colocar' }, 'Põe-no no teu onze! (5 segundos)'));
          else if (l.st === 'place') estado.append(el('div', { class: 'mut small' }, `À espera que ${nome(r, l.lead)} o ponha no onze…`));
        }
        if (l.st === 'place' && l.lead === A.uid) estado.classList.add('hidden');
        cancelAnimationFrame(raf); animarTimer();
      }
    };
  }

  // ── ajustes ──
  function telaAjustes() {
    const root = app(); root.textContent = '';
    const tmp = el('div', { class: 'timer-txt', style: 'font-size:18px' });
    const onze = campoOnze({ editavel: true, get: () => lineupDe(A.room, A.uid), tap: tapOnze });
    const outras = el('div', { class: 'equipas' });
    const pronto = el('button', { class: 'btn pri', style: 'width:100%;margin-top:10px', onclick: () => A.net.set(R('ready/' + A.uid), true) }, 'Estou pronto');
    root.append(topo(),
      el('div', { class: 'jogos' },
        el('div', { class: 'card' }, el('h2', null, 'Acerta o teu onze'), el('div', { class: 'small mut', style: 'margin-bottom:8px' }, 'Toca num jogador e depois noutro lugar para trocar. Muda a tática e a mentalidade à vontade (também dá durante os jogos).'), tmp, onze, pronto),
        el('div', { class: 'card' }, el('h3', null, 'Adversários'), outras)));
    let iv = setInterval(() => { const r = A.room; if (!r || A.phase !== 'ajustes') return clearInterval(iv); tmp.textContent = `Os jogos começam em ${Math.max(0, Math.ceil((r.meta.adj - A.net.now()) / 1000))} s`; }, 200);
    A.tela = {
      update(r) {
        onze.update(lineupDe(r, A.uid));
        const ok = r.ready && r.ready[A.uid];
        pronto.disabled = !!ok; pronto.textContent = ok ? 'Pronto! À espera dos outros…' : 'Estou pronto';
        outras.textContent = '';
        ordem(r).forEach(u => {
          const lu = lineupDe(r, u), rs = M.resumo(lu);
          outras.append(el('div', { class: 'eq' + (u === A.uid ? ' eu' : ''), onclick: () => verOnze(r, u) }, el('span', { class: 'dot', style: `background:${cor(r, u)}` }),
            el('span', { class: 'nm' }, nome(r, u)), el('span', { class: 'small mut' }, `${lu.f} · ${M.MENT[lu.m].n}`),
            el('span', { class: 'badge' }, `MÉD ${rs.med}`), (r.ready && r.ready[u]) || players(r)[u].bot ? el('span', { class: 'st' }, '✓') : null));
        });
      }
    };
  }

  // ── jogos (campo 2D) ──
  const Anim = { cv: null, ctx: null, P: {}, ball: { x: .5, y: .5 }, carrier: null, cT: 0, shot: null, flash: null, evId: null, key: null };
  function corKit(r, u, outra) {
    const c = cor(r, u);
    if (outra && outra === c) return '#f2f2f2';
    return c;
  }
  function desenharCampo(ctx, W, H) {
    ctx.fillStyle = '#1a7139'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++) { if (i % 2) { ctx.fillStyle = '#1c7a3e'; ctx.fillRect(i * W / 12, 0, W / 12, H); } }
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = Math.max(1.5, W / 400);
    const m = W * .03, fw = W - 2 * m, fh = H - 2 * m;
    ctx.strokeRect(m, m, fw, fh);
    ctx.beginPath(); ctx.moveTo(W / 2, m); ctx.lineTo(W / 2, H - m); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, fh * .15, 0, Math.PI * 2); ctx.stroke();
    const bw = fw * .15, bh = fh * .55, sw = fw * .055, sh = fh * .27;
    ctx.strokeRect(m, (H - bh) / 2, bw, bh); ctx.strokeRect(W - m - bw, (H - bh) / 2, bw, bh);
    ctx.strokeRect(m, (H - sh) / 2, sw, sh); ctx.strokeRect(W - m - sw, (H - sh) / 2, sw, sh);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.fillRect(m - W * .012, H / 2 - fh * .07, W * .012, fh * .14); ctx.fillRect(W - m, H / 2 - fh * .07, W * .012, fh * .14);
  }
  function alvoJogadores(r, m) {
    // devolve posições-alvo (0-1) para os 22
    const out = [];
    const t = performance.now() / 1000;
    [[m.h, 0], [m.a, 1]].forEach(([u, side]) => {
      const lu = lineupDe(r, u); const F = M.FORM[lu.f]; const mm = M.MENT[lu.m] || M.MENT.equilibrada;
      const temBola = m.poss === side;
      const bx = side === 0 ? m.bx : 1 - m.bx; // profundidade da bola na perspetiva desta equipa
      F.forEach((slot, i) => {
        let d;
        if (slot.p === 'GR') d = .045 + Math.max(0, bx - .5) * .05;
        else {
          d = .07 + slot.y / 100 * .48 + (bx - .45) * .38 + (temBola ? .07 : -.03) + mm.line * .04;
          d = M.clamp(d, .08, .93);
        }
        let lat = slot.x / 100; const by = side === 0 ? m.by : 1 - m.by;
        lat = lat + (by - lat) * (slot.p === 'GR' ? .1 : .18);
        lat = .08 + lat * .84 + Math.sin(t * 1.3 + i * 1.7 + side) * .008;
        d += Math.cos(t * 1.1 + i * 2.3 + side * 3) * .006;
        const x = side === 0 ? d : 1 - d, y = side === 0 ? lat : 1 - lat;
        out.push({ k: u + ':' + i, x, y, side, gr: slot.p === 'GR' });
      });
    });
    return out;
  }
  function frameJogo() {
    requestAnimationFrame(frameJogo);
    const r = A.room; const cv = Anim.cv;
    if (!cv || !cv.isConnected || !r || !r.live || !(r.live.m || []).length) return;
    const lv = r.live; const idx = Math.min(A.sel || 0, lv.m.length - 1); const m = lv.m[idx];
    const dpr = window.devicePixelRatio || 1; const W = cv.clientWidth * dpr, H = Math.round(W * .6);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const ctx = Anim.ctx; desenharCampo(ctx, W, H);
    const mg = W * .03, fx = x => mg + x * (W - 2 * mg), fy = y => mg + y * (H - 2 * mg);
    const key = m.h + '|' + m.a + '|' + lv.r;
    if (Anim.key !== key) { Anim.key = key; Anim.P = {}; Anim.ball = { x: .5, y: .5 }; Anim.evId = m.ev ? m.ev.id : null; Anim.shot = null; }
    const alvo = alvoJogadores(r, m);
    const cH = corKit(r, m.h), cA = corKit(r, m.a, cH);
    const now = performance.now();
    alvo.forEach(a => { const p = Anim.P[a.k] || (Anim.P[a.k] = { x: a.x, y: a.y }); p.x += (a.x - p.x) * .06; p.y += (a.y - p.y) * .06; p.side = a.side; p.gr = a.gr; });
    // evento novo (remate / golo)
    if (m.ev && m.ev.id !== Anim.evId) {
      Anim.evId = m.ev.id;
      const atac = m.ev.t; const gx = atac === 0 ? 1.005 : -.005;
      let ty = .5 + (rnd() - .5) * .1, tx = gx;
      if (m.ev.k === 'fora') ty = rnd() < .5 ? .36 : .64;
      if (m.ev.k === 'defesa') tx = atac === 0 ? .96 : .04;
      if (m.ev.k === 'poste') ty = rnd() < .5 ? .455 : .545;
      Anim.shot = { x0: Anim.ball.x, y0: Anim.ball.y, x1: tx, y1: ty, t0: now, dur: 650, k: m.ev.k };
      if (m.ev.k === 'golo') Anim.flash = { t0: now + 500, txt: 'GOLO!', c: atac === 0 ? cH : cA };
    }
    if (Anim.shot) {
      const s = Anim.shot, k = Math.min(1, (now - s.t0) / s.dur), e = 1 - Math.pow(1 - k, 2);
      Anim.ball.x = s.x0 + (s.x1 - s.x0) * e; Anim.ball.y = s.y0 + (s.y1 - s.y0) * e - Math.sin(k * Math.PI) * .03;
      if (now - s.t0 > s.dur + 450) Anim.shot = null;
    } else {
      if (!Anim.carrier || now > Anim.cT) {
        const meus = alvo.filter(a => a.side === m.poss && !a.gr);
        const bxs = m.bx, bys = m.by;
        meus.sort((a, b) => Math.hypot(a.x - bxs, a.y - bys) - Math.hypot(b.x - bxs, b.y - bys));
        const c = meus[Math.floor(rnd() * Math.min(3, meus.length))];
        Anim.carrier = c ? c.k : null; Anim.cT = now + 380 + rnd() * 380;
      }
      const cp = Anim.P[Anim.carrier];
      if (cp) { const off = cp.side === 0 ? .008 : -.008; Anim.ball.x += (cp.x + off - Anim.ball.x) * .12; Anim.ball.y += (cp.y - Anim.ball.y) * .12; }
    }
    // jogadores
    const rad = Math.max(5, W * .0125);
    for (const k in Anim.P) {
      const p = Anim.P[k];
      ctx.beginPath(); ctx.arc(fx(p.x), fy(p.y) + rad * .35, rad, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fill();
      ctx.beginPath(); ctx.arc(fx(p.x), fy(p.y), rad, 0, Math.PI * 2);
      ctx.fillStyle = p.gr ? (p.side === 0 ? '#222' : '#ddd') : (p.side === 0 ? cH : cA); ctx.fill();
      ctx.lineWidth = Math.max(1.2, rad * .25); ctx.strokeStyle = p.gr ? (p.side === 0 ? cH : cA) : 'rgba(255,255,255,.9)'; ctx.stroke();
    }
    // bola
    ctx.beginPath(); ctx.arc(fx(Anim.ball.x), fy(Anim.ball.y) + rad * .3, rad * .55, 0, Math.PI * 2); ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fill();
    ctx.beginPath(); ctx.arc(fx(Anim.ball.x), fy(Anim.ball.y), rad * .5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.stroke();
    // golo!
    if (Anim.flash && now > Anim.flash.t0) {
      const k = (now - Anim.flash.t0) / 1400;
      if (k > 1) Anim.flash = null;
      else { ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H); ctx.font = `900 ${Math.round(H * .22)}px system-ui,Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = H * .012; ctx.strokeStyle = '#000'; ctx.strokeText(Anim.flash.txt, W / 2, H / 2); ctx.fillStyle = Anim.flash.c; ctx.fillText(Anim.flash.txt, W / 2, H / 2); ctx.restore(); }
    }
    if (lv.ph === 'int') { ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, H * .4, W, H * .2); ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(H * .08)}px system-ui,Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('INTERVALO', W / 2, H / 2); }
  }
  let animStarted = false;
  function telaJogos() {
    const root = app(); root.textContent = '';
    const titulo = el('h2', { style: 'margin:0' });
    const placar = el('div', { class: 'placar' });
    const cv = el('canvas', { id: 'cv' });
    const relato = el('div', { class: 'relato' });
    const outros = el('div', { class: 'outros' });
    const tabela = el('div');
    const fsel = el('select', null, M.FORM_LIST.map(f => el('option', { value: f }, f)));
    const msel = el('select', { class: 'grow' }, M.MENT_LIST.map(k => el('option', { value: k }, M.MENT[k].n)));
    const mdesc = el('div', { class: 'tiny mut' });
    const rsBox = el('div', { class: 'resumo' });
    const souEquipa = () => !!(A.room && A.room.state && A.room.state.teams && A.room.state.teams[A.uid]);
    fsel.addEventListener('change', () => gravarOnze(M.reformar(lineupDe(A.room, A.uid), fsel.value)));
    msel.addEventListener('change', () => { const lu = lineupDe(A.room, A.uid); lu.m = msel.value; gravarOnze(lu); });
    const pausa = el('div', { class: 'overlay hidden' });
    root.append(topo(el('button', { class: 'btn peq verm', onclick: () => { if (confirm('Sair do jogo?')) sairSala(); } }, 'Sair')),
      el('div', { class: 'jogos' },
        el('div', { class: 'card' }, el('div', { class: 'row', style: 'margin-bottom:8px' }, titulo), placar, cv, relato),
        el('div', { class: 'col' },
          souEquipa() ? el('div', { class: 'card' }, el('h3', null, 'A tua tática (muda quando quiseres)'), el('div', { class: 'row' }, fsel, msel), mdesc, rsBox,
            el('button', { class: 'btn peq', style: 'width:100%', onclick: () => editarOnzeModal() }, 'Mexer no onze')) : null,
          el('div', { class: 'card' }, el('h3', null, 'Jogos desta ronda'), outros),
          el('div', { class: 'card' }, tabela))), pausa);
    Anim.cv = cv; Anim.ctx = cv.getContext('2d'); Anim.key = null;
    if (!animStarted) { animStarted = true; requestAnimationFrame(frameJogo); }
    A.tela = {
      update(r) {
        const tour = r.tour, lv = r.live; if (!tour || !lv) return;
        titulo.textContent = nomeRonda(tour);
        const ms = lv.m || [];
        if (A.sel == null || A.sel >= ms.length || A.selR !== lv.r) { const i = ms.findIndex(m => m.h === A.uid || m.a === A.uid); A.sel = i >= 0 ? i : 0; A.selR = lv.r; }
        const m = ms[A.sel];
        placar.textContent = '';
        if (m) {
          placar.append(el('div', { class: 'eqn d' }, el('span', null, nome(r, m.h)), el('i', { class: 'dot', style: `background:${cor(r, m.h)}` })),
            el('div', null, el('div', { class: 'res' }, `${m.gh} – ${m.ga}`), el('span', { class: 'min' }, lv.ph === 'int' ? 'Intervalo' : lv.ph === 'fim' ? 'Fim' : `${m.min}'`)),
            el('div', { class: 'eqn' }, el('i', { class: 'dot', style: `background:${corKit(r, m.a, cor(r, m.h))}` }), el('span', null, nome(r, m.a))));
          relato.textContent = '';
          (m.c || []).slice().reverse().forEach(x => relato.append(el('div', null, x)));
          if (!(m.c || []).length) relato.append(el('div', { class: 'mut' }, 'O árbitro apita para o início do jogo…'));
        } else { relato.textContent = 'Esta ronda folgas.'; }
        outros.textContent = '';
        ms.forEach((x, i) => outros.append(el('div', { class: 'jogo-row' + (i === A.sel ? ' on' : ''), onclick: () => { A.sel = i; Anim.key = null; A.tela.update(A.room); } },
          el('span', { class: 'a' }, nome(r, x.h)), el('span', { class: 's' }, `${x.gh}-${x.ga}`), el('span', { class: 'b' }, nome(r, x.a)))));
        const folga = (tour.teams || []).filter(u => !ms.some(x => x.h === u || x.a === u));
        if (folga.length && tour.mode !== 'taca') outros.append(el('div', { class: 'tiny mut' }, 'Folga: ' + folga.map(u => nome(r, u)).join(', ')));
        if (tour.mode === 'taca' && tour.r === 0 && (tour.bye || []).length) outros.append(el('div', { class: 'tiny mut' }, 'Passam diretamente à ronda seguinte: ' + tour.bye.map(u => nome(r, u)).join(', ')));
        tabela.textContent = '';
        tabela.append(tour.mode === 'taca' ? chaveTaca(r, tour) : tabelaLiga(r, tour));
        if (souEquipa()) {
          const lu = lineupDe(r, A.uid);
          if (document.activeElement !== fsel) fsel.value = lu.f;
          if (document.activeElement !== msel) msel.value = lu.m;
          mdesc.textContent = M.MENT[lu.m].d;
          const rs = M.resumo(lu); rsBox.textContent = '';
          [['MÉD', rs.med], ['ATA', rs.ata], ['MEI', rs.mei], ['DEF', rs.def], ['GR', rs.gr]].forEach(([k, v]) => rsBox.append(el('div', null, el('b', null, v), el('span', null, k))));
        }
        // pausa entre rondas
        const emPausa = tour.st === 'pause' || tour.st === 'done';
        pausa.classList.toggle('hidden', !emPausa);
        if (emPausa) {
          pausa.textContent = '';
          const res = (tour.res || {})[tour.r] || [];
          const cardP = el('div', { class: 'card' }, el('h2', null, tour.st === 'done' ? 'Acabou!' : `Resultados · ${nomeRonda(tour)}`),
            el('div', { class: 'outros' }, res.map(x => el('div', { class: 'jogo-row' }, el('span', { class: 'a' }, nome(r, x.h)), el('span', { class: 's' }, `${x.gh}-${x.ga}${x.pen ? ` (${x.pen[0]}-${x.pen[1]} gp)` : ''}`), el('span', { class: 'b' }, nome(r, x.a))))),
            el('div', { style: 'margin-top:12px' }, tour.mode === 'taca' ? chaveTaca(r, tour) : tabelaLiga(r, tour)));
          const pt = el('div', { class: 'timer-txt', style: 'margin-top:10px' });
          cardP.append(pt);
          pausa.append(cardP);
          const tickP = () => { if (!pt.isConnected) return; const s = Math.max(0, Math.ceil((tour.pe - A.net.now()) / 1000)); pt.textContent = tour.st === 'done' ? `Classificação final em ${s} s…` : `Próxima ronda em ${s} s — aproveita para mexer na tática.`; setTimeout(tickP, 250); };
          tickP();
        }
      }
    };
  }
  function editarOnzeModal() {
    const c = campoOnze({ editavel: true, get: () => lineupDe(A.room, A.uid), tap: (i, pl) => { tapOnze(i, pl); c.update(lineupDe(A.room, A.uid)); } });
    const ov = el('div', { class: 'overlay', onclick: e => { if (e.target === ov) fechar(); } },
      el('div', { class: 'card' }, el('div', { class: 'row', style: 'margin-bottom:8px' }, el('h2', { style: 'margin:0' }, 'O meu onze'), el('button', { class: 'btn peq', style: 'margin-left:auto', onclick: () => fechar() }, 'Fechar')), c));
    const fechar = () => { A.swap = null; ov.remove(); };
    document.body.append(ov);
    c.update(lineupDe(A.room, A.uid));
  }
  function tabelaLiga(r, tour) {
    const ord = tabelaOrdenada(tour); const T = tour.table || {};
    return el('div', null, el('h3', null, 'Classificação'),
      el('table', { class: 'tab' }, el('tr', null, ['#', 'Equipa', 'J', 'V', 'E', 'D', 'GM', 'GS', 'P'].map(x => el('th', null, x))),
        ord.map((u, i) => { const t = T[u]; return el('tr', { class: u === A.uid ? 'eu' : '' }, el('td', null, i + 1), el('td', { class: 'n' }, el('span', { class: 'dot', style: `display:inline-block;width:9px;height:9px;margin-right:5px;background:${cor(r, u)}` }), nome(r, u)), [t.j, t.v, t.e, t.d, t.gm, t.gs].map(x => el('td', null, x)), el('td', null, el('b', null, t.p))); })));
  }
  function chaveTaca(r, tour) {
    const box = el('div', { class: 'chave' }, el('h3', null, 'Eliminatórias'));
    const nR = Object.keys(tour.rounds || {}).length;
    for (let i = 0; i < nR; i++) {
      const rd = tour.rounds[i] || [], res = (tour.res || {})[i] || [];
      const n = rd.length * 2 + (i === 0 ? (tour.bye || []).length : 0);
      box.append(el('div', { class: 'rd' }, el('h4', null, n <= 2 ? 'Final' : n <= 4 ? 'Meias-finais' : n <= 8 ? 'Quartos de final' : `Ronda ${i + 1}`),
        rd.map(([h, a], j) => { const x = res[j]; return el('div', { class: 'jogo-row' }, el('span', { class: 'a' }, nome(r, h)), el('span', { class: 's' }, x ? `${x.gh}-${x.ga}${x.pen ? '*' : ''}` : 'vs'), el('span', { class: 'b' }, nome(r, a))); })));
    }
    if (tour.champ) box.append(el('div', { class: 'small', style: 'color:var(--ouro);font-weight:800' }, '🏆 ' + nome(r, tour.champ)));
    return box;
  }

  // ── fim ──
  function telaFim() {
    const root = app(); root.textContent = '';
    const box = el('div', { class: 'card', style: 'max-width:620px;margin:0 auto' });
    root.append(topo(), box);
    A.tela = {
      update(r) {
        const tour = r.tour || {};
        box.textContent = '';
        const ch = tour.champ;
        box.append(el('div', { class: 'trofeu' }, '🏆'), el('div', { class: 'campeao' }, ch ? nome(r, ch) : '—'),
          el('div', { class: 'mut', style: 'text-align:center;margin-bottom:12px' }, ch === A.uid ? 'És o campeão! Esses 100 tugas foram bem gastos.' : `${tour.mode === 'taca' ? 'Venceu as eliminatórias' : 'Campeão'} com ${lineupDe(r, ch).f} e mentalidade ${M.MENT[lineupDe(r, ch).m].n.toLowerCase()}.`),
          tour.mode === 'taca' ? chaveTaca(r, tour) : tabelaLiga(r, tour),
          el('div', { class: 'row', style: 'margin-top:14px' },
            souHost() ? el('button', { class: 'btn pri grow', onclick: novaPartida }, A.solo ? 'Jogar outra vez' : 'Nova partida com a mesma sala') : el('div', { class: 'mut grow' }, 'À espera do anfitrião para uma nova partida…'),
            el('button', { class: 'btn', onclick: sairSala }, 'Voltar ao início')));
        const eqs = el('div', { class: 'equipas', style: 'margin-top:12px' });
        ordem(r).forEach(u => eqs.append(el('div', { class: 'eq', onclick: () => verOnze(r, u) }, el('span', { class: 'dot', style: `background:${cor(r, u)}` }), el('span', { class: 'nm' }, nome(r, u)), el('span', { class: 'small mut' }, 'ver onze →'))));
        box.append(el('h3', { style: 'margin-top:14px' }, 'Os onzes'), eqs);
      }
    };
  }

  // ───────────── arranque ─────────────
  window.addEventListener('resize', () => pedirRender());
  if (!M || !M.PLAYERS.length) { app().textContent = 'Não consegui carregar os jogadores (jogadores.js).'; return; }
  telaInicio();
  window.__tugas = A; // para testes
})();
