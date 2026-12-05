/* 100 Tugas — motor do jogo: jogadores, posições, formações, força das equipas,
   simulação ao minuto, bots e penáltis. Não depende do ecrã nem da rede. */
(function () {
  const M = {};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  M.clamp = clamp;

  function hash(s) { let h = 2166136261; for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  M.hash = hash;
  // gerador pseudo-aleatório com semente (para bots coerentes)
  M.rng = function (seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };

  // ── posições ──
  M.POS_NOME = { GR: 'Guarda-redes', DD: 'Defesa direito', DC: 'Defesa central', DE: 'Defesa esquerdo', MDC: 'Médio defensivo', MC: 'Médio centro', MCO: 'Médio ofensivo', MD: 'Médio direito', ME: 'Médio esquerdo', ED: 'Extremo direito', EE: 'Extremo esquerdo', PL: 'Ponta de lança' };
  const XY = { GR: [0, 0], DC: [.2, 0], DD: [.25, .8], DE: [.25, -.8], MDC: [.4, 0], MC: [.5, 0], MCO: [.65, 0], MD: [.55, .8], ME: [.55, -.8], ED: [.75, .8], EE: [.75, -.8], PL: [.85, 0] };
  M.fit = function (pp, sp) {
    if (!pp || !sp) return 0;
    if (pp === sp) return 1;
    if (pp === 'GR' || sp === 'GR') return .35;
    const a = XY[pp], b = XY[sp];
    const d = Math.hypot(a[0] - b[0], .18 * (a[1] - b[1]));
    return Math.max(.5, 1 - .5 * d);
  };

  // ── jogadores ──
  const TPL = {
    DC: [-12, -40, -18, -16, 3, 2], DD: [3, -25, -6, -4, -2, -6], DE: [3, -25, -6, -4, -2, -6],
    MDC: [-15, -18, -2, -5, 1, 1], MC: [-10, -8, 2, 1, -15, -5], MCO: [-6, -3, 2, 3, -35, -15],
    ED: [5, -4, -4, 3, -42, -18], EE: [5, -4, -4, 3, -42, -18], PL: [0, 2, -12, -2, -45, -3],
    GR: [2, -1, -8, 3, -38, 0]
  };
  M.ATTR = ['RIT', 'REM', 'PAS', 'DRI', 'DEF', 'FÍS'];
  M.ATTR_GR = ['MER', 'MÃO', 'PON', 'REF', 'VEL', 'POS'];
  M.CLUBS = []; M.PLAYERS = []; M.BYID = {};
  (window.CLUBES || []).forEach((c, ci) => {
    M.CLUBS.push({ n: c[0], lg: c[1], c1: c[2], c2: c[3] });
    c[4].split('|').forEach(e => {
      const t = e.trim().split(/\s+/);
      if (t.length < 3) return;
      let at = null;
      if (t[t.length - 1].includes('/')) at = t.pop().split('/').map(Number);
      const ovr = +t.pop(), pos = t.pop(), n = t.join(' ');
      if (!TPL[pos] || !(ovr > 0)) return;
      if (!at || at.length !== 6) at = TPL[pos].map((d, k) => clamp(ovr + d + ((hash(n + '#' + k) % 9) - 4), 20, 99));
      const p = { id: 'p' + M.PLAYERS.length, n, pos, ovr, a: at, c: ci };
      M.PLAYERS.push(p); M.BYID[p.id] = p;
    });
  });
  // fotos opcionais (ficheiro fotos.js, se existir): window.FOTOS = {"Nome do jogador": "url"}
  M.foto = p => (window.FOTOS && window.FOTOS[p.n]) || null;
  M.initials = n => n.split(/[\s-]+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();

  // ── formações (x: lateral 0-100 esquerda→direita; y: profundidade 0 = baliza própria) ──
  const S = (p, x, y) => ({ p, x, y });
  M.FORM = {
    '4-3-3': [S('GR', 50, 5), S('DE', 14, 26), S('DC', 37, 21), S('DC', 63, 21), S('DD', 86, 26), S('MC', 30, 48), S('MDC', 50, 41), S('MC', 70, 48), S('EE', 17, 74), S('PL', 50, 82), S('ED', 83, 74)],
    '4-4-2': [S('GR', 50, 5), S('DE', 14, 26), S('DC', 37, 21), S('DC', 63, 21), S('DD', 86, 26), S('ME', 14, 53), S('MC', 38, 47), S('MC', 62, 47), S('MD', 86, 53), S('PL', 38, 80), S('PL', 62, 80)],
    '4-2-3-1': [S('GR', 50, 5), S('DE', 14, 26), S('DC', 37, 21), S('DC', 63, 21), S('DD', 86, 26), S('MDC', 38, 40), S('MDC', 62, 40), S('EE', 17, 65), S('MCO', 50, 63), S('ED', 83, 65), S('PL', 50, 84)],
    '3-5-2': [S('GR', 50, 5), S('DC', 27, 22), S('DC', 50, 19), S('DC', 73, 22), S('ME', 11, 52), S('MC', 34, 47), S('MDC', 50, 39), S('MC', 66, 47), S('MD', 89, 52), S('PL', 38, 80), S('PL', 62, 80)],
    '5-3-2': [S('GR', 50, 5), S('DE', 9, 33), S('DC', 30, 21), S('DC', 50, 19), S('DC', 70, 21), S('DD', 91, 33), S('MC', 30, 50), S('MDC', 50, 44), S('MC', 70, 50), S('PL', 38, 80), S('PL', 62, 80)],
    '3-4-3': [S('GR', 50, 5), S('DC', 27, 22), S('DC', 50, 19), S('DC', 73, 22), S('ME', 13, 50), S('MC', 38, 46), S('MC', 62, 46), S('MD', 87, 50), S('EE', 19, 76), S('PL', 50, 83), S('ED', 81, 76)]
  };
  M.FORM_LIST = Object.keys(M.FORM);
  const FORM_MOD = { '4-3-3': { a: .02, d: 0 }, '4-4-2': { a: 0, d: .01 }, '4-2-3-1': { a: 0, d: .015 }, '3-5-2': { a: .01, d: -.02 }, '5-3-2': { a: -.03, d: .04 }, '3-4-3': { a: .04, d: -.04 } };

  // ── mentalidades ──
  M.MENT = {
    equilibrada: { n: 'Equilibrada', d: 'Nem tanto ao mar, nem tanto à terra.', atk: 0, def: 0, poss: 0, press: 0, cnt: 0, line: 0, tempo: 1 },
    ofensiva: { n: 'Ofensiva', d: 'Mais gente na frente, um pouco mais exposta atrás.', atk: .06, def: -.05, poss: .03, press: .03, cnt: 0, line: .5, tempo: 1.08 },
    ultraofensiva: { n: 'Ultraofensiva', d: 'Tudo ao ataque. Marca muito, sofre muito.', atk: .12, def: -.13, poss: .04, press: .05, cnt: 0, line: 1, tempo: 1.1 },
    contra: { n: 'Contra-ataque', d: 'Defende baixo e mata em velocidade. Forte contra quem ataca muito.', atk: -.06, def: .04, poss: -.1, press: -.04, cnt: 1, line: -.6, tempo: .95 },
    autocarro: { n: 'Autocarro', d: 'Estaciona o autocarro à frente da baliza.', atk: -.22, def: .2, poss: -.2, press: -.1, cnt: .35, line: -1, tempo: .8 },
    pressao: { n: 'Pressão alta', d: 'Rouba a bola lá à frente. Arriscado contra equipas rápidas.', atk: .05, def: -.04, poss: .06, press: .15, cnt: 0, line: .8, tempo: 1.15 },
    posse: { n: 'Posse de bola', d: 'Bola no pé, paciência e controlo do jogo.', atk: 0, def: .02, poss: .12, press: 0, cnt: 0, line: .2, tempo: .92 }
  };
  M.MENT_LIST = Object.keys(M.MENT);

  const LINEW = {
    DC: { d: 1, m: 0, a: 0 }, DD: { d: .7, m: .2, a: .1 }, DE: { d: .7, m: .2, a: .1 },
    MDC: { d: .5, m: .5, a: 0 }, MC: { d: .15, m: .7, a: .15 }, MD: { d: .15, m: .5, a: .35 }, ME: { d: .15, m: .5, a: .35 },
    MCO: { d: 0, m: .45, a: .55 }, ED: { d: 0, m: .15, a: .85 }, EE: { d: 0, m: .15, a: .85 }, PL: { d: 0, m: 0, a: 1 }
  };
  const EMPTY = [35, 30, 35, 35, 35, 40];

  M.emptyLineup = f => ({ f: f || '4-3-3', m: 'equilibrada', s: Array(11).fill('') });
  M.slotsOf = lu => { const s = (lu && Array.isArray(lu.s)) ? lu.s.slice(0, 11) : []; while (s.length < 11) s.push(''); return s.map(x => x || ''); };

  // valor efetivo de um jogador num lugar
  M.eff = (p, sp) => p ? Math.round(p.ovr * M.fit(p.pos, sp)) : 0;

  // força da equipa a partir do onze
  M.strength = function (lu) {
    const F = M.FORM[lu && lu.f] || M.FORM['4-3-3'];
    const s = M.slotsOf(lu);
    let gk = 30, sd = 0, sm = 0, sa = 0, wd = 0, wm = 0, wa = 0, pa = 0, wpa = 0, pd = 0, wpd = 0, tot = 0;
    const shooters = [];
    F.forEach((slot, i) => {
      const p = M.BYID[s[i]];
      if (slot.p === 'GR') { gk = p ? (p.pos === 'GR' ? p.ovr : p.ovr * .4) : 30; tot += p ? M.eff(p, 'GR') : 0; return; }
      const L = LINEW[slot.p];
      let A = p ? p.a : EMPTY, f = p ? M.fit(p.pos, slot.p) : 1;
      if (p && p.pos === 'GR') { A = [40, 25, 40, 30, 35, 55]; f = .7; }
      const [pac, sho, pas, dri, de, phy] = A;
      const dv = (.6 * de + .25 * phy + .15 * pac) * f;
      const mv = (.45 * pas + .3 * dri + .15 * phy + .1 * de) * f;
      const av = (.4 * sho + .3 * dri + .2 * pac + .1 * pas) * f;
      sd += L.d * dv; wd += L.d; sm += L.m * mv; wm += L.m; sa += L.a * av; wa += L.a;
      pa += L.a * pac; wpa += L.a; pd += L.d * pac; wpd += L.d;
      tot += p ? M.eff(p, slot.p) : 0;
      if (p) shooters.push({ n: p.n, s: sho * f, w: (L.a + .07) * Math.pow(sho * f / 70, 3) });
    });
    const fm = FORM_MOD[lu && lu.f] || FORM_MOD['4-3-3'];
    const def = (wd ? sd / wd : 35) * Math.pow(Math.max(wd, .5) / 4.2, .4) * (1 + fm.d);
    const mid = (wm ? sm / wm : 35) * Math.pow(Math.max(wm, .5) / 2.6, .4);
    const att = (wa ? sa / wa : 35) * Math.pow(Math.max(wa, .5) / 3.2, .4) * (1 + fm.a);
    if (!shooters.length) shooters.push({ n: '?', s: 40, w: 1 });
    return { gk, def, mid, att, paceA: wpa ? pa / wpa : 60, paceD: wpd ? pd / wpd : 60, shooters, med: Math.round(tot / 11) };
  };

  // resumo para mostrar (ATA / MEI / DEF / GR, escala 0-99)
  M.resumo = function (lu) {
    const st = M.strength(lu);
    return { ata: Math.round(clamp(st.att * 1.12, 0, 99)), mei: Math.round(clamp(st.mid * 1.08, 0, 99)), def: Math.round(clamp(st.def * 1.05, 0, 99)), gr: Math.round(st.gk), med: st.med };
  };

  // ── simulação ao minuto ──
  function pick(list, rnd) { let t = 0; for (const x of list) t += x.w; let r = rnd() * t; for (const x of list) { r -= x.w; if (r <= 0) return x; } return list[list.length - 1]; }

  M.novoJogo = () => ({ min: 0, gh: 0, ga: 0, poss: 0, bx: .5, by: .5, ev: null, eid: 0, kick: 0, c: [], st: [0, 0, 0, 0] });

  // st: estado do jogo; SA/SB: força; mA/mB: chaves de mentalidade
  M.simMinuto = function (st, SA, SB, mA, mB, rnd, nomes) {
    const S2 = [SA, SB];
    const MM = [M.MENT[mA] || M.MENT.equilibrada, M.MENT[mB] || M.MENT.equilibrada];
    st.min += 1;
    const tempo = (MM[0].tempo + MM[1].tempo) / 2;
    const pm = S2[0].mid * (1 + MM[0].poss) - S2[1].mid * (1 + MM[1].poss);
    const pHome = clamp(.5 + pm / 90, .25, .75);
    let poss;
    if (st.kick) { poss = st.kick - 1; st.kick = 0; st.bx = .5; st.by = .5; }
    else poss = rnd() < .5 ? st.poss : (rnd() < pHome ? 0 : 1);
    st.poss = poss;
    st.st[poss] += 1; // minutos de posse
    const X = poss, Y = 1 - poss;
    const ratio = (S2[X].att * (1 + MM[X].atk)) / (S2[Y].def * (1 + MM[Y].def) * .72 + Math.max(50, S2[Y].gk) * .28);
    const late = st.min > 70 ? .7 : 1; // a pressão cansa
    const pOpen = .15 * tempo * Math.pow(ratio, 3);
    const pCnt = (.004 + .013 * MM[Y].cnt) * (1 + Math.max(0, MM[X].line) * 2.6) * Math.pow(S2[Y].paceA / Math.max(40, S2[X].paceD), 3);
    const pPress = MM[Y].press > 0 ? .015 * (MM[Y].press / .15) * Math.pow(S2[Y].mid / S2[X].mid, 2) * late : 0;
    // equipas que pressionam alto sofrem contra equipas rápidas
    const pBurn = MM[X].press > .1 ? .007 * Math.pow(S2[Y].paceA / Math.max(40, S2[X].paceD), 4) : 0;
    let team = -1, q = 0, tipo = '';
    const r = rnd();
    if (r < pOpen) { team = X; q = .09 + .1 * rnd() + .07 * (ratio - 1); tipo = 'jogada'; }
    else if (r < pOpen + pCnt) { team = Y; q = .2 + .14 * rnd(); tipo = 'contra'; }
    else if (r < pOpen + pCnt + pPress) { team = Y; q = .16 + .1 * rnd(); tipo = 'pressao'; }
    else if (r < pOpen + pCnt + pPress + pBurn) { team = Y; q = .22 + .12 * rnd(); tipo = 'contra'; }
    st.ev = null;
    if (team >= 0) {
      const opp = 1 - team;
      const sh = pick(S2[team].shooters, rnd);
      const conv = clamp(q * Math.pow(sh.s / Math.max(50, S2[opp].gk), 1.4) * 1.15, .02, .7);
      const g = rnd();
      let k;
      if (g < conv) k = 'golo';
      else { const o = rnd(); k = o < .07 ? 'poste' : o < .58 ? 'defesa' : 'fora'; }
      st.eid += 1;
      st.ev = { k, t: team, n: sh.n, id: st.eid, tipo };
      st.st[2 + team] += 1; // remates
      if (k === 'golo') { if (team === 0) st.gh++; else st.ga++; st.bx = team === 0 ? 1 : 0; st.kick = opp + 1; }
      else { st.bx = team === 0 ? .9 : .1; st.poss = opp; }
      st.by = .3 + .4 * rnd();
      const linha = M.relato(st, nomes);
      if (linha) { st.c.push(linha); if (st.c.length > 5) st.c.shift(); }
    } else {
      const dir = X === 0 ? 1 : -1;
      st.bx = clamp(st.bx + dir * (rnd() * .28 - .06), .15, .85);
      st.by = clamp(st.by + rnd() * .4 - .2, .1, .9);
      if (st.min % 15 === 0 && st.min < 90) {
        const tot = st.st[0] + st.st[1] || 1;
        st.c.push(`${st.min}' Posse de bola: ${nomes[0]} ${Math.round(100 * st.st[0] / tot)}% – ${Math.round(100 * st.st[1] / tot)}% ${nomes[1]}.`);
        if (st.c.length > 5) st.c.shift();
      }
    }
    return st.ev;
  };

  const R = (rnd, arr) => arr[Math.floor(rnd() * arr.length)];
  M.relato = function (st, nomes) {
    const e = st.ev; if (!e) return '';
    const eq = nomes[e.t], m = st.min, rnd = Math.random;
    const pre = e.tipo === 'contra' ? R(rnd, ['Contra-ataque relâmpago! ', 'Saída rápida em contra-ataque! ', '']) : e.tipo === 'pressao' ? R(rnd, ['Bola roubada lá à frente! ', 'A pressão alta resulta! ']) : '';
    if (e.k === 'golo') return `${m}' ${pre}GOLO! ${e.n} marca para ${eq}. ${st.gh}-${st.ga}`;
    if (e.k === 'poste') return `${m}' ${pre}${R(rnd, ['Ao poste!', 'Na trave!'])} ${e.n} esteve quase.`;
    if (e.k === 'defesa') return `${m}' ${pre}${R(rnd, ['Grande defesa', 'O guarda-redes segura', 'Defesa apertada'])} ao remate de ${e.n}.`;
    return `${m}' ${pre}${e.n} ${R(rnd, ['remata ao lado.', 'atira por cima.', 'não acerta na baliza.'])}`;
  };

  M.penaltis = function (SA, SB, rnd) {
    const top = S => S.shooters.slice().sort((a, b) => b.s - a.s).slice(0, 5);
    const ta = top(SA), tb = top(SB);
    const shot = (sh, gk) => rnd() < clamp(.76 + (sh.s - gk) / 220, .55, .92);
    let a = 0, b = 0, i = 0;
    for (; i < 5; i++) {
      if (shot(ta[i % ta.length], SB.gk)) a++;
      if (a + 0 > b + (5 - i)) break;
      if (shot(tb[i % tb.length], SA.gk)) b++;
      if (b > a + (4 - i) || a > b + (4 - i)) break;
    }
    let k = 0;
    while (a === b && k < 30) { const x = shot(ta[k % ta.length], SB.gk), y = shot(tb[k % tb.length], SA.gk); if (x) a++; if (y) b++; k++; }
    if (a === b) a++;
    return [a, b];
  };

  // ── leilão ──
  M.COMP = { GR: 2, DD: 2, DC: 4, DE: 2, MDC: 2, MC: 2, MCO: 2, ED: 2, EE: 2, PL: 2 }; // 22 por equipa
  const VIZ = { GR: ['GR'], DD: ['DD', 'DE'], DE: ['DE', 'DD'], DC: ['DC', 'MDC'], MDC: ['MDC', 'MC', 'DC'], MC: ['MC', 'MDC', 'MCO'], MCO: ['MCO', 'MC'], ED: ['ED', 'EE'], EE: ['EE', 'ED'], PL: ['PL', 'ED', 'EE'] };
  function shuffle(a, rnd) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; }
  M.shuffle = shuffle;
  M.buildPool = function (T, rnd = Math.random) {
    const used = new Set(), pool = [];
    const byPos = {};
    M.PLAYERS.forEach(p => (byPos[p.pos] = byPos[p.pos] || []).push(p));
    Object.values(byPos).forEach(l => shuffle(l, rnd));
    for (const pos in M.COMP) {
      let need = M.COMP[pos] * T;
      for (const vp of VIZ[pos]) {
        for (const p of byPos[vp] || []) { if (!need) break; if (!used.has(p.id)) { used.add(p.id); pool.push(p.id); need--; } }
        if (!need) break;
      }
    }
    return shuffle(pool, rnd);
  };
  M.PLANTEL = 11;
  M.maxBid = t => { const slots = M.PLANTEL - ((t && t.roster) ? t.roster.length : 0); if (slots <= 0) return 0; return Math.max(0, (t.money || 0) - (slots - 1)); };

  // melhor lugar livre para um jogador
  M.bestSlot = function (lu, pid) {
    const p = M.BYID[pid]; const F = M.FORM[lu.f] || M.FORM['4-3-3']; const s = M.slotsOf(lu);
    let best = -1, bf = -1;
    F.forEach((slot, i) => { if (s[i]) return; const f = M.fit(p.pos, slot.p) + (slot.p === p.pos ? .001 : 0); if (f > bf) { bf = f; best = i; } });
    return { i: best, f: bf };
  };
  // reorganiza jogadores quando muda a formação
  M.reformar = function (lu, f) {
    const ids = M.slotsOf(lu).filter(Boolean);
    const nl = { f, m: lu.m || 'equilibrada', s: Array(11).fill('') };
    const F = M.FORM[f];
    // ordem: primeiro os que encaixam perfeitamente
    const pairs = [];
    ids.forEach(id => F.forEach((slot, i) => pairs.push({ id, i, v: M.fit(M.BYID[id] ? M.BYID[id].pos : 'MC', slot.p) })));
    pairs.sort((a, b) => b.v - a.v);
    const usedId = new Set(), usedS = new Set();
    for (const pr of pairs) { if (usedId.has(pr.id) || usedS.has(pr.i)) continue; nl.s[pr.i] = pr.id; usedId.add(pr.id); usedS.add(pr.i); }
    return nl;
  };
  // garante que o onze tem exatamente os jogadores do plantel
  M.normalizar = function (lu, roster) {
    const R = new Set(roster || []);
    const nl = { f: (lu && M.FORM[lu.f]) ? lu.f : '4-3-3', m: (lu && M.MENT[lu.m]) ? lu.m : 'equilibrada', s: M.slotsOf(lu).map(id => R.has(id) ? id : '') };
    const seen = new Set();
    nl.s = nl.s.map(id => { if (!id || seen.has(id)) return ''; seen.add(id); return id; });
    for (const id of roster || []) { if (seen.has(id)) continue; const b = M.bestSlot(nl, id); if (b.i >= 0) { nl.s[b.i] = id; seen.add(id); } }
    return nl;
  };

  // quanto um bot está disposto a pagar
  M.botValor = function (pid, lu, team, aggr, r01) {
    const p = M.BYID[pid]; if (!p) return 0;
    const slots = M.PLANTEL - (team.roster || []).length; if (slots <= 0) return 0;
    const base = 1 + Math.pow(Math.max(0, p.ovr - 69) / 22, 2.1) * 46;
    const b = M.bestSlot(lu, pid);
    let need = b.i < 0 ? 0 : b.f >= .95 ? 1.15 : b.f >= .88 ? .85 : b.f >= .8 ? .55 : .25;
    if (p.pos === 'GR') {
      const F = M.FORM[lu.f]; const s = M.slotsOf(lu); const gi = F.findIndex(x => x.p === 'GR');
      need = s[gi] ? .02 : 1.25;
    }
    const budget = (team.money / slots) / (100 / 11);
    const v = base * need * Math.pow(Math.max(.2, budget), .95) * aggr * (.88 + .24 * r01);
    return Math.min(M.maxBid(team), Math.floor(v));
  };

  M.relatoMin = st => st.c.slice(-1)[0] || '';
  window.MOTOR = M;
})();
