'use strict';
// Encore cinq minutes — interface.
(function () {
  const { Lueur } = window;
  const A = Lueur.A, C = Lueur.C, B = Lueur.B;
  let S = Lueur.load() || Lueur.newState();

  // ---------- formats ----------
  const nf = (n, d) => n.toLocaleString('fr-FR', { maximumFractionDigits: d || 0 });
  const UNITS = [[1e15, 'billiard'], [1e12, 'billion'], [1e9, 'milliard'], [1e6, 'million']];
  function fmt(n) {
    const a = Math.abs(n);
    if (a < 1e6) return nf(Math.floor(n));
    for (const [v, name] of UNITS) if (a >= v) { const x = n / v; return nf(x, x < 100 ? 2 : 1) + ' ' + name + (Math.abs(x) >= 2 ? 's' : ''); }
    return nf(n);
  }
  const money = (n) => (Math.abs(n) < 1000 ? nf(n, 2) : fmt(n)) + ' €';
  const pct = (x, d) => nf(x * 100, d === undefined ? 0 : d) + ' %';
  const hm = (min) => { const m = Math.round(min); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
  // Une durée à l'échelle humaine.
  function human(min) {
    if (min < 120) return { n: nf(Math.floor(min)), unit: min < 2 ? 'minute' : 'minutes' };
    if (min < 2880) return { n: nf(min / 60, 1), unit: 'heures' };
    if (min < 1051200) return { n: nf(min / 1440), unit: 'jours' };
    if (min < C.LIFE_MIN) return { n: nf(min / 525600, 1), unit: 'années' };
    const v = min / C.LIFE_MIN;
    return { n: v < 100 ? nf(v, 1) : fmt(v), unit: v < 2 ? 'vie entière' : v >= 1e6 ? 'de vies entières' : 'vies entières' };
  }
  // « 12 serveurs », mais « 3 millions de serveurs »
  const count = (n, noun) => fmt(n) + (Math.abs(n) >= 1e6 ? ' de ' : ' ') + noun;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const cache = {};
  const set = (id, t) => { if (cache[id] !== t) { cache[id] = t; $(id).textContent = t; } };
  const html = (id, t) => { if (cache['h' + id] !== t) { cache['h' + id] = t; $(id).innerHTML = t; } };
  const show = (id, on) => { const k = 's' + id; if (cache[k] !== on) { cache[k] = on; $(id).classList.toggle('hide', !on); } };
  const enable = (id, on) => { const k = 'e' + id; if (cache[k] !== on) { cache[k] = on; $(id).disabled = !on; } };
  const width = (id, x) => { const w = Math.round(Math.max(0, Math.min(1, x)) * 1000) / 10 + '%'; const k = 'w' + id; if (cache[k] !== w) { cache[k] = w; $(id).style.width = w; } };
  const now = () => performance.now();

  function toast(msg, bad) {
    const el = document.createElement('div');
    el.className = 'toast' + (bad ? ' bad' : '');
    el.innerHTML = msg;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 4200);
    while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
  }

  // ---------- ce que le jeu fait au joueur ----------
  let lastAct = now();
  const nag = { on: false, since: 0 };
  let offer = null, nextOffer = now() + 40000;
  let rankBump = 0, nextBump = now() + 40000;
  let autoDeploy = null;
  const typing = { until: 0, who: '' };
  let shownN = S.logN || 0;
  const NAMES = ['Léo', 'Inès', 'Maxime', 'Jade', 'Noa', 'Lina', 'Hugo', 'Zoé', 'Adam', 'Rose'];

  function activity() {
    lastAct = now();
    if (nag.on) {
      nag.on = false;
      document.title = 'Lueur';
      if (now() - nag.since > 2500) {
        S.stats.returns++;
        S.U = Math.min(Lueur.derive(S).market, S.U * 1.01);
        toast('<b>Vous revoilà !</b> Vos utilisateurs vous attendaient.');
      }
    }
  }
  ['pointerdown', 'keydown', 'mousemove', 'touchstart'].forEach((e) => document.addEventListener(e, activity, { passive: true }));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) activity(); });

  function mirrors() {
    if (S.phase !== 'play' || S.ending) { if (nag.on) { nag.on = false; document.title = 'Lueur'; } show('badge', false); return; }
    const t = now();
    // notifications : rappeler le joueur qui s'éloigne
    if (B(S, 'notif') && !nag.on && (document.hidden || t - lastAct > 45000)) { nag.on = true; nag.since = t; }
    if (!B(S, 'notif') && nag.on) { nag.on = false; document.title = 'Lueur'; }
    if (nag.on) document.title = Math.floor(t / 1200) % 2 ? '(1) Camille vous attend' : '(1) Revenez vite !';
    show('badge', nag.on);
    // boutique : offres « limitées »
    if (!B(S, 'shop')) offer = null;
    else if (!offer && t > nextOffer) offer = { until: t + 15000 };
    if (offer && t > offer.until) { offer = null; nextOffer = t + 50000 + Math.random() * 30000; }
    // classement : les autres vous dépassent
    if (B(S, 'likes') && t > nextBump) {
      rankBump++; nextBump = t + 35000 + Math.random() * 20000;
      toast(`<b>${NAMES[rankBump % NAMES.length]}</b> vient de vous dépasser au classement.`, true);
    }
    // série : la laisser s'éteindre
    if (B(S, 'streak') && S.streak > 0 && S.rt - S.streakAt > 25) {
      toast(`<b>Série perdue.</b> Elle était de ${S.streak}.`, true);
      S.streak = 0;
    }
  }

  // ---------- liaisons ----------
  const after = () => render();
  const bind = (id, fn) => $(id).addEventListener('click', () => { fn(); after(); });
  bind('b-invite', () => {
    const r = A.invite(S);
    if (!r) return;
    if (rankBump > 0 && S.stats.clicks % 12 === 0) rankBump--;
    const f = $('float');
    f.textContent = r.jackpot ? `JACKPOT ! +${fmt(r.n)}` : `+${fmt(r.n)}`;
    f.className = 'float' + (r.jackpot ? ' jackpot' : '');
    void f.offsetWidth; f.classList.add('go');
    if (r.jackpot) { const b = $('b-invite'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); }
  });
  bind('b-push', () => A.push(S));
  bind('b-mkt', () => { if (A.buyMkt(S) && offer) { S.stats.offers++; offer = null; nextOffer = now() + 50000 + Math.random() * 30000; toast('<b>Offre saisie !</b> Vous avez bien fait de ne pas attendre.'); } });
  bind('b-srv', () => A.buyServers(S));
  bind('b-srvsell', () => A.sellServers(S));
  $('t-ads').addEventListener('change', () => { A.toggleAds(S); after(); });
  $('t-auto').addEventListener('change', () => { A.toggleAutoscale(S); after(); });
  $('i-ad').addEventListener('input', (e) => { A.setAdLoad(S, e.target.value / 100); after(); });
  $('projects').addEventListener('click', (e) => { const el = e.target.closest('.proj'); if (el && A.project(S, el.dataset.id)) after(); });
  $('test-list').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && A.startTest(S, b.dataset.id)) after(); });
  $('test-now').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !S.test) return;
    if (b.dataset.v === 'cancel') { S.test.noAuto = true; autoDeploy = null; }
    else if (A.deploy(S, S.test.id, b.dataset.v)) { autoDeploy = null; if (b.dataset.v === 'B') rankBump = 0; }
    after();
  });
  $('feat').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && A.deploy(S, b.dataset.id, b.dataset.v)) after(); });

  // Quitter : plus ou moins facile, selon ce que Lueur fait à ses utilisateurs.
  function restart() { Lueur.wipe(); S = Lueur.newState(); location.reload(); }
  function leave(go, what) {
    if (!B(S, 'delete') || S.ending) { go(); return; }
    const d = Lueur.derive(S);
    const steps = [
      [`Vous voulez vraiment ${what} ?`, `${count(S.U, 'utilisateurs')} comptent sur vous.`, 'Non merci, je n’aime pas la croissance'],
      ['Vous êtes sûr ?', `Lueur retient ${human(d.TM).n} ${human(d.TM).unit} par jour. Ce serait dommage de s’arrêter si près du but.`, 'Je renonce à tout ce que j’ai construit'],
      ['Une dernière chose', 'Camille va vous manquer. Vous allez manquer à Camille.', 'Partir quand même'],
    ];
    let i = 0;
    const step = () => {
      const [t, p, quit] = steps[i];
      modal('leave' + i, `<h3>${esc(t)}</h3><div class="txt"><p>${esc(p)}</p></div>`, [
        ['Rester', () => { S.stats.quitTries++; closeModal(); }],
        [quit, () => { i++; if (i < steps.length) { modalKey = ''; step(); } else go(); }, 'tiny'],
      ]);
    };
    step();
  }
  $('b-reset').addEventListener('click', () => leave(() => { if (confirm('Effacer la partie et recommencer ?')) restart(); else closeModal(); }, 'tout recommencer'));
  $('l-menu').addEventListener('click', (e) => { if (B(S, 'delete') && !S.ending) { e.preventDefault(); leave(() => { Lueur.save(S); location.href = '../index.html'; }, 'retourner au menu'); } });

  // ---------- listes ----------
  const seen = new Set(S.flags.seen || []);
  const sigs = {};
  function costText(c) {
    const p = [];
    if (c.money) p.push(money(c.money));
    if (c.data) p.push(fmt(c.data) + ' données');
    return p.join(' · ');
  }
  function renderProjects() {
    const vis = Lueur.visibleProjects(S);
    const sig = vis.map((p) => p.id + (p.repeat ? S.algo + ':' + S.board.control : '')).join('|');
    const box = $('projects');
    if (sig !== sigs.proj) {
      sigs.proj = sig;
      box.innerHTML = '';
      for (const p of vis) {
        const el = document.createElement('div');
        el.className = 'proj' + (seen.has(p.id) ? '' : ' new') + (p.final ? ' final' : '');
        el.dataset.id = p.id;
        el.innerHTML = '<span class="pc"></span><div class="pn"></div><div class="pd"></div>';
        el.querySelector('.pn').textContent = p.name + (p.id === 'algo' ? ` (niveau ${S.algo + 1})` : '');
        el.querySelector('.pd').textContent = p.desc;
        box.appendChild(el);
        seen.add(p.id);
      }
      S.flags.seen = [...seen];
    }
    for (const el of box.children) {
      const p = Lueur.PROJECTS.find((q) => q.id === el.dataset.id);
      const c = Lueur.projCost(S, p);
      el.classList.toggle('off', !Lueur.canAfford(S, c));
      const t = costText(c), pc = el.querySelector('.pc');
      if (pc.textContent !== t) pc.textContent = t;
    }
    set('v-noproj', vis.length ? '' : 'Rien à décider pour l’instant.');
  }

  function renderTests(d) {
    show('p-tests', !!S.proj.analytics);
    if (!S.proj.analytics) return;
    set('v-data', `${fmt(S.data)} (+${nf(d.dataRate, d.dataRate < 10 ? 1 : 0)}/jour)`);
    const box = $('test-now');
    const T = S.test;
    const done = T && T.t >= T.dur;
    // lecture automatique : la suite se lance toute seule
    if (B(S, 'video') && !S.ending) {
      if (done && !T.noAuto && !autoDeploy) autoDeploy = { id: T.id, at: now() + 8000 };
      if (autoDeploy && now() >= autoDeploy.at) {
        const id = autoDeploy.id; autoDeploy = null;
        if (A.deploy(S, id, 'B', true)) toast('<b>Déployé automatiquement.</b> Vous n’aviez rien à faire.');
        return renderTests(Lueur.derive(S));
      }
      if (!T) { const nx = Lueur.availableTests(S)[0]; if (nx && S.data >= nx.cost && A.startTest(S, nx.id)) return renderTests(Lueur.derive(S)); }
    } else autoDeploy = null;

    const sig = T ? T.id + ':' + (done ? 'done' : 'run') + ':' + (autoDeploy ? 'auto' : '') + ':' + !!S.proj.wellbeing : 'none';
    if (sig !== sigs.test) {
      sigs.test = sig;
      if (!T) box.innerHTML = '';
      else {
        const t = Lueur.TESTS.find((x) => x.id === T.id);
        let h = `<div class="test"><div class="tn">${esc(t.name)}</div>`
          + `<div class="grp"><div class="row"><span><b>A</b> ${esc(t.a)}</span><b id="tv-a"></b></div><div class="bar"><i id="tb-a"></i></div></div>`
          + `<div class="grp"><div class="row"><span><b>B</b> ${esc(t.b)}</span><b id="tv-b"></b></div><div class="bar"><i id="tb-b"></i></div></div>`;
        if (!done) h += '<div class="row small muted"><span id="tv-left"></span></div>';
        else {
          const o = Lueur.testOutcome(S, t);
          const gain = t.pull ? `+${nf(o.mB - o.mA, 1)} min par jour et par personne` : t.lift;
          h += `<div class="verdict">B gagne : ${esc(gain)}.</div>`;
          if (S.proj.wellbeing) {
            const fx = [];
            if (o.sleepB - o.sleepA >= 0.5) fx.push(`sommeil −${nf(o.sleepB - o.sleepA)} min`);
            if (o.friendsB - o.friendsA >= 0.5) fx.push(`amis en vrai −${nf(o.friendsB - o.friendsA)} min`);
            fx.push(`humeur ${nf(o.moodB - o.moodA, 1).replace('-', '−')}`);
            h += `<div class="sidefx">Étude interne, groupe B : ${esc(fx.join(' · '))}.</div>`;
          }
          if (autoDeploy) h += '<div class="verdict auto" id="tv-auto"></div><button data-v="cancel">Annuler le déploiement automatique</button>';
          h += '<div class="pair2"><button data-v="A">Garder A</button><button data-v="B">Déployer B</button></div>';
        }
        box.innerHTML = h + '</div>';
      }
    }
    if (T) {
      const t = Lueur.TESTS.find((x) => x.id === T.id);
      const o = Lueur.testOutcome(S, t);
      const k = Math.min(1, T.t / T.dur);
      // les mesures convergent au fil des jours
      const wob = (ph) => (1 - k) * 0.25 * Math.sin(S.rt * 2.3 + ph + T.seed * 10);
      const base = t.pull ? o.mA : 100, gain = t.pull ? o.mB - o.mA : 22;
      const va = base * (1 + wob(0)), vb = (base + gain * (0.35 + 0.65 * k)) * (1 + wob(2));
      const max = Math.max(va, vb) * 1.15;
      const lab = (v) => (t.pull ? nf(v, 1) + ' min/jour' : nf(v) + ' (indice)');
      if ($('tv-a')) { $('tv-a').textContent = lab(va); $('tv-b').textContent = lab(vb); $('tb-a').style.width = va / max * 100 + '%'; $('tb-b').style.width = vb / max * 100 + '%'; }
      if ($('tv-left')) $('tv-left').textContent = `Test en cours sur deux groupes d’utilisateurs · encore ${Math.ceil(T.dur - T.t)} jours`;
      if ($('tv-auto') && autoDeploy) $('tv-auto').textContent = `Déploiement automatique de B dans ${Math.ceil((autoDeploy.at - now()) / 1000)} s…`;
    }
    // tests disponibles
    const av = Lueur.availableTests(S);
    const lsig = av.map((t) => t.id).join('|');
    const list = $('test-list');
    if (lsig !== sigs.list) {
      sigs.list = lsig;
      list.innerHTML = '';
      for (const t of av) {
        const el = document.createElement('div');
        el.className = 'test' + (seen.has('t_' + t.id) ? '' : ' new');
        el.innerHTML = `<span class="tc">${fmt(t.cost)} données</span><div class="tn">${esc(t.name)}</div>`
          + `<div class="var"><b>A</b>${esc(t.a)}</div><div class="var"><b>B</b>${esc(t.b)}</div><button data-id="${t.id}">Lancer le test</button>`;
        list.appendChild(el);
        seen.add('t_' + t.id);
      }
    }
    for (const el of list.children) { const b = el.querySelector('button'); const t = Lueur.TESTS.find((x) => x.id === b.dataset.id); b.disabled = !!S.test || S.data < t.cost; }
    set('v-notest', T || av.length ? '' : 'Aucune expérience à mener pour l’instant. Il en viendra d’autres quand Lueur grandira.');
  }

  function renderFeat() {
    const ids = Lueur.TESTS.filter((t) => S.feat[t.id] !== undefined);
    show('p-feat', ids.length > 0);
    const sig = ids.map((t) => t.id + S.feat[t.id]).join('|') + Object.keys(S.frontier).join(',');
    if (sig === sigs.feat) return;
    sigs.feat = sig;
    const box = $('feat');
    box.innerHTML = '';
    for (const t of ids) {
      const v = S.feat[t.id];
      const el = document.createElement('div');
      el.className = 'frow';
      el.innerHTML = `<span class="chip ${v}">${v}</span><span class="fname">${esc(t.name)}<small>${esc(v === 'B' ? t.b : t.a)}</small></span>`
        + `<button data-id="${t.id}" data-v="${v === 'B' ? 'A' : 'B'}">${v === 'B' ? 'retirer' : 'activer B'}</button>`;
      box.appendChild(el);
    }
  }

  // ---------- journal ----------
  function renderLog() {
    const t = now();
    const N = S.logN || 0;
    if (N > shownN && t >= typing.until) {
      const fresh = S.log.slice(0, Math.min(N - shownN, S.log.length));
      const who = fresh.find((l) => l.kind === 'sacha' || l.kind === 'board');
      if (B(S, 'receipts') && who && !typing.pending) {
        typing.pending = true; typing.until = t + 2500; S.stats.typing++;
        typing.who = who.kind === 'board' ? 'Le conseil' : 'Sacha';
      } else { shownN = N; typing.pending = false; }
    }
    const hidden = Math.max(0, N - shownN);
    const isTyping = hidden > 0 && t < typing.until;
    const items = S.log.slice(hidden, hidden + 6);
    const sig = (items[0] ? items[0].msg : '') + items.length + isTyping;
    if (sig === sigs.log) return;
    sigs.log = sig;
    const box = $('console');
    box.innerHTML = '';
    if (isTyping) { const p = document.createElement('p'); p.className = 'typing'; p.textContent = typing.who + ' est en train d’écrire…'; box.appendChild(p); }
    for (const l of items) { const p = document.createElement('p'); p.className = l.kind; p.textContent = l.msg; box.appendChild(p); }
  }

  // ---------- Camille ----------
  const COLORS = { sommeil: '#4f6bd8', obligations: '#7d8597', amis: '#63d39b', famille: '#e58fb1', lecture: '#b79cff', sport: '#4fc3c7', ennui: '#d9c27a', autres: '#565c70' };
  function buildCamille() {
    const day = $('day'), leg = $('legend');
    day.innerHTML = ''; leg.innerHTML = '';
    for (const p of Lueur.POOLS) {
      const i = document.createElement('i'); i.id = 'd-' + p.id; i.style.background = COLORS[p.id]; i.title = p.name; day.appendChild(i);
      const li = document.createElement('li');
      li.innerHTML = `<i style="background:${COLORS[p.id]}"></i><span>${esc(p.name)}</span><b id="lv-${p.id}"></b><em id="ld-${p.id}"></em>`;
      leg.appendChild(li);
    }
    const i = document.createElement('i'); i.id = 'd-lueur'; i.style.background = 'var(--accent)'; i.title = 'Lueur'; day.appendChild(i);
    const li = document.createElement('li'); li.className = 'lueur';
    li.innerHTML = '<i style="background:var(--accent)"></i><span>Lueur</span><b id="lv-lueur"></b><em></em>';
    leg.appendChild(li);
  }
  buildCamille();
  function renderCamille(d) {
    set('v-m', hm(d.m) + ' par jour');
    for (const p of Lueur.POOLS) {
      const left = p.base - d.taken[p.id];
      width('d-' + p.id, left / 1440);
      set('lv-' + p.id, hm(left));
      set('ld-' + p.id, d.taken[p.id] >= 0.5 ? '−' + nf(d.taken[p.id]) : '');
    }
    width('d-lueur', d.m / 1440);
    set('lv-lueur', hm(d.m));
    show('r-regret', !!S.proj.survey);
    if (S.proj.survey) set('v-regret', pct(Math.max(0.02, 1 - d.sat)));
    show('r-mood', !!S.proj.wellbeing); show('bar-moodwrap', !!S.proj.wellbeing);
    if (S.proj.wellbeing) {
      set('v-mood', nf(d.mood) + ' / 100');
      width('bar-mood', d.mood / 100);
      const cls = d.mood < 40 ? 'bad' : d.mood > 70 ? 'ok' : '';
      if (cache.moodCls !== cls) { cache.moodCls = cls; $('bar-mood').className = cls; }
    }
    const sig = S.diary.length + (S.diary[0] ? S.diary[0].msg : '');
    if (sig !== sigs.diary) {
      sigs.diary = sig;
      const ul = $('diary'); ul.innerHTML = '';
      for (const e of S.diary.slice(0, 4)) { const li = document.createElement('li'); li.textContent = e.msg; ul.appendChild(li); }
    }
  }

  // ---------- rendu ----------
  const TAGS = [[15, 'l’appli de tes vrais amis'], [60, 'ne manque rien'], [200, 'il se passe toujours quelque chose'], [450, 'toujours là'], [1e9, 'ne ferme pas les yeux']];
  function render() {
    const d = Lueur.derive(S);
    mirrors();
    const g = Math.min(1, d.m / 500);
    if (cache.glow !== Math.round(g * 50)) { cache.glow = Math.round(g * 50); document.documentElement.style.setProperty('--g', g.toFixed(2)); }
    set('v-tag', TAGS.find(([v]) => d.m < v)[1]);
    const h = human(S.captured);
    set('c-main', h.n); set('c-unit', h.unit);
    const hd = human(d.TM);
    set('c-sub', d.TM >= 1 ? `chaque jour : ${hd.n} ${hd.unit} de plus` : '');

    // utilisateurs
    set('v-U', fmt(S.U));
    set('v-market', 'sur ' + count(d.market, 'personnes possibles'));
    set('v-growth', (d.growth >= 0 ? '+' : '−') + nf(Math.abs(d.growth) * 100, 2) + ' %/jour');
    set('b-invite', B(S, 'streak') ? 'Inviter quelqu’un 🔥' : 'Inviter quelqu’un');
    enable('b-invite', !S.ending);
    show('r-streak', B(S, 'streak'));
    if (B(S, 'streak')) {
      set('v-streak', String(S.streak));
      width('bar-streak', S.streak > 0 ? 1 - (S.rt - S.streakAt) / 25 : 0);
      set('v-streakhint', S.streak > 0 ? `bonus d’invitation +${Math.min(25, S.streak) * 2} % · cliquez avant la fin de la barre` : 'invitez quelqu’un pour démarrer une série');
    }
    show('b-push', !!S.proj.push); show('r-push', !!S.proj.push);
    if (S.proj.push) {
      const cd = Math.max(0, 10 - (S.rt - S.pushAt));
      enable('b-push', cd <= 0 && !S.ending);
      set('v-push', cd > 0 ? `disponible dans ${Math.ceil(cd)} s` : 'ramène 1,2 % d’utilisateurs · agace un peu tout le monde');
    }
    // campagne, avec ou sans « offre »
    const mc = Lueur.mktCost(S);
    const bm = $('b-mkt');
    if (offer) {
      const left = Math.max(0, Math.ceil((offer.until - now()) / 1000));
      html('c-mkt', `<s>${esc(money(mc * 1.67))}</s>${esc(money(mc))}`);
      set('v-mkt', `OFFRE FLASH −40 % · plus que 0:${String(left).padStart(2, '0')}`);
    } else {
      html('c-mkt', esc(money(mc)));
      set('v-mkt', `${S.mkt} campagnes · les inscriptions accélèrent`);
    }
    if (cache.offerCls !== !!offer) { cache.offerCls = !!offer; bm.classList.toggle('offer', !!offer); }
    enable('b-mkt', S.money >= mc && !S.ending);

    // argent
    set('v-money', money(S.money));
    set('v-profit', (d.profit >= 0 ? '+' : '−') + money(Math.abs(d.profit)) + '/jour');
    const rv = [];
    if (S.adsOn) rv.push('publicité ' + money(d.adRev));
    if (S.subOn) rv.push('abonnements ' + money(d.subRev));
    rv.push('serveurs −' + money(d.cost));
    set('v-rev', rv.join(' · '));
    show('r-ads', !!S.proj.ads);
    if (S.proj.ads) {
      set('v-ad', S.adsOn ? pct(S.adLoad) : 'coupée');
      $('t-ads').checked = S.adsOn;
      if (document.activeElement !== $('i-ad')) $('i-ad').value = Math.round(S.adLoad * 100);
      enable('i-ad', S.adsOn);
    }
    show('r-sub', S.subOn);
    if (S.subOn) set('v-sub', `${pct(S.subShare, 1)} · ${fmt(S.U * S.subShare)}`);
    set('v-load', `${pct(Math.min(9.99, d.capacity > 0 ? d.load / d.capacity : 0))} · ${count(S.servers, S.servers > 1 ? 'serveurs' : 'serveur')}`);
    width('bar-load', d.capacity > 0 ? d.load / d.capacity : 0);
    const over = d.perf < 1;
    if (cache.loadCls !== over) { cache.loadCls = over; $('bar-load').className = over ? 'bad' : ''; }
    set('l-srv', `Ajouter ${fmt(Lueur.serverBatch(S))}`);
    set('c-srv', money(Lueur.serverCost(S)));
    enable('b-srv', S.money >= Lueur.serverCost(S) && !S.ending);
    enable('b-srvsell', S.servers > 1 && !S.ending);
    show('r-auto', !!S.proj.autoscale);
    $('t-auto').checked = S.autoscale;

    // conseil
    const bd = S.board;
    show('p-board', bd.on);
    if (bd.on) {
      set('v-conf', nf(Math.max(0, bd.conf)) + ' / 100');
      width('bar-conf', bd.conf / 100);
      const cc = bd.conf < 30 ? 'bad' : 'vio';
      if (cache.confCls !== cc) { cache.confCls = cc; $('bar-conf').className = cc; }
      set('v-ctrl', bd.control + ' %');
      set('v-ctrlhint', bd.control >= 50 ? 'vous êtes majoritaire : le conseil ne peut pas vous renvoyer' : 'vous êtes minoritaire : à zéro de confiance, le conseil vous remplace');
      set('v-target', pct(Math.min(9.99, d.targetPct)));
      width('bar-target', d.targetPct);
      const tc = d.targetPct >= 1 ? 'ok' : '';
      if (cache.tgtCls !== tc) { cache.tgtCls = tc; $('bar-target').className = tc; }
      set('v-qleft', `+${Math.round(bd.g * 100)} % de minutes d’attention · encore ${Math.max(0, Math.ceil(d.qEnd - S.day))} jours`);
    }
    // classement
    show('p-rank', B(S, 'likes') && !S.ending);
    if (B(S, 'likes')) {
      const r = Math.max(2, Math.round(9000 / Math.pow(1 + Math.log10(S.U + 1), 2.2)) + rankBump);
      const sig = r + '';
      if (sigs.rank !== sig) {
        sigs.rank = sig;
        $('rank').innerHTML = `<li><span>${nf(r - 1)}. ${NAMES[(r + 3) % NAMES.length]}</span></li><li class="me"><span>${nf(r)}. Vous</span></li><li><span>${nf(r + 1)}. ${NAMES[(r + 6) % NAMES.length]}</span></li>`;
      }
    }

    renderTests(d);
    renderFeat();
    renderProjects();
    renderCamille(d);

    // succès
    const got = Object.keys(S.ach).length;
    set('v-ach', `${got} / ${Lueur.ACH.length}`);
    if (sigs.ach !== got) {
      sigs.ach = got;
      $('ach').innerHTML = Lueur.ACH.map((a) => `<span class="${S.ach[a.id] !== undefined ? 'got' : ''}" title="${esc(a.desc)}">${S.ach[a.id] !== undefined ? esc(a.name) : '?'}</span>`).join('');
    }

    // l'horloge disparaît quand le fil n'a plus de fin
    const clock = !B(S, 'scroll');
    set('v-clock', clock ? `Vous jouez depuis ${Math.floor(S.rt / 60)} min` : '');

    renderLog();
    endings(d);
  }

  // ---------- modales et fins ----------
  let modalKey = '';
  function modal(key, body, buttons) {
    if (modalKey === key) return;
    modalKey = key;
    const card = $('modal-card');
    card.innerHTML = body;
    for (const [label, fn, cls] of buttons) {
      const b = document.createElement('button');
      b.textContent = label;
      if (cls) b.className = cls;
      b.addEventListener('click', fn);
      card.appendChild(b);
    }
    $('modal').classList.remove('hide');
    card.scrollTop = 0;
  }
  function closeModal() { modalKey = ''; $('modal').classList.add('hide'); }
  const paras = (l) => l.map((p) => `<p>${esc(p)}</p>`).join('');

  const MIRROR = {
    notif: (s) => `<b>Notifications.</b> Dès que vous quittiez l’onglet ou restiez inactif, le titre de la page vous appelait. Vous êtes revenu ${s.returns} fois.`,
    scroll: (s) => `<b>Plus de fin.</b> L’horloge « Vous jouez depuis… » a disparu du bas de l’écran au jour ${s.clockGoneDay}. L’aviez-vous remarqué ?`,
    likes: () => '<b>Compteur public.</b> Un classement est apparu. Les autres fondateurs n’existaient pas, et vous ne pouviez pas être premier.',
    shop: (s) => `<b>Offres flash.</b> Vous en avez saisi ${s.offers}. Le prix barré n’avait jamais existé : l’offre coûtait le prix normal.`,
    refresh: (s) => `<b>Récompenses aléatoires.</b> Le bouton d’invitation s’est mis à distribuer des jackpots au hasard : ${s.jackpots} en tout.`,
    video: (s) => `<b>Lecture automatique.</b> Les expériences se sont lancées et déployées toutes seules. ${s.autoDeploys} fois, la variante B est partie sans que vous cliquiez.`,
    streak: (s) => `<b>Flammes.</b> Une série est apparue sur votre bouton. Vous avez cliqué ${s.streakClicks} fois pour ne pas la perdre. Elle rapportait deux pour cent.`,
    receipts: (s) => `<b>« En train d’écrire… »</b> Chaque message de Sacha et du conseil vous a fait attendre. ${s.typing} fois.`,
    delete: (s) => `<b>Quitter.</b> Il fallait trois écrans pour partir ou recommencer. Vous avez renoncé ${s.quitTries} fois.`,
  };

  function endScreen(d) {
    const s = S.stats;
    const cap = human(S.captured), per = human(d.TM);
    const E = {
      saturated: ['Temps de cerveau disponible', [
        `Il ne reste plus de minutes à prendre. Camille dort ${hm(480 - d.taken.sommeil)}, travaille en regardant ailleurs, ne s’ennuie jamais et ne s’en souvient pas.`,
        `Lueur retient ${per.n} ${per.unit} par jour. Au conseil d’administration, quelqu’un demande s’il serait possible d’allonger les journées.`,
      ], '« Ce que nous vendons, c’est du temps de cerveau humain disponible. » — Patrick Le Lay, PDG de TF1, 2004'],
      fired: ['Remplacé', [
        'Le conseil vous a remercié un mardi matin, par visioconférence. Vos parts ne pesaient plus assez pour vous défendre.',
        'La nouvelle direction a activé en une semaine tout ce que vous aviez refusé ou retiré. Les chiffres du trimestre sont excellents.',
        'Ce que vous vouliez pour Lueur n’a jamais compté. Ce qui comptait, c’était à qui elle appartenait.',
      ]],
      bankrupt: ['Écran noir', [
        'Les serveurs de Lueur se sont éteints un jeudi, faute de quoi les payer.',
        s.chooseB > s.chooseA
          ? 'Le lendemain, Camille a installé une autre application. Elle fait la même chose, avec plus d’argent derrière.'
          : 'Le lendemain, Camille a installé une autre application. Elle fait tout ce que Lueur s’interdisait, et Camille y passe ses soirées.',
        'Bien se tenir seul dans son coin ne suffit pas, quand les règles sont les mêmes pour personne.',
      ]],
      free: ['Cinq minutes', [
        'Camille ouvre Lueur, répond à Inès, regarde deux photos, puis referme l’application. Cela a pris cinq minutes. Camille ne s’en souviendra pas, et c’est très bien ainsi.',
        (S.flags.coop ? `Lueur appartient à ses ${count(S.U * S.subShare, 'abonnés')}.` : `Lueur compte ${count(S.U * S.subShare, 'abonnés')}, et ne doit rien à aucun investisseur.`) + ' Elle ne grandira plus beaucoup. Personne ne s’en plaint.',
        'Vous pouvez partir, vous aussi. Rien ne vous retient.',
      ]],
    }[S.ending];
    const used = Object.keys(MIRROR).filter((k) => S.flags['m_' + k]);
    let h = `<h3>${esc(E[0])}</h3><div class="txt">${paras(E[1])}</div>`;
    if (E[2]) h += `<blockquote>${esc(E[2])}</blockquote>`;
    h += '<h4>Du côté de Camille</h4><div class="stats">'
      + `<div class="row"><span>Temps retenu par Lueur</span><b>${cap.n} ${cap.unit}</b></div>`
      + `<div class="row"><span>Utilisateurs</span><b>${fmt(S.U)}</b></div>`
      + `<div class="row"><span>Temps passé par jour et par personne</span><b>${hm(d.m)}</b></div>`
      + `<div class="row"><span>Sommeil de Camille</span><b>${hm(480 - d.taken.sommeil)}</b></div>`
      + `<div class="row"><span>Amis vus en vrai</span><b>${hm(75 - d.taken.amis)} par jour</b></div>`
      + `<div class="row"><span>Variantes A gardées · B déployées</span><b>${s.chooseA} · ${s.chooseB}</b></div>`
      + `<div class="row"><span>Argent en caisse</span><b>${money(S.money)}</b></div></div>`;
    h += '<h4>De votre côté de l’écran</h4><div class="stats">'
      + `<div class="row"><span>Vous avez joué</span><b>${Math.round(S.rt / 60)} min</b></div>`
      + `<div class="row"><span>Vous avez cliqué</span><b>${nf(s.clicks)} fois</b></div>`
      + `<div class="row"><span>Succès débloqués</span><b>${Object.keys(S.ach).length} / ${Lueur.ACH.length}</b></div></div>`;
    if (used.length) {
      h += '<div class="txt"><p style="margin-top:14px">Chaque mécanisme que vous avez déployé sur Camille, ce jeu l’a aussitôt déployé sur vous.</p></div>'
        + '<ul class="mirror">' + used.map((k) => `<li>${MIRROR[k](s)}</li>`).join('') + '</ul>'
        + '<div class="txt"><p style="margin-top:14px">Les succès, eux, étaient là depuis le début. Ils servaient à la même chose.</p></div>';
    } else {
      h += '<div class="txt"><p style="margin-top:14px">Vous n’avez déployé aucun des mécanismes qui retiennent. Ce jeu n’a donc rien eu à vous faire. Sauf les succès : ils étaient là depuis le début, pour que vous restiez.</p></div>';
    }
    const quiet = S.ending === 'free';
    modal('end', h, quiet
      ? [['Fermer', () => { location.href = '../index.html'; }], ['recommencer une partie', restart, 'tiny']]
      : [['Recommencer', restart], ['Retour au menu', () => { location.href = '../index.html'; }]]);
  }

  let firedSeq = null;
  function endings(d) {
    if (S.phase === 'intro') {
      modal('intro', '<h3>Lueur</h3><div class="txt">' + paras([
        'Vous venez de mettre en ligne Lueur, une petite application pour partager des photos entre amis.',
        'Elle compte douze utilisateurs. Vous les connaissez tous.',
        'Sacha, avec qui vous l’avez construite, surveille le serveur. À vous de la faire connaître.',
      ]) + '</div>', [['Ouvrir Lueur', () => { A.start(S); lastAct = now(); closeModal(); render(); }]]);
      return;
    }
    if (!S.ending) return;
    if (S.ending === 'fired' && !S.flags.firedDone) {
      // la nouvelle direction active tout, sous vos yeux
      if (!firedSeq) {
        const todo = Lueur.TESTS.filter((t) => S.feat[t.id] !== 'B').map((t) => t.id);
        Lueur.log(S, 'Le conseil vous retire la direction de Lueur. Vous pouvez regarder.', 'board');
        firedSeq = setInterval(() => {
          const id = todo.shift();
          if (!id) { clearInterval(firedSeq); S.flags.firedDone = true; Lueur.save(S); render(); return; }
          S.feat[id] = 'B';
          Lueur.log(S, `Nouvelle direction : « ${Lueur.TESTS.find((t) => t.id === id).name} », variante B activée.`, 'board');
          shownN = S.logN; render();
        }, 1100);
      }
      return;
    }
    endScreen(d);
  }

  // ---------- boucle ----------
  let last = now(), saveAt = now();
  setInterval(() => {
    const t = now();
    let dt = Math.min(30, (t - last) / 1000);
    last = t;
    while (dt > 0) {
      const step = Math.min(0.25, dt);
      for (const e of Lueur.tick(S, step)) if (e.type === 'ach') toast(`<b>Succès : ${esc(e.a.name)}</b><br>${esc(e.a.desc)}`);
      dt -= step;
    }
    render();
    if (t - saveAt > 5000) { saveAt = t; Lueur.save(S); }
  }, 100);
  window.addEventListener('beforeunload', () => Lueur.save(S));
  document.addEventListener('visibilitychange', () => { if (document.hidden) Lueur.save(S); });
  render();
  window.__S = () => S;
})();
