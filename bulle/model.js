'use strict';
// La Bulle — logique du jeu (aucune dépendance au DOM).
// Vous gérez un fonds. Vous gonflez des actifs, génération après génération,
// et chaque fois, tout le monde est sûr que « cette fois, c'est différent ».
(function (root) {
  const C = {
    SEC_PER_MONTH: 2.2,     // un mois de marché, en secondes réelles (vitesse ×1)
    SAVE_KEY: 'la-bulle-v1',
    START_YEAR: 1925,
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- classes d'actifs ----------
  // Chacune est plus grosse, plus abstraite, plus facile à gonfler que la précédente.
  const ASSETS = [
    { id: 'bulbes', name: 'Bulbes de tulipe', unit: 'bulbe', y: 1925, pool: 3e3, f0: 1, vol: 0.9, story: 'Un oignon de fleur qui peut valoir une maison. On en vend avant même qu’ils aient poussé.' },
    { id: 'rail', name: 'Actions de chemins de fer', unit: 'action', y: 1928, pool: 8e4, f0: 12, vol: 0.5, story: 'Le progrès a des rails. Chaque ligne promet de relier deux villes, et parfois elle existe vraiment.' },
    { id: 'radio', name: 'Valeurs de l’électricité', unit: 'titre', y: 1928, pool: 5e5, f0: 40, vol: 0.6, story: 'La radio, l’électricité, l’avenir. On achète à crédit, avec 10 % de couverture. Rien ne peut mal tourner.' },
    { id: 'immo', name: 'Prêts immobiliers', unit: 'lot', y: 1998, pool: 4e6, f0: 120, vol: 0.4, story: 'La pierre ne baisse jamais. On prête à qui veut, on découpe les créances en tranches, on les note AAA.' },
    { id: 'dotcom', name: 'Start-ups « .com »', unit: 'part', y: 1996, pool: 2e6, f0: 20, vol: 0.85, story: 'Un site web, un logo, aucun bénéfice, et une entrée en bourse. Les profits, ce sera pour plus tard.' },
    { id: 'crypto', name: 'Cryptoactifs', unit: 'jeton', y: 2012, pool: 1e7, f0: 4, vol: 1.1, story: 'De l’argent sans banque, ou un tableur que personne ne contrôle. Les deux, selon le jour.' },
    { id: 'nft', name: 'Jetons de collection', unit: 'pièce', y: 2020, pool: 2e7, f0: 0.5, vol: 1.3, story: 'Le reçu d’une image que tout le monde peut copier. La rareté est dans le reçu, pas dans l’image.' },
    { id: 'ia', name: 'Parts de licornes IA', unit: 'part', y: 2023, pool: 8e7, f0: 300, vol: 0.7, story: 'La machine va tout faire. On investit des milliards aujourd’hui contre des bénéfices promis pour une date qui recule.' },
    { id: 'orbital', name: 'Concessions orbitales', unit: 'parcelle', y: 2041, pool: 4e8, f0: 1000, vol: 0.9, story: 'On vend des morceaux de ciel. Personne n’y est jamais allé, mais les titres de propriété, eux, s’échangent déjà.' },
    { id: 'memoire', name: 'Contrats de mémoire humaine', unit: 'contrat', y: 2058, pool: 2e9, f0: 5000, vol: 1.0, story: 'Louer la mémoire des vivants pour y stocker des données. Le dernier espace vierge à spéculer : l’intérieur des têtes.' },
  ];
  const ASSET = {};
  ASSETS.forEach((a, i) => { a.idx = i; ASSET[a.id] = a; });

  // ---------- recherche / outils du fonds ----------
  const TOOLS = [
    { id: 'desk', name: 'Salle des marchés', cost: 2e4, kind: 'auto', trig: (S) => S.trades >= 25, desc: 'Des traders passent les ordres pour vous, sans relâche. Débloque l’achat automatique.' },
    { id: 'levier', name: 'Compte sur marge', cost: 5e4, kind: 'lev', trig: (S) => S.aum >= 1e5, desc: 'Emprunter pour acheter plus. Vos gains sont multipliés. Vos pertes aussi, et le prêteur peut rappeler son argent au pire moment.' },
    { id: 'promo', name: 'Relations presse', cost: 8e4, kind: 'promo', trig: (S) => S.aum >= 2e5, desc: 'Des éditorialistes qui trouvent votre actif passionnant. Dépensez pour entretenir l’euphorie et attirer les épargnants.' },
    { id: 'momentum', name: 'Algorithme de tendance', cost: 2.5e5, kind: 'tool', trig: (S) => cur(S) && S.tools.desk, desc: 'Acheter ce qui monte parce que ça monte. L’euphorie grimpe plus vite quand le prix grimpe.' },
    { id: 'tranche', name: 'Titrisation', cost: 6e5, kind: 'tool', trig: (S) => S.aum >= 2e6, desc: 'Découper, mélanger et revendre le risque jusqu’à ce que plus personne ne sache ce qu’il détient. Les épargnants affluent même quand l’actif est douteux.' },
    { id: 'shill', name: 'Influenceurs', cost: 1.5e6, kind: 'tool', trig: (S) => S.tools.promo && S.assetsSeen >= 5, desc: 'Payer des inconnus pour dire à leurs abonnés d’acheter. L’euphorie monte plus haut, mais retombe plus brutalement.' },
    { id: 'quant', name: 'Modèles de risque', cost: 4e6, kind: 'tool', trig: (S) => S.tools.levier, desc: 'Des équations qui prouvent que tout va bien. Les appels de marge sont repoussés… jusqu’à ce qu’ils ne le soient plus.' },
    { id: 'lobby', name: 'Lobbying', cost: 2e7, kind: 'tool', trig: (S) => S.aum >= 5e7, desc: 'Des amis au ministère. En cas d’effondrement, l’État pourrait bien vous renflouer plutôt que vous laisser tomber.' },
    { id: 'hft', name: 'Trading haute fréquence', cost: 8e7, kind: 'tool', trig: (S) => S.tools.momentum && S.assetsSeen >= 7, desc: 'Acheter et revendre mille fois par seconde pour gratter un centime. Les commissions coulent toutes seules.' },
    { id: 'index', name: 'Fonds indiciels', cost: 3e8, kind: 'tool', trig: (S) => S.aum >= 2e8, desc: 'Vendre « le marché entier » aux épargnants. L’argent entre automatiquement, chaque mois, quoi qu’il arrive.' },
    // voie de sortie
    { id: 'prudence', name: 'Note de prudence', cost: 5e5, kind: 'exit', trig: (S) => S.cycle >= 1, desc: 'Avertir vos clients qu’un actif est surévalué. Vous gagnez moins, mais vous saurez reconnaître un sommet. Révèle l’euphorie réelle du marché.' },
    { id: 'fonds_ethique', name: 'Fonds patient', cost: 4e6, kind: 'exit', trig: (S) => S.tools.prudence && S.cycle >= 2, desc: 'Investir dans ce qui produit vraiment quelque chose. Rendements lents, mais l’argent de vos clients ne part jamais en fumée.' },
  ];
  const TOOL = {};
  TOOLS.forEach((t) => { TOOL[t.id] = t; });

  function newState() {
    return {
      v: 1, year: C.START_YEAR, month: 0, rt: 0, phase: 'intro', paused: false, speed: 1,
      cash: 5e4, aum: 0, debt: 0, units: 0, assetId: null,
      price: 0, fair: 0, sentiment: 0.1, peakPrice: 0, boughtAvg: 0,
      trades: 0, promoLevel: 0, leverTarget: 0, autoBuy: false,
      fees: 0, feesTotal: 0, realized: 0, investorPnL: 0, bailouts: 0,
      cycle: 0, crashCount: 0, assetsSeen: 1, maxNetWorth: 0, savers: 0, saversWiped: 0,
      tools: {}, flags: {}, timers: [], log: [], news: [], ending: null,
      hype: 0, fragility: 0, monthsUp: 0, lastPrice: 0,
      stats: { clicks: 0, exits: 0, topExits: 0, buysInCrash: 0, maxLeverage: 0, cyclesRidden: 0 },
      lastSave: Date.now(),
    };
  }

  function cur(S) { return S.assetId ? ASSET[S.assetId] : null; }

  function log(S, msg, kind) {
    S.log.unshift({ y: Math.floor(S.year), msg, kind: kind || '' });
    if (S.log.length > 100) S.log.length = 100;
  }
  function news(S, msg) {
    if (S.news[0] && S.news[0].msg === msg) return;
    S.news.unshift({ y: Math.floor(S.year), msg });
    if (S.news.length > 40) S.news.length = 40;
  }
  function later(S, months, msg, kind) { S.timers.push({ at: S.year + months / 12, msg, kind: kind || '' }); }

  // ---------- grandeurs dérivées ----------
  function derive(S) {
    const d = {};
    const a = cur(S);
    d.asset = a;
    d.holdings = S.units * S.price;
    d.netWorth = S.cash + d.holdings - S.debt;
    d.equity = d.cash = S.cash;
    // valeur « fondamentale » vs prix de marché
    d.fair = S.fair;
    d.over = S.fair > 0 ? S.price / S.fair : 1; // surévaluation (×)
    d.sentiment = S.sentiment;
    // commissions : 2 % de l'encours par an + 20 % des gains (perçu au fil de l'eau)
    d.feeRate = (0.02 / 12) * S.aum;
    // capacité d'emprunt : dépend de la valeur des titres détenus (marge)
    d.maxDebt = d.holdings * (S.tools.quant ? 0.85 : 0.6);
    d.leverRoom = Math.max(0, d.maxDebt - S.debt);
    d.marginCall = S.debt > d.maxDebt * 1.02;
    // epargnants exposés (en millions de personnes)
    d.savers = S.aum / 2.5e3;
    return d;
  }

  // ---------- prix et euphorie (le cœur réflexif) ----------
  // Le prix suit une « juste valeur » gonflée par l'euphorie. L'euphorie monte
  // quand le prix monte (momentum) et quand l'argent afflue, puis casse d'un coup.
  function step(S, dtMonths) {
    const a = cur(S);
    if (!a) return;
    const dt = dtMonths;
    const d = derive(S);

    // fondamentaux : dérive lente, un peu de bruit
    const drift = a.id === 'orbital' || a.id === 'memoire' ? 0.002 : 0.0015;
    S.fair *= Math.exp(drift * dt + (Math.random() - 0.5) * 0.01 * dt);

    // euphorie : momentum + hype achetée + afflux, moins la gravité
    const mom = clamp((S.price - S.lastPrice) / Math.max(S.lastPrice, 1e-9), -0.5, 0.5);
    const momK = S.tools.momentum ? 2.2 : 1.2;
    const inflowPush = 0.02 * Math.log10(1 + S.aum / 1e5);
    const gravity = 0.015 * (1 + S.sentiment) + 0.03 * Math.max(0, d.over - 3);
    let dS = (momK * mom + S.hype + inflowPush - gravity) * dt * 0.5;
    S.sentiment = clamp(S.sentiment + dS, 0, 1);
    S.hype *= Math.exp(-dt / 2);

    // fragilité : plus la bulle est tendue, plus elle casse facilement
    S.fragility = clamp(0.2 + 1.4 * Math.max(0, d.over - 1.5) / 6 + 0.3 * S.sentiment
      + (S.tools.shill ? 0.15 : 0) + 0.1 * Math.min(1, S.debt / Math.max(1, d.holdings)), 0, 1);

    // prix cible : juste valeur × prime d'euphorie × pression de vos achats
    const mania = 1 + 7 * Math.pow(S.sentiment, 1.8) * a.vol;
    const crowd = 1 + clamp(S.units * S.price / (a.pool * a.f0), 0, 3) * 0.4;
    const target = S.fair * mania * crowd;
    S.lastPrice = S.price;
    S.price += (target - S.price) * clamp(0.25 * dt, 0, 0.9);
    S.peakPrice = Math.max(S.peakPrice, S.price);
    if (S.price > S.lastPrice) S.monthsUp += dt; else S.monthsUp = 0;

    // krach : tirage déclenché par la fragilité, ou si l'euphorie s'effondre
    const crashP = Math.max(0, (S.fragility - 0.55)) * 0.12 * dt;
    if (!S.flags.crashing && (Math.random() < crashP || (S.sentiment < 0.12 && d.over > 2))) {
      triggerCrash(S, d);
    }
    if (S.flags.crashing) {
      S.sentiment = clamp(S.sentiment - 0.25 * dt, 0, 1);
      if (S.sentiment <= 0.05) { S.flags.crashing = false; S.fragility = 0.2; }
    }

    // afflux / reflux des épargnants (AUM), selon les rendements récents
    const ret = (S.price - S.lastPrice) / Math.max(S.lastPrice, 1e-9);
    const trust = clamp(0.5 + 3 * ret + 0.4 * (S.sentiment - 0.3)
      + (S.tools.tranche ? 0.15 : 0) + (S.tools.index ? 0.2 : 0) - (S.flags.crashing ? 1.2 : 0), 0, 1);
    const pull = S.tools.index ? 0.06 : 0.03;
    const inflow = pull * trust * (a.pool * a.f0) * (1 - S.aum / (a.pool * a.f0 * 1.2)) * dt;
    const redeem = S.flags.crashing ? 0.25 * S.aum * dt : 0.01 * S.aum * dt;
    S.aum = Math.max(0, S.aum + inflow - redeem);

    // commissions
    const fee = Math.max(0, d.feeRate * dt);
    S.cash += fee; S.fees = fee / dt; S.feesTotal += fee;

    // les épargnants gagnent ou perdent avec le prix
    S.investorPnL += S.aum * ret * dt;

    // intérêts de la dette
    if (S.debt > 0) { const i = S.debt * 0.05 / 12 * dt; S.cash -= i; }

    // achat automatique (salle des marchés) vers la cible de levier
    if (S.autoBuy && S.tools.desk && !S.flags.crashing) {
      const want = clamp(S.leverTarget, 0, 1);
      const targetHold = d.netWorth * (1 + want * 2);
      if (d.holdings < targetHold * 0.98) buy(S, Math.min(S.cash * 0.3 + (S.tools.levier ? d.leverRoom * 0.3 : 0), (targetHold - d.holdings)));
    }

    // appel de marge
    const d2 = derive(S);
    if (d2.marginCall && !S.flags.crashing) marginCall(S, d2);

    S.maxNetWorth = Math.max(S.maxNetWorth, d2.netWorth);
    S.savers = Math.max(S.savers, d2.savers);
  }

  function triggerCrash(S, d) {
    S.flags.crashing = true; S.crashCount++;
    S.stats.cyclesRidden++;
    const names = ['krach', 'correction', 'dégonflement', 'effondrement', 'panique'];
    news(S, `Le marché des « ${cur(S).name.toLowerCase()} » s’effondre. −${Math.round(clamp(40 + d.over * 8, 40, 92))} % en quelques semaines.`);
    log(S, `${names[Math.min(4, S.crashCount - 1) % 5][0].toUpperCase()}${names[Math.min(4, S.crashCount - 1) % 5].slice(1)} : l’euphorie se retourne.`, 'crash');
    // les épargnants perdent ; certains sont ruinés
    const wiped = d.savers * clamp(0.3 + 0.4 * (d.over - 1) / 4, 0.2, 0.8);
    S.saversWiped += wiped;
  }

  function marginCall(S, d) {
    // le prêteur liquide vos titres au pire prix
    const need = S.debt - d.maxDebt;
    const sellUnits = Math.min(S.units, (need / Math.max(S.price, 1e-9)) * 1.3);
    S.units -= sellUnits;
    S.debt -= sellUnits * S.price * 0.9; // vendu à perte
    S.cash -= sellUnits * S.price * 0.1;
    if (!S.flags.calledOnce) { S.flags.calledOnce = true; log(S, 'Appel de marge : le prêteur vend vos titres à votre place, au plus bas. C’est comme ça qu’on se réveille ruiné.', 'crash'); }
    if (S.debt > d.netWorth + d.holdings + 1) checkRuin(S);
  }

  // ---------- actions ----------
  function buy(S, euros) {
    const a = cur(S);
    if (!a || S.ending) return 0;
    euros = Math.max(0, euros);
    let fromCash = Math.min(euros, S.cash);
    let fromDebt = 0;
    const d = derive(S);
    if (euros > fromCash && S.tools.levier) { fromDebt = Math.min(euros - fromCash, d.leverRoom); }
    const spend = fromCash + fromDebt;
    if (spend < 1) return 0;
    const units = spend / S.price;
    S.boughtAvg = (S.boughtAvg * S.units + spend) / Math.max(S.units + units, 1e-9);
    S.units += units; S.cash -= fromCash; S.debt += fromDebt;
    if (S.flags.crashing) S.stats.buysInCrash++;
    S.hype += 0.004 * Math.log10(1 + spend); // acheter nourrit un peu l'euphorie
    if (S.debt > 0) S.stats.maxLeverage = Math.max(S.stats.maxLeverage, S.debt / Math.max(1, derive(S).netWorth));
    return units;
  }
  function sell(S, fraction) {
    if (!cur(S) || S.units <= 0 || S.ending) return 0;
    fraction = clamp(fraction, 0, 1);
    const units = S.units * fraction;
    const gross = units * S.price;
    // 20 % de commission de performance sur la plus-value
    const costBasis = units * S.boughtAvg;
    const gain = Math.max(0, gross - costBasis);
    const perf = gain * 0.2;
    S.units -= units;
    const repay = Math.min(S.debt, gross * 0.5);
    S.debt -= repay;
    S.cash += gross - repay - perf;
    S.fees += 0; S.feesTotal += perf; S.realized += gross - costBasis;
    if (fraction >= 0.5) {
      S.stats.exits++;
      if (S.price >= S.peakPrice * 0.8 && derive(S).over > 2) { S.stats.topExits++; log(S, 'Vous vendez près du sommet. Quelqu’un d’autre tiendra le mistigri.', 'you'); }
    }
    return gross;
  }
  function manualTrade(S) {
    if (!cur(S) || S.ending) return null;
    S.stats.clicks++; S.trades++;
    // un petit aller-retour : gratte une commission, nourrit un peu l'euphorie
    const edge = cur(S) ? S.aum * 0.0008 + S.price * 0.02 : 0;
    S.cash += edge; S.feesTotal += edge;
    S.hype += 0.01;
    S.sentiment = clamp(S.sentiment + 0.003, 0, 1);
    return { edge };
  }

  function switchAsset(S, id) {
    const a = ASSET[id];
    if (!a || S.ending) return false;
    if (S.assetId === id) return false;
    // liquider la position courante au prix du marché
    if (S.units > 0) sell(S, 1);
    S.assetId = id;
    S.price = a.f0 * (0.9 + Math.random() * 0.2);
    S.fair = a.f0; S.sentiment = 0.12; S.hype = 0; S.fragility = 0.2;
    S.peakPrice = S.price; S.lastPrice = S.price; S.boughtAvg = 0; S.units = 0; S.monthsUp = 0;
    S.cycle++; S.assetsSeen = Math.max(S.assetsSeen, a.idx + 1);
    S.flags.crashing = false;
    log(S, `Vous lancez un fonds « ${a.name} ». ${a.story}`, 'asset');
    if (S.cycle >= 2 && !S.flags.thistime) { S.flags.thistime = true; later(S, 2, 'Un éditorialiste : « Les anciennes règles ne s’appliquent plus. Cette fois, c’est différent. »', 'news'); }
    return true;
  }

  function tool(S, id) {
    const t = TOOL[id];
    if (!t || S.tools[id] || S.cash < t.cost || !toolVisible(S, t)) return false;
    S.cash -= t.cost; S.tools[id] = true;
    if (t.kind === 'auto') S.autoBuy = true;
    if (id === 'lobby') log(S, 'Vous dînez avec un conseiller du ministre. « L’État ne laissera jamais tomber un acteur de votre importance. »', 'you');
    if (id === 'fonds_ethique') log(S, 'Vous ouvrez un fonds patient. Vos clients gagneront moins, et dormiront mieux.', 'you');
    return true;
  }
  function toolVisible(S, t) { return !S.tools[t.id] && !S.ending && t.trig(S); }
  function visibleTools(S) { return TOOLS.filter((t) => toolVisible(S, t)); }
  function availableAssets(S) { return ASSETS.filter((a) => S.year >= a.y || a.idx <= S.assetsSeen); }

  function checkRuin(S) {
    const d = derive(S);
    if (d.netWorth > -1) return;
    if (S.tools.lobby && !S.flags.bailedOut) {
      S.flags.bailedOut = true; S.bailouts++;
      const aid = Math.max(5e6, S.debt * 1.2);
      S.cash += aid; S.debt = 0;
      news(S, 'L’État vous renfloue : « trop d’épargnants seraient touchés. » L’argent public éponge vos pertes.');
      log(S, `Renflouement de ${fmtShort(aid)}. Vos pertes deviennent celles de tout le monde.`, 'crash');
      S.flags.systemic = true;
      return;
    }
    S.ending = 'ruin';
  }

  function fmtShort(n) { const a = Math.abs(n); if (a >= 1e9) return (n / 1e9).toFixed(1) + ' Md€'; if (a >= 1e6) return (n / 1e6).toFixed(1) + ' M€'; if (a >= 1e3) return Math.round(n / 1e3) + ' k€'; return Math.round(n) + ' €'; }

  // ---------- récit ----------
  const ACH = [
    { id: 'first', name: 'Premier million', cond: (S, d) => d.netWorth >= 1e6 },
    { id: 'ten', name: 'Dix fois la mise', cond: (S, d) => d.over >= 10 },
    { id: 'exit', name: 'Sortie au sommet', cond: (S) => S.stats.topExits >= 1 },
    { id: 'ride', name: 'Monté et descendu', cond: (S) => S.stats.cyclesRidden >= 1 },
    { id: 'lev', name: 'Jusqu’au cou', cond: (S) => S.stats.maxLeverage >= 3 },
    { id: 'cycles3', name: 'Rien appris', cond: (S) => S.cycle >= 4 },
    { id: 'billion', name: 'Milliardaire', cond: (S, d) => d.netWorth >= 1e9 },
    { id: 'wipe', name: 'Dommages collatéraux', cond: (S) => S.saversWiped >= 1 },
    { id: 'bail', name: 'Trop gros', cond: (S) => S.bailouts >= 1 },
    { id: 'patient', name: 'L’argent patient', cond: (S) => !!S.tools.fonds_ethique },
    { id: 'clicks', name: 'Carnet d’ordres', cond: (S) => S.stats.clicks >= 400 },
  ];

  function story(S, d) {
    const once = (id, cond, fn) => { if (!S.flags['s_' + id] && cond) { S.flags['s_' + id] = true; fn(); } };
    once('start', true, () => { log(S, 'Vous ouvrez un petit fonds. Cinquante mille euros, et une conviction : le marché récompense l’audace.', 'you'); });
    once('aum1', S.aum >= 1e5, () => log(S, 'Les premiers épargnants vous confient leur argent. Ils ont vu vos rendements, pas vos risques.', 'you'));
    once('over3', d.over >= 3, () => news(S, `Les « ${cur(S).name.toLowerCase()} » valent trois fois leur valeur raisonnable. « Un nouveau paradigme », titre la presse.`));
    once('over8', d.over >= 8, () => log(S, 'Un vieux gérant vous écrit : « J’ai déjà vu ça. Vendez pendant qu’on vous achète encore. » Vous rangez la lettre.', 'news'));
    once('crash1', S.crashCount >= 1, () => { if (!S.tools.prudence) log(S, 'Après le krach, vous jurez qu’on ne vous y reprendra plus. Puis un nouvel actif apparaît.', 'you'); });
    once('big', d.savers >= 1, () => news(S, 'Un million d’épargnants sont désormais exposés à votre fonds, souvent sans le savoir : retraites, assurances-vie, livrets.'));
    once('systemic', S.flags.systemic, () => news(S, 'Les économistes parlent de « risque systémique ». Votre fonds est devenu trop gros pour qu’on le laisse tomber.'));
    once('prud', !!S.tools.prudence, () => log(S, 'Vous publiez votre première note de prudence. Un concurrent en rit : « La prudence ne paie pas de commissions. »', 'you'));
  }

  // ---------- fins ----------
  function checkEndings(S, d) {
    if (S.ending) return;
    // sortie volontaire : se retirer riche, sans avoir tout ruiné
    if (S.flags.wantRetire) { S.ending = (S.saversWiped < 0.5 && S.bailouts === 0) ? 'cashout' : 'cashout_dirty'; return; }
    if (S.flags.wantSym) { S.ending = 'patient'; return; }
    if (d.netWorth < -1) checkRuin(S);
    // la boucle sans fin : beaucoup de cycles, le jeu vous le fait remarquer
    if (S.cycle >= 6 && !S.flags.enough) { S.flags.enough = true; log(S, 'Un stagiaire vous demande : « À partir de combien d’argent est-ce qu’on arrête ? » Vous ne savez pas répondre.', 'you'); }
  }

  // ---------- tick ----------
  function tick(S, dtSec) {
    if (S.phase !== 'play' || S.paused || S.ending) return [];
    S.rt += dtSec;
    const months = (dtSec / C.SEC_PER_MONTH) * S.speed;
    let left = months;
    while (left > 0) {
      const st = Math.min(0.5, left); left -= st;
      step(S, st);
      S.month += st;
      while (S.month >= 12) { S.month -= 12; S.year++; monthlyYear(S); }
    }
    const d = derive(S);
    story(S, d);
    checkEndings(S, d);
    const out = [];
    for (const a of ACH) if (!S.flags['a_' + a.id] && a.cond(S, d)) { S.flags['a_' + a.id] = Math.floor(S.year); out.push({ type: 'ach', a }); }
    for (let i = S.timers.length - 1; i >= 0; i--) if (S.timers[i].at <= S.year) { const m = S.timers[i]; S.timers.splice(i, 1); (m.kind === 'news' ? news : log)(S, m.msg, m.kind); }
    return out;
  }
  function monthlyYear(S) { /* réservé : événements annuels */ }

  // ---------- commandes joueur exposées ----------
  const A = {
    start(S) { if (S.phase === 'intro') { S.phase = 'play'; switchAsset(S, ASSETS[0].id); } },
    trade(S) { return manualTrade(S); },
    buy(S, euros) { return buy(S, euros); },
    buyFrac(S, f) { const d = derive(S); return buy(S, (S.cash + (S.tools.levier ? d.leverRoom : 0)) * clamp(f, 0, 1)); },
    sell(S, f) { return sell(S, f); },
    sellAll(S) { return sell(S, 1); },
    promote(S, euros) { if (!S.tools.promo || S.ending) return false; euros = Math.min(euros, S.cash); if (euros < 1) return false; S.cash -= euros; S.hype += 0.05 * Math.log10(1 + euros / 1e4); S.promoLevel++; return true; },
    setLever(S, v) { if (S.tools.levier) S.leverTarget = clamp(+v, 0, 1); },
    toggleAuto(S) { if (S.tools.desk) S.autoBuy = !S.autoBuy; },
    setSpeed(S, v) { S.speed = v; S.paused = false; },
    pause(S) { S.paused = !S.paused; },
    tool(S, id) { return tool(S, id); },
    switchAsset(S, id) { return switchAsset(S, id); },
    retire(S) { S.flags.wantRetire = true; },
    symbiose(S) { if (S.tools.fonds_ethique) S.flags.wantSym = true; },
  };

  // ---------- sauvegarde ----------
  function save(S) { S.lastSave = Date.now(); try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) { /* indisponible */ } }
  function load() { try { const r = localStorage.getItem(C.SAVE_KEY); if (!r) return null; const S = Object.assign(newState(), JSON.parse(r)); S.stats = Object.assign(newState().stats, S.stats || {}); return S; } catch (e) { return null; } }
  function wipe() { try { localStorage.removeItem(C.SAVE_KEY); } catch (e) { /* rien */ } }

  root.Bulle = {
    C, ASSETS, ASSET, TOOLS, ACH, newState, derive, tick, A, cur,
    visibleTools, availableAssets, toolVisible, save, load, wipe, fmtShort,
  };
})(typeof window !== 'undefined' ? window : globalThis);
