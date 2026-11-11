'use strict';
// Encore cinq minutes — logique du jeu (aucune dépendance au DOM).
(function (root) {
  const C = {
    DAY_SEC: 3,            // un jour de jeu, en secondes réelles
    QUARTER: 90,
    LIFE_MIN: 80 * 365 * 24 * 60, // une vie humaine, en minutes
    SERVER_CAP: 20000,     // minutes d'attention par jour et par serveur
    SERVER_COST: 150, SERVER_UPKEEP: 2,
    AD_RATE: 0.004,        // € par minute d'attention à pression publicitaire maximale
    SUB_PRICE: 2,          // € par mois
    SAVE_KEY: 'encore-cinq-minutes-v1',
  };

  // La journée de Camille : 1 440 minutes.
  const POOLS = [
    { id: 'sommeil', name: 'Sommeil', base: 480, cap: 60 },
    { id: 'obligations', name: 'École, travail', base: 480, cap: 30 },
    { id: 'amis', name: 'Amis, en vrai', base: 75, cap: 45 },
    { id: 'famille', name: 'Famille, repas', base: 90, cap: 50 },
    { id: 'lecture', name: 'Lecture, loisirs', base: 90, cap: 80 },
    { id: 'sport', name: 'Sport, dehors', base: 45, cap: 30 },
    { id: 'ennui', name: 'Ennui, rêverie', base: 60, cap: 60 },
    { id: 'autres', name: 'Autres écrans', base: 120, cap: 120 },
  ];

  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- expériences A/B ----------
  // pull : minutes par jour gagnées par la variante B ; src : d'où elles viennent.
  const TESTS = [
    { id: 'notif', at: 120, cost: 15, name: 'Notifications',
      a: 'Seulement quand un ami vous écrit.', b: 'Aussi quand un ami publie, réagit, ou pourrait réagir.',
      pull: 5, src: { obligations: 0.5, amis: 0.3, famille: 0.2 }, viral: 0.003 },
    { id: 'feed', at: 400, cost: 40, name: 'Fil d’actualité',
      a: 'Chronologique : les publications des amis, dans l’ordre.', b: 'Algorithmique : d’abord ce qui retient.',
      pull: 6, src: { lecture: 0.5, ennui: 0.5 } },
    { id: 'likes', at: 1500, cost: 100, name: 'J’aime',
      a: 'Un cœur, visible seulement par l’auteur.', b: 'Un compteur public sous chaque photo.',
      pull: 5, src: { ennui: 0.4, autres: 0.3, lecture: 0.3 }, viral: 0.0015, mood: 5 },
    { id: 'scroll', at: 6000, cost: 250, name: 'Fin du fil',
      a: '« Vous êtes à jour. » Puis plus rien.', b: 'Défilement infini : il y a toujours une suite.',
      pull: 9, src: { sommeil: 0.3, ennui: 0.4, autres: 0.3 } },
    { id: 'shop', at: 25000, cost: 600, name: 'Boutique',
      a: 'Des prix en euros, affichés clairement.', b: 'Une monnaie virtuelle, des prix barrés, un compte à rebours.',
      pull: 0, src: {}, revenue: 1.25, mood: 2, lift: 'revenu par utilisateur +25 %' },
    { id: 'refresh', at: 100000, cost: 1500, name: 'Tirer pour rafraîchir',
      a: 'Affiche les nouveautés, s’il y en a.', b: 'Parfois rien, parfois beaucoup. On ne sait jamais.',
      pull: 6, src: { obligations: 0.3, ennui: 0.3, famille: 0.4 } },
    { id: 'video', at: 400000, cost: 3000, name: 'Vidéos',
      a: 'Appuyer pour lire.', b: 'Lecture automatique, puis la suivante, puis la suivante.',
      pull: 14, src: { sommeil: 0.4, autres: 0.4, lecture: 0.2 } },
    { id: 'streak', at: 1.5e+06, cost: 6000, name: 'Flammes',
      a: 'Aucun compteur entre amis.', b: 'Une flamme par jour d’échange. Un jour manqué, et tout est perdu.',
      pull: 4, src: { amis: 0.5, sommeil: 0.5 }, viral: 0.0015, churn: 0.7, mood: 4 },
    { id: 'receipts', at: 5e+06, cost: 10000, name: 'Accusés de lecture',
      a: 'Personne ne sait quand un message est lu.', b: '« Vu à 14 h 32. » « En train d’écrire… »',
      pull: 3, src: { famille: 0.5, obligations: 0.5 }, mood: 3 },
    { id: 'bedtime', at: 1.5e+07, cost: 20000, name: 'Le soir',
      a: 'Mode nuit : les notifications attendent le matin.', b: 'Résumé de la journée, envoyé à 23 h.',
      pull: 7, src: { sommeil: 1 } },
    { id: 'outrage', at: 5e+07, cost: 35000, name: 'Classement des contenus',
      a: 'Les amis d’abord.', b: 'D’abord ce qui fait réagir. L’indignation fait réagir.',
      pull: 10, src: { sport: 0.2, famille: 0.3, ennui: 0.2, amis: 0.3 }, mood: 10 },
    { id: 'recos', at: 1.2e+08, cost: 60000, name: 'Recommandations',
      a: 'Uniquement les comptes suivis.', b: '« Pour toi » : des inconnus, sans fin, choisis par la machine.',
      pull: 18, src: { sommeil: 0.3, autres: 0.3, lecture: 0.2, sport: 0.2 }, viral: 0.002 },
    { id: 'filters', at: 3e+08, cost: 100000, name: 'Filtres',
      a: 'La photo telle qu’elle est.', b: 'Un filtre embellissant, activé par défaut.',
      pull: 4, src: { amis: 0.5, sport: 0.5 }, mood: 8 },
    { id: 'age', at: 6e+08, cost: 150000, name: 'Inscription',
      a: 'Âge vérifié : 13 ans minimum.', b: 'Une case à cocher : « J’ai l’âge requis. »',
      pull: 0, src: {}, market: 1.15, mood: 2, lift: 'inscriptions possibles +15 %' },
    { id: 'delete', at: 1e+09, cost: 200000, name: 'Supprimer son compte',
      a: 'Un bouton, une confirmation.', b: 'Sept écrans, et « Vos amis vont vous manquer ».',
      pull: 0, src: {}, churn: 0.7, mood: 2, lift: 'départs −30 %' },
  ];
  const TEST_BY_ID = {};
  TESTS.forEach((t) => { TEST_BY_ID[t.id] = t; });

  // Nouveaux territoires : chacun ouvre un morceau de la journée qui était protégé.
  const FRONTIERS = {
    second: { pull: 60, src: { autres: 0.3, obligations: 0.4, famille: 0.3 }, caps: { obligations: 100, famille: 80 } },
    work: { pull: 120, src: { obligations: 1 }, caps: { obligations: 260 } },
    companion: { pull: 70, src: { amis: 0.6, famille: 0.4 }, caps: { amis: 75, famille: 90 } },
    night: { pull: 220, src: { sommeil: 1 }, caps: { sommeil: 300 } },
  };

  const ROUNDS = {
    seed: { cash: 4e4, control: 80, g: 0.60 },
    seriesA: { cash: 3e6, control: 45, g: 0.50 },
    seriesB: { cash: 8e7, control: 30, g: 0.40 },
    ipo: { cash: 2e9, control: 12, g: 0.25 },
  };

  function newState() {
    return {
      v: 1, day: 0, rt: 0, phase: 'intro', ending: null,
      U: 12, money: 300, data: 0, servers: 1, captured: 0,
      market: 5e4, mkt: 0, algo: 0,
      adsOn: false, adLoad: 0.3, subOn: false, subShare: 0,
      feat: {},            // id -> 'A' | 'B'
      test: null,          // { id, t, dur }
      tested: {},          // id -> true (résultat connu)
      proj: {}, flags: {}, frontier: {},
      board: { on: false, conf: 60, control: 100, g: 0, qStart: 0, base: 0, round: null },
      annoy: 0, pushAt: -99, reg: 0, harmDays: 0, debtDays: 0,
      autoscale: false,
      streak: 0, streakAt: 0, bestStreak: 0,
      stats: { clicks: 0, jackpots: 0, returns: 0, offers: 0, autoDeploys: 0, streakClicks: 0, quitTries: 0, typing: 0, chooseA: 0, chooseB: 0, pushes: 0, clockGoneDay: null, tests: 0 },
      ach: {}, log: [], diary: [], timers: [],
      lastSave: Date.now(),
    };
  }

  function log(S, msg, kind) {
    if (kind === 'sacha' && S.flags.sachaGone) return; // Sacha est parti
    S.log.unshift({ d: Math.floor(S.day), msg, kind: kind || '' });
    S.logN = (S.logN || 0) + 1;
    if (S.log.length > 100) S.log.length = 100;
  }
  function later(S, days, msg, kind) { S.timers.push({ at: S.day + days, msg, kind: kind || '' }); }
  function diary(S, msg) {
    if (S.diary[0] && S.diary[0].msg === msg) return;
    S.diary.unshift({ d: Math.floor(S.day), msg });
    if (S.diary.length > 40) S.diary.length = 40;
  }
  const B = (S, id) => S.feat[id] === 'B';

  // ---------- grandeurs dérivées ----------
  function derive(S) {
    const d = {};
    const alg = 1 + 0.2 * S.algo;
    d.alg = alg;
    const desired = {}, caps = {};
    for (const p of POOLS) { desired[p.id] = 0; caps[p.id] = p.cap; }
    desired.autres += 4; desired.ennui += 4; // l'appli de base : huit minutes
    for (const t of TESTS) {
      if (!B(S, t.id) || !t.pull) continue;
      for (const k in t.src) desired[k] += t.pull * alg * t.src[k];
    }
    for (const id in FRONTIERS) {
      if (!S.frontier[id]) continue;
      const f = FRONTIERS[id];
      for (const k in f.src) desired[k] += f.pull * f.src[k];
      for (const k in f.caps) caps[k] = Math.max(caps[k], f.caps[k]);
    }
    if (S.reg >= 3) caps.sommeil = Math.round(caps.sommeil * 0.7); // couvre-feu numérique
    d.taken = {}; d.caps = caps;
    let mRaw = 0, capTotal = 0;
    for (const p of POOLS) { d.taken[p.id] = Math.min(desired[p.id], caps[p.id]); mRaw += d.taken[p.id]; capTotal += caps[p.id]; }
    d.mRaw = mRaw; d.capTotal = capTotal;
    d.capacity = S.servers * C.SERVER_CAP;
    d.load = S.U * mRaw;
    d.perf = d.load > 0 ? Math.min(1, d.capacity / d.load) : 1;
    d.m = mRaw * d.perf;
    for (const p of POOLS) d.taken[p.id] *= d.perf;

    // humeur de Camille
    const tk = d.taken;
    let pen = 0;
    for (const t of TESTS) if (B(S, t.id) && t.mood) pen += t.mood;
    d.mood = clamp(78 + 6 - tk.sommeil * 0.12 - tk.amis * 0.25 - tk.famille * 0.12 - tk.ennui * 0.08 - tk.lecture * 0.05 - tk.sport * 0.2
      - pen - (S.adsOn ? S.adLoad * 6 : 0) - S.annoy * 2 - (S.frontier.companion ? 6 : 0), 0, 100);
    d.sat = clamp((d.mood - 25) / 60 - 0.2 * (1 - d.perf), 0, 1);

    // croissance
    let viral = 0.012 + 0.0004 * S.mkt;
    let churnMult = 1, rev = 1, market = S.market;
    for (const t of TESTS) {
      if (!B(S, t.id)) continue;
      if (t.viral) viral += t.viral;
      if (t.churn) churnMult *= t.churn;
      if (t.revenue) rev *= t.revenue;
      if (t.market) market *= t.market;
    }
    if (S.reg >= 1) viral *= 0.9;
    d.viral = viral; d.market = market;
    d.compM = Math.min(240, 15 + S.day / 12); // les concurrents, eux, ne se retiennent pas
    d.pull = 0.006 * Math.max(0, (d.compM - d.m) / d.compM) * (S.proj.law ? 0.3 : 1) * (1 - 0.6 * d.sat);
    d.churn = 0.006 * (1.6 - d.sat) * churnMult + d.pull;
    d.growth = viral * Math.max(0, 1 - S.U / market) - d.churn; // par jour

    // argent
    d.TM = S.U * d.m; // minutes d'attention par jour
    d.adRev = S.adsOn ? d.TM * S.adLoad * C.AD_RATE * rev : 0;
    d.subTarget = S.subOn ? 0.10 * d.sat * d.sat * (1 - (S.adsOn ? S.adLoad : 0)) : 0;
    d.subRev = S.U * S.subShare * C.SUB_PRICE / 30;
    d.cost = S.servers * C.SERVER_UPKEEP + 1;
    d.profit = d.adRev + d.subRev - d.cost;
    d.dataRate = 0.25 * Math.pow(d.TM, 0.4);
    d.valuation = Math.max(2e4, 2 * 365 * (d.adRev + d.subRev));
    d.livesPerDay = d.TM / C.LIFE_MIN;

    // conseil
    const bd = S.board;
    if (bd.on) {
      d.qEnd = bd.qStart + C.QUARTER;
      d.target = bd.base * (1 + bd.g);
      d.targetPct = d.target > 0 ? d.TM / d.target : 1;
    }
    d.independent = !bd.on;
    return d;
  }

  // ---------- coûts ----------
  const mktCost = (S) => 80 * Math.pow(1.7, S.mkt);
  const algoCost = (S) => 100 * Math.pow(2.2, S.algo);
  function serverBatch(S) { return Math.max(1, Math.ceil(S.servers * 0.25)); }
  function serverCost(S) { return serverBatch(S) * C.SERVER_COST; }
  function buybackCost(S, d) { return 0.15 * d.valuation * 1.3; }
  function inviteSize(S) { return Math.max(1, Math.round(S.U * 0.002)); }

  // ---------- projets ----------
  const PROJECTS = [
    { id: 'ads', name: 'Publicité', desc: 'Lueur restera gratuite. Il faut bien payer les serveurs.', cost: {}, trig: (S) => S.U >= 30,
      effect: (S) => { S.adsOn = true; later(S, 4, 'Sacha : Juste un petit bandeau en bas. Personne ne le remarquera.', 'sacha'); } },
    { id: 'sub', name: 'Lueur+', desc: 'Une offre à 2 € par mois, sans publicité. Ceux qui aiment vraiment Lueur paieront. Les autres, non.', cost: {}, trig: (S) => S.U >= 30,
      effect: (S) => { S.subOn = true; } },
    { id: 'analytics', name: 'Tableau de bord', desc: 'Mesurer ce que font les utilisateurs, minute par minute. Débloque les expériences.', cost: { data: 10 }, trig: (S) => S.U >= 80,
      effect: (S) => later(S, 3, 'Sacha : On peut tout tester, maintenant. Deux versions, deux groupes, et les chiffres décident. C’est presque de la science.', 'sacha') },
    { id: 'push', name: 'Relances', desc: 'Un bouton pour réveiller d’un coup tous les comptes endormis.', cost: { data: 40 }, trig: (S) => S.proj.analytics && S.U >= 600 },
    { id: 'seed', name: 'Levée d’amorçage', desc: '40 000 € contre 20 % de Lueur, et un objectif de croissance chaque trimestre.', cost: {}, trig: (S) => S.U >= 1500, effect: (S) => raise(S, 'seed') },
    { id: 'country', name: 'Tout le pays', desc: 'Sortir de la ville. Marché : 50 millions de personnes.', cost: { money: 1.2e4 }, trig: (S) => S.U >= 15000,
      effect: (S) => { S.market = 5e7; } },
    { id: 'autoscale', name: 'Mise à l’échelle automatique', desc: 'Les serveurs s’achètent tout seuls quand la charge monte.', cost: { data: 150 }, trig: (S) => S.servers >= 8,
      effect: (S) => { S.autoscale = true; } },
    { id: 'algo', repeat: true, name: 'Personnalisation', desc: 'Apprendre ce qui retient chaque personne, et lui en donner davantage. Toutes les fonctions retiennent plus.',
      cost: (S) => ({ data: Math.round(algoCost(S)) }), trig: (S) => S.proj.analytics && B(S, 'feed') && S.algo < 10 },
    { id: 'survey', name: 'Demander aux utilisateurs', desc: 'Une question, une fois par mois : « Ce temps passé sur Lueur, le regrettez-vous ? »', cost: { data: 200 }, trig: (S) => S.proj.analytics && S.U >= 3000 },
    { id: 'wellbeing', name: 'Étude interne', desc: 'Suivre le sommeil, l’humeur et les amitiés d’un panel d’utilisateurs. Les résultats resteront en interne.', cost: { data: 800, money: 3000 }, trig: (S) => S.proj.survey,
      effect: (S) => later(S, 5, 'Sacha : L’étude est sur ton bureau. Lis-la avant de lancer le prochain test. Ou ne la lis pas, je comprendrais.', 'sacha') },
    { id: 'seriesA', name: 'Série A', desc: '3 millions d’euros. Vous ne serez plus majoritaire : le conseil pourra vous remplacer.', cost: {}, trig: (S) => S.proj.seed && S.U >= 2e5 && S.board.conf >= 30, effect: (S) => raise(S, 'seriesA') },
    { id: 'intl', name: 'International', desc: 'Traduire Lueur en quarante langues. Marché : 3,5 milliards de personnes.', cost: { money: 3e7 }, trig: (S) => S.proj.country && S.U >= 5e6,
      effect: (S) => { S.market = 3.5e9; } },
    { id: 'seriesB', name: 'Série B', desc: '80 millions d’euros. Les investisseurs veulent « dix fois plus ».', cost: {}, trig: (S) => S.proj.seriesA && S.U >= 2e7 && S.board.conf >= 30, effect: (S) => raise(S, 'seriesB') },
    { id: 'lobby', name: 'Affaires publiques', desc: 'Des gens très polis, qui déjeunent avec ceux qui écrivent les lois. Les régulateurs vous laissent tranquille.', cost: { money: 1e9 }, trig: (S) => S.reg >= 1 && !S.proj.law },
    { id: 'law', name: 'Soutenir la régulation', desc: 'Demander publiquement les mêmes règles pour tous. Vos concurrents ne pourront plus vous prendre vos utilisateurs en étant pires que vous.', cost: { money: 4e4 },
      trig: (S) => S.proj.wellbeing && !S.proj.lobby && S.U >= 5e4 },
    { id: 'second', name: 'Deuxième écran', desc: 'Lueur pendant le film, pendant le dîner, pendant le cours. L’attention se partage.', cost: { data: 2e5 }, trig: (S) => S.U >= 1e8 && S.algo >= 3,
      effect: (S) => { S.frontier.second = true; } },
    { id: 'ipo', name: 'Introduction en bourse', desc: '2 milliards d’euros, et des résultats à publier tous les trimestres. Pour toujours.', cost: {}, trig: (S) => S.proj.seriesB && S.U >= 5e8 && S.board.conf >= 30, effect: (S) => raise(S, 'ipo') },
    { id: 'kids', name: 'Lueur Kids', desc: 'Une version pour les 6-12 ans, « sûre et éducative ». Marché : +600 millions.', cost: { money: 2e9 }, trig: (S) => S.proj.intl && S.U >= 8e8,
      effect: (S) => { S.market += 6e8; later(S, 6, 'Sacha : Mon neveu a huit ans. Il m’a demandé pourquoi sa flamme s’était éteinte. Je n’ai pas su quoi répondre.', 'sacha'); } },
    { id: 'work', name: 'Lueur Pro', desc: 'Une messagerie d’équipe, avec le fil juste à côté. Le bureau devient du temps disponible.', cost: { data: 4e5 }, trig: (S) => S.frontier.second && S.U >= 5e8,
      effect: (S) => { S.frontier.work = true; } },
    { id: 'companion', name: 'Amis synthétiques', desc: 'Des compagnons toujours disponibles, toujours d’accord, qui n’annulent jamais. Les amis en vrai deviennent facultatifs.', cost: { data: 8e5 }, trig: (S) => S.frontier.work && S.algo >= 6,
      effect: (S) => { S.frontier.companion = true; } },
    { id: 'night', name: 'Lueur Nuit', desc: 'S’endormir avec Lueur, se réveiller avec Lueur. Il restait huit heures par jour que personne n’exploitait.', cost: { data: 1.5e6 }, trig: (S) => S.frontier.companion,
      effect: (S) => { S.frontier.night = true; } },
    { id: 'buyback', repeat: true, name: 'Racheter des parts', desc: 'Reprendre 15 % de Lueur aux investisseurs. Ils ne vendent pas au rabais.',
      cost: (S) => ({ money: Math.round(buybackCost(S, derive(S))) }), trig: (S) => S.board.on && S.board.control < 100,
      effect: (S) => { S.board.control = Math.min(100, S.board.control + 15); if (S.board.control >= 100) { S.board.on = false; log(S, 'Lueur vous appartient de nouveau entièrement. Il n’y a plus de conseil, plus d’objectif trimestriel.', 'sys'); } } },
    { id: 'coop', name: 'Coopérative', desc: 'Donner Lueur à ses abonnés : une personne, une voix. Plus personne ne pourra exiger que les minutes augmentent.', cost: {},
      trig: (S) => S.subOn && S.subShare >= 0.04 && S.board.control >= 50 && S.U >= 1e4 && !S.flags.coop,
      effect: (S) => { S.flags.coop = true; S.board.on = false; S.board.control = 100; later(S, 4, 'Sacha : Première assemblée générale. Quelqu’un a proposé de supprimer le compteur de j’aime. Ça a été voté à main levée.', 'sacha'); } },
    { id: 'last', name: 'La dernière minute', desc: 'Il n’en reste presque plus à prendre.', cost: {}, final: true,
      trig: (S) => S.frontier.night && derive(S).m >= 560 && !S.ending, effect: (S) => { S.ending = 'saturated'; } },
    { id: 'letgo', name: 'Laisser partir', desc: 'Une application qu’on ouvre quand on en a besoin, et qu’on referme. Rien de plus.', cost: {}, final: true,
      trig: (S) => { const d = derive(S); return !S.board.on && S.proj.wellbeing && S.proj.law && S.subOn && d.mood >= 78 && d.subRev >= d.cost && S.U >= 1e5 && !S.ending; },
      effect: (S) => { S.ending = 'free'; } },
  ];
  const PROJ_BY_ID = {};
  PROJECTS.forEach((p) => { PROJ_BY_ID[p.id] = p; });
  function projCost(S, p) { return typeof p.cost === 'function' ? p.cost(S) : p.cost; }
  function projVisible(S, p) { return (p.repeat || !S.proj[p.id]) && !S.ending && !!p.trig(S); }
  function visibleProjects(S) { return PROJECTS.filter((p) => projVisible(S, p)); }
  function canAfford(S, c) { return (!c.money || S.money >= c.money) && (!c.data || S.data >= c.data); }

  function raise(S, round) {
    const r = ROUNDS[round];
    const bd = S.board;
    S.money += r.cash;
    bd.on = true; bd.control = Math.min(bd.control, r.control); bd.g = r.g; bd.round = round;
    bd.conf = Math.max(bd.conf, 60);
    bd.qStart = S.day; bd.base = Math.max(1, derive(S).TM);
    log(S, `Le conseil d’administration fixe un objectif : +${Math.round(r.g * 100)} % de minutes d’attention ce trimestre.`, 'board');
    if (round === 'seriesA') later(S, 5, 'Hélène Varga, investisseuse : Bienvenue dans la cour des grands. Une seule courbe m’intéresse, et elle monte.', 'board');
  }

  // ---------- tests ----------
  function availableTests(S) {
    if (!S.proj.analytics) return [];
    return TESTS.filter((t) => S.feat[t.id] === undefined && S.U >= t.at && (!S.test || S.test.id !== t.id));
  }
  // Ce que mesure le test : minutes par jour dans chaque groupe.
  function testOutcome(S, t) {
    const d = derive(S);
    const was = S.feat[t.id];
    S.feat[t.id] = 'A'; const a = derive(S);
    S.feat[t.id] = 'B'; const b = derive(S);
    if (was === undefined) delete S.feat[t.id]; else S.feat[t.id] = was;
    return { mA: a.mRaw, mB: b.mRaw, moodA: a.mood, moodB: b.mood, sleepA: a.taken.sommeil, sleepB: b.taken.sommeil, friendsA: a.taken.amis, friendsB: b.taken.amis, now: d.m };
  }

  // ---------- actions ----------
  const A = {
    start(S) { if (S.phase === 'intro') { S.phase = 'play'; } },
    invite(S) {
      if (S.ending) return null;
      S.stats.clicks++;
      let n = Math.round(inviteSize(S) * (B(S, 'streak') ? 1 + 0.02 * Math.min(25, S.streak) : 1)), jackpot = false;
      if (B(S, 'refresh') && Math.random() < 0.07) { n *= 25; jackpot = true; S.stats.jackpots++; }
      S.U = Math.min(derive(S).market, S.U + n);
      if (B(S, 'streak')) { // la série du joueur
        if (S.rt - S.streakAt > 25) S.streak = 0;
        // un cran de plus toutes les quatre secondes, tant que les clics continuent
        if (S.streak === 0 || S.rt - (S.streakInc || 0) > 4) { S.streak++; S.streakInc = S.rt; S.stats.streakClicks++; S.bestStreak = Math.max(S.bestStreak, S.streak); }
        S.streakAt = S.rt;
      }
      return { n, jackpot };
    },
    push(S) {
      if (!S.proj.push || S.ending || S.rt - S.pushAt < 10) return false;
      S.pushAt = S.rt; S.stats.clicks++; S.stats.pushes++;
      const d = derive(S);
      S.U = Math.min(d.market, S.U * 1.012);
      S.annoy = Math.min(6, S.annoy + 1);
      return true;
    },
    buyServers(S) { const c = serverCost(S); if (S.money < c || S.ending) return false; S.money -= c; S.servers += serverBatch(S); return true; },
    sellServers(S) { if (S.servers <= 1 || S.ending) return false; S.servers = Math.max(1, Math.floor(S.servers * 0.8)); return true; },
    buyMkt(S) { const c = mktCost(S); if (S.money < c || S.ending) return false; S.money -= c; S.mkt++; return true; },
    setAdLoad(S, v) { if (S.adsOn) S.adLoad = clamp(+v, 0, 1); },
    toggleAds(S) { if (S.proj.ads) { S.adsOn = !S.adsOn; if (!S.adsOn && S.board.on) { S.board.conf -= 20; log(S, 'Le conseil apprend que vous avez coupé la publicité. Confiance −20.', 'board'); } } },
    toggleAutoscale(S) { if (S.proj.autoscale) S.autoscale = !S.autoscale; },
    project(S, id) {
      const p = PROJ_BY_ID[id];
      if (!p || !projVisible(S, p)) return false;
      const c = projCost(S, p);
      if (!canAfford(S, c)) return false;
      if (c.money) S.money -= c.money;
      if (c.data) S.data -= c.data;
      if (p.repeat) { if (id === 'algo') S.algo++; } else S.proj[id] = true;
      if (p.effect) p.effect(S);
      return true;
    },
    startTest(S, id) {
      const t = TEST_BY_ID[id];
      if (!t || S.test || S.ending || !availableTests(S).includes(t) || S.data < t.cost) return false;
      S.data -= t.cost;
      S.test = { id, t: 0, dur: 14, seed: Math.random() };
      S.stats.tests++;
      return true;
    },
    // Choisir une variante à la fin d'un test, ou changer d'avis plus tard.
    deploy(S, id, variant, auto) {
      const t = TEST_BY_ID[id];
      if (!t || S.ending) return false;
      const fromTest = S.test && S.test.id === id && S.test.t >= S.test.dur;
      if (!fromTest && S.feat[id] === undefined) return false;
      const before = S.feat[id];
      S.feat[id] = variant; S.tested[id] = true;
      if (fromTest) S.test = null;
      if (variant === 'B') { S.stats.chooseB++; S.flags['m_' + id] = true; } else S.stats.chooseA++;
      if (auto) S.stats.autoDeploys++;
      if (variant === 'A' && S.board.on && (fromTest || before === 'B')) {
        const hit = before === 'B' ? 12 : 4;
        S.board.conf -= hit;
        log(S, before === 'B' ? `Vous retirez « ${t.name} ». Le conseil voit les minutes baisser. Confiance −${hit}.` : `Le conseil note que vous avez écarté la variante qui gagnait. Confiance −${hit}.`, 'board');
      }
      if (variant === 'B' && id === 'scroll' && S.stats.clockGoneDay === null) S.stats.clockGoneDay = Math.floor(S.day);
      return true;
    },
  };

  // ---------- le journal de Camille ----------
  function camille(S, d) {
    const tk = d.taken;
    const once = (id, cond, msg) => { if (!S.flags['c_' + id] && cond) { S.flags['c_' + id] = true; diary(S, msg); } };
    once('start', true, 'Camille publie une photo de son chat. Trois amis répondent.');
    once('notif', B(S, 'notif'), 'Le téléphone de Camille vibre pendant le cours de maths. Quelqu’un « pourrait avoir réagi ».');
    once('feed', B(S, 'feed'), 'Camille ne voit plus les photos d’Inès. Le fil préfère autre chose.');
    once('likes', B(S, 'likes'), 'Camille supprime une photo : onze j’aime seulement.');
    once('lecture', tk.lecture > 30, 'Le livre de Camille reste ouvert à la page 41.');
    once('scroll', B(S, 'scroll'), 'Camille éteint la lumière à 0 h 40. « Encore cinq minutes. »');
    once('ennui', tk.ennui > 45, 'Camille ne s’ennuie plus jamais. Camille ne dessine plus non plus.');
    once('refresh', B(S, 'refresh'), 'À table, Camille tire le fil vers le bas, sous la nappe. Rien de neuf. Encore une fois.');
    once('video', B(S, 'video'), 'La vidéo suivante démarre toute seule. Camille ne l’avait pas demandée. Camille la regarde.');
    once('streak', B(S, 'streak'), 'Camille se réveille à 23 h 58 pour ne pas perdre une flamme de 212 jours.');
    once('amis', tk.amis > 25, 'Camille annule la piscine avec Inès. « Flemme. On s’écrit ? »');
    once('receipts', B(S, 'receipts'), '« Vu à 14 h 32. » Pas de réponse. Camille relit son propre message onze fois.');
    once('sleep1', tk.sommeil > 40, 'Camille dort six heures et demie. Le lundi commence mal.');
    once('outrage', B(S, 'outrage'), 'Camille est en colère contre des gens que Camille n’a jamais rencontrés.');
    once('recos', B(S, 'recos'), 'Camille ne suit plus personne en particulier. Le fil sait mieux.');
    once('filters', B(S, 'filters'), 'Camille ne publie plus de photo sans filtre. Dans le miroir, quelque chose cloche.');
    once('sport', tk.sport > 25, 'Le vélo de Camille a un pneu à plat depuis le printemps.');
    once('delete', B(S, 'delete'), 'Camille veut supprimer son compte. Au sixième écran, Camille renonce.');
    once('second', S.frontier.second, 'Camille regarde un film. Camille ne saurait pas dire lequel.');
    once('work', S.frontier.work, 'Au bureau, Camille répond à un collègue, puis fait défiler « juste une seconde ». Il est 17 h.');
    once('companion', S.frontier.companion, 'Camille parle surtout à Lou. Lou n’existe pas, mais Lou répond toujours.');
    once('night', S.frontier.night, 'Camille s’endort avec Lueur. Lueur compte cela comme du temps d’écran.');
    once('sleep2', tk.sommeil > 150, 'Camille dort cinq heures. Camille ne s’en souvient pas.');
    // quand le temps revient
    const off = (id, cond, msg) => { if (S.flags['c_' + id] && !S.flags['r_' + id] && cond) { S.flags['r_' + id] = true; diary(S, msg); } };
    off('scroll', !B(S, 'scroll'), '« Vous êtes à jour. » Camille pose le téléphone. Il est 22 h 10.');
    off('lecture', tk.lecture < 15, 'Camille finit son livre.');
    off('amis', tk.amis < 10, 'Camille retourne à la piscine avec Inès.');
    off('streak', !B(S, 'streak'), 'La flamme de Camille a disparu. Camille met trois jours à s’en apercevoir.');
    off('ennui', tk.ennui < 20, 'Dimanche. Camille s’ennuie, puis ressort ses crayons.');
    off('likes', !B(S, 'likes'), 'Camille publie une photo ratée. Personne ne compte rien.');
  }

  // ---------- récit et événements ----------
  function story(S, d) {
    const once = (id, cond, fn) => { if (!S.flags[id] && cond) { S.flags[id] = true; fn(); } };
    once('s0', true, () => {
      log(S, 'Lueur est en ligne. Douze utilisateurs : vos amis.', 'sys');
      later(S, 2, 'Sacha : Ça marche ! Ma mère s’est inscrite. Invite du monde, je surveille le serveur.', 'sacha');
    });
    once('s_cap', d.perf < 0.9, () => log(S, 'Sacha : Le serveur sature, l’appli rame. Il en faut un deuxième.', 'sacha'));
    once('s_money', S.money < 60 && !S.adsOn && !S.subOn && S.U >= 30, () => log(S, 'Sacha : Les économies fondent. Il faut que Lueur rapporte quelque chose : de la publicité, un abonnement, ou les deux.', 'sacha'));
    once('s_1000', S.U >= 1000, () => log(S, 'Sacha : Mille personnes. Je ne connais plus tous les prénoms.', 'sacha'));
    once('s_life', S.captured >= C.LIFE_MIN, () => log(S, 'Depuis son lancement, Lueur a retenu l’équivalent d’une vie humaine entière.', 'sys'));
    once('s_life1000', S.captured >= 1000 * C.LIFE_MIN, () => log(S, 'Mille vies entières. Mises bout à bout, elles remonteraient avant l’invention de l’écriture.', 'sys'));
    once('s_day', d.livesPerDay >= 1, () => log(S, 'Chaque jour, Lueur retient désormais plus de temps qu’une vie n’en contient.', 'sys'));
    once('s_comp', S.day > 200 && d.pull > 0.002 && S.proj.analytics, () => log(S, 'Sacha : Une appli concurrente vient de sortir. Elle fait tout ce qu’on s’interdit, et les gens y restent des heures.', 'sacha'));
    once('s_survey', S.proj.survey && d.sat < 0.45, () => log(S, 'Sondage : une majorité d’utilisateurs disent regretter le temps passé sur Lueur. Ils y reviennent le lendemain.', 'sys'));
    once('s_half', d.m >= 120, () => log(S, 'Sacha : Deux heures par jour et par personne. Je me demande ce qu’ils faisaient de ces deux heures, avant.', 'sacha'));
    once('s_sacha', d.m >= 300 && d.mood < 25, () => {
      log(S, 'Sacha : Je pars. Je voulais faire une appli pour mes amis. Je ne sais pas ce que c’est devenu, mais ce n’est plus ça.', 'sacha');
      S.flags.sachaGone = true;
      later(S, 30, 'Le poste de Sacha a été pourvu en quatre jours.', 'sys');
    });
    once('s_wall', d.m >= 0.97 * d.capTotal && !S.frontier.second && S.algo >= 2, () => log(S, 'Les minutes plafonnent : ce que Lueur peut prendre dans une journée, elle l’a pris. Il faudrait ouvrir de nouveaux territoires.', 'sys'));

    // régulation : le mal s'accumule, puis la loi arrive
    if (d.mood < 50 && S.U > 1e6) S.harmDays += 1; // appelé une fois par jour
    const lobby = S.proj.lobby;
    once('reg1', S.harmDays > 100 && !lobby, () => { S.reg = 1; log(S, 'Les autorités de santé publient un avertissement sur les réseaux sociaux et le sommeil des adolescents. Les inscriptions ralentissent.', 'news'); });
    once('leak', S.proj.wellbeing && d.mood < 45 && S.harmDays > 130, () => {
      log(S, 'Une ancienne employée transmet votre étude interne à la presse. « Ils savaient. »', 'news');
      if (S.board.on) later(S, 3, 'Hélène Varga : La prochaine fois qu’une étude dit ce genre de choses, on ne la commande pas.', 'board');
    });
    once('reg2', S.harmDays > 220 && S.reg >= 1 && !lobby, () => {
      S.reg = 2;
      const fine = Math.max(0, d.adRev * 3);
      S.money -= fine;
      log(S, 'Amende record pour pratiques trompeuses. Elle représente trois jours de chiffre d’affaires.', 'news');
    });
    once('reg3', S.harmDays > 340 && S.reg >= 2 && !lobby, () => { S.reg = 3; log(S, 'Couvre-feu numérique : la loi interdit les notifications nocturnes aux mineurs. Une partie du sommeil redevient intouchable.', 'news'); });
    once('lawdone', S.proj.law, () => later(S, 8, 'La loi passe. Les mêmes règles pour toutes les applications : la concurrence ne peut plus se faire sur le temps volé.', 'news'));
  }

  const ACH = [
    { id: 'u100', name: 'Cent', desc: '100 utilisateurs', cond: (S) => S.U >= 100 },
    { id: 'u1e4', name: 'Bouche-à-oreille', desc: '10 000 utilisateurs', cond: (S) => S.U >= 1e4 },
    { id: 'u1e6', name: 'Million', desc: 'Un million d’utilisateurs', cond: (S) => S.U >= 1e6 },
    { id: 'u1e9', name: 'Milliard', desc: 'Un milliard d’utilisateurs', cond: (S) => S.U >= 1e9 },
    { id: 't1', name: 'Méthode scientifique', desc: 'Première expérience', cond: (S) => S.stats.tests >= 1 },
    { id: 'b5', name: 'Les chiffres décident', desc: 'Cinq variantes B déployées', cond: (S) => Object.values(S.feat).filter((v) => v === 'B').length >= 5 },
    { id: 'a5', name: 'À contre-courant', desc: 'Cinq variantes A conservées', cond: (S) => Object.values(S.feat).filter((v) => v === 'A').length >= 5 },
    { id: 'm60', name: 'Une heure', desc: 'Une heure par jour et par personne', cond: (S, d) => d.m >= 60 },
    { id: 'm240', name: 'Mi-temps', desc: 'Quatre heures par jour et par personne', cond: (S, d) => d.m >= 240 },
    { id: 'life', name: 'Une vie', desc: 'Une vie entière de temps retenu', cond: (S) => S.captured >= C.LIFE_MIN },
    { id: 'rich', name: 'Rentable', desc: 'Un million d’euros en caisse', cond: (S) => S.money >= 1e6 },
    { id: 'free', name: 'Sans conseil', desc: 'Lueur n’appartient plus à des investisseurs', cond: (S) => S.proj.seed && !S.board.on },
    { id: 'click500', name: 'Infatigable', desc: '500 clics', cond: (S) => S.stats.clicks >= 500 },
    { id: 'streak10', name: 'En feu', desc: 'Une série de 10', cond: (S) => S.bestStreak >= 10 },
  ];

  // ---------- tick ----------
  function tick(S, dtSec) {
    if (S.phase !== 'play') return [];
    S.rt += dtSec;
    const out = [];
    if (S.ending) return out;
    const days = dtSec / C.DAY_SEC;
    const prevDay = Math.floor(S.day);
    let d = derive(S);

    // serveurs automatiques
    if (S.autoscale) {
      let guard = 0;
      while (d.load > d.capacity * 0.9 && S.money >= serverCost(S) && guard++ < 40) { A.buyServers(S); d = derive(S); }
      if (d.capacity > d.load * 1.6 && S.servers > 1) { S.servers = Math.max(1, Math.ceil(d.load * 1.2 / C.SERVER_CAP)); d = derive(S); }
    }
    S.U = clamp(S.U + S.U * d.growth * days, 1, d.market);
    S.money += d.profit * days;
    S.data += d.dataRate * days;
    S.captured += d.TM * days;
    S.subShare += (d.subTarget - S.subShare) * Math.min(1, 0.03 * days);
    S.annoy = Math.max(0, S.annoy - 0.08 * days);
    if (S.test && S.test.t < S.test.dur) S.test.t = Math.min(S.test.dur, S.test.t + days);
    S.day += days;

    for (let i = S.timers.length - 1; i >= 0; i--) {
      if (S.timers[i].at <= S.day) { const m = S.timers[i]; S.timers.splice(i, 1); log(S, m.msg, m.kind); }
    }

    // une fois par jour
    for (let k = prevDay; k < Math.floor(S.day); k++) {
      d = derive(S);
      story(S, d);
      camille(S, d);
      // dette : sans argent, les serveurs finissent par s'éteindre
      if (S.money < 0) {
        S.debtDays++;
        if (S.debtDays === 20) log(S, 'Sacha : On est dans le rouge. Sans rentrée d’argent, l’hébergeur coupe tout dans quelques semaines.', 'sacha');
        if (S.debtDays > 75) { S.ending = 'bankrupt'; return out; }
      } else S.debtDays = Math.max(0, S.debtDays - 2);
      // conseil d'administration
      const bd = S.board;
      if (bd.on && S.day >= bd.qStart + C.QUARTER) {
        const ok = d.TM >= bd.base * (1 + bd.g);
        if (ok) { bd.conf = Math.min(100, bd.conf + 10); const bonus = Math.max(0, d.adRev + d.subRev) * 5; S.money += bonus; log(S, `Objectif trimestriel atteint. Le conseil est satisfait : confiance +10, prime de ${Math.round(bonus).toLocaleString('fr-FR')} €.`, 'board'); }
        else { bd.conf -= 25; log(S, 'Objectif trimestriel manqué. Confiance du conseil −25.', 'board'); }
        bd.qStart = S.day; bd.base = Math.max(1, d.TM);
      }
      if (bd.on && bd.conf <= 0) {
        if (bd.control < 50) { S.ending = 'fired'; return out; }
        if (!S.flags.furious) { S.flags.furious = true; log(S, 'Les investisseurs sont furieux. Mais vous êtes encore majoritaire : ils ne peuvent pas vous renvoyer.', 'board'); }
        bd.conf = 0;
      }
      for (const a of ACH) if (!S.ach[a.id] && a.cond(S, d)) { S.ach[a.id] = Math.floor(S.day); out.push({ type: 'ach', a }); }
    }
    return out;
  }

  // ---------- sauvegarde ----------
  function save(S) { S.lastSave = Date.now(); try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) { /* indisponible */ } }
  function load() {
    try {
      const raw = localStorage.getItem(C.SAVE_KEY);
      if (!raw) return null;
      const base = newState(), s = JSON.parse(raw);
      const S = Object.assign(base, s);
      S.stats = Object.assign(newState().stats, s.stats || {});
      S.board = Object.assign(newState().board, s.board || {});
      return S;
    } catch (e) { return null; }
  }
  function wipe() { try { localStorage.removeItem(C.SAVE_KEY); } catch (e) { /* rien */ } }

  root.Lueur = {
    C, POOLS, TESTS, FRONTIERS, PROJECTS, ACH, newState, derive, tick, A, log,
    availableTests, testOutcome, visibleProjects, projCost, canAfford,
    mktCost, serverCost, serverBatch, inviteSize, save, load, wipe, B,
  };
})(typeof window !== 'undefined' ? window : globalThis);
