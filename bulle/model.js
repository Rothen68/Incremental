'use strict';
// La Bulle — logique du jeu (aucune dépendance au DOM).
// Vous gérez un fonds. Vous gonflez des actifs, cycle après cycle,
// et chaque fois, tout le monde est sûr que « cette fois, c'est différent ».
(function (root) {
  const C = {
    SEC_PER_MONTH: 6,       // un mois de marché, en secondes réelles (vitesse ×1)
    PACE: 0.16,             // ralentit la montée des bulles (années, pas mois)
    SAVE_KEY: 'la-bulle-v1',
    START_YEAR: 1925,
  };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // mémoire entre les parties : fins découvertes et nombre de parties
  const META_KEY = 'la-bulle-meta-v1';
  const META = { runs: 0, endings: {} };
  try { Object.assign(META, JSON.parse(localStorage.getItem(META_KEY) || '{}')); } catch (e) { /* hors navigateur */ }
  function recordEnding(id) { META.runs++; META.endings[id] = true; try { localStorage.setItem(META_KEY, JSON.stringify(META)); } catch (e) { /* indisponible */ } }

  // ---------- classes d'actifs ----------
  // f0 : prix de départ ; cap : taille « raisonnable » du marché en € ; vol : excès d'euphorie possible.
  const ASSETS = [
    { id: 'bulbes', name: 'Bulbes de tulipe', unit: 'bulbe', y: 1925, f0: 1, cap: 2e5, vol: 1.0, story: 'Un oignon de fleur qui peut valoir une maison. On en vend avant même qu’ils aient poussé.' },
    { id: 'rail', name: 'Actions de chemins de fer', unit: 'action', y: 1928, f0: 12, cap: 5e6, vol: 0.6, story: 'Le progrès a des rails. Chaque ligne promet de relier deux villes ; parfois elle existe vraiment.' },
    { id: 'radio', name: 'Valeurs de l’électricité', unit: 'titre', y: 1929, f0: 40, cap: 6e7, vol: 0.8, story: 'La radio, l’électricité, l’avenir. On achète à crédit, avec 10 % de couverture. Rien ne peut mal tourner.' },
    { id: 'japon', name: 'Terrains du centre de Tokyo', unit: 'parcelle', y: 1989, f0: 90, cap: 2e8, vol: 1.0, story: 'On dit que le terrain sous le palais impérial vaut plus que toute la Californie. On emprunte contre la terre, et la terre ne peut que monter.' },
    { id: 'dotcom', name: 'Start-ups « .com »', unit: 'part', y: 1997, f0: 20, cap: 6e8, vol: 1.1, story: 'Un site web, un logo, aucun bénéfice, et une entrée en bourse. Les profits, ce sera pour plus tard.' },
    { id: 'immo', name: 'Crédits immobiliers', unit: 'lot', y: 2004, f0: 120, cap: 2e9, vol: 0.5, story: 'La pierre ne baisse jamais. On prête à tout le monde, on découpe les créances en tranches, on les note AAA.' },
    { id: 'crypto', name: 'Cryptoactifs', unit: 'jeton', y: 2013, f0: 4, cap: 6e9, vol: 1.3, story: 'De l’argent sans banque, ou un tableur que personne ne contrôle. Les deux, selon le jour.' },
    { id: 'nft', name: 'Jetons de collection', unit: 'pièce', y: 2021, f0: 0.5, cap: 1e10, vol: 1.5, story: 'Le reçu d’une image que tout le monde peut copier. La rareté est dans le reçu, pas dans l’image.' },
    { id: 'spac', name: 'Sociétés-coquilles (SPAC)', unit: 'part', y: 2021, f0: 10, cap: 2.5e10, vol: 1.3, story: 'Une entreprise vide, cotée en bourse, qui promet de racheter « la pépite de demain ». On vend le rêve avant de savoir lequel.' },
    { id: 'ia', name: 'Parts de licornes IA', unit: 'part', y: 2024, f0: 300, cap: 8e10, vol: 0.9, story: 'La machine va tout faire. On investit des milliards aujourd’hui contre des bénéfices promis pour une date qui recule.' },
    { id: 'orbital', name: 'Concessions orbitales', unit: 'parcelle', y: 2042, f0: 1000, cap: 5e11, vol: 1.1, story: 'On vend des morceaux de ciel. Personne n’y est jamais allé, mais les titres de propriété, eux, s’échangent déjà.' },
    { id: 'memoire', name: 'Contrats de mémoire humaine', unit: 'contrat', y: 2060, f0: 5000, cap: 3e12, vol: 1.2, story: 'Louer la mémoire des vivants pour y stocker des données. Le dernier espace vierge où spéculer : l’intérieur des têtes.' },
  ];
  const ASSET = {};
  ASSETS.forEach((a, i) => { a.idx = i; ASSET[a.id] = a; });

  // ---------- outils du fonds ----------
  const TOOLS = [
    { id: 'desk', name: 'Salle des marchés', cost: 1.5e4, kind: 'auto', trig: (S) => S.trades >= 20, desc: 'Des traders passent les ordres pour vous, sans relâche. Débloque l’achat automatique vers une cible d’exposition.' },
    { id: 'promo', name: 'Relations presse', cost: 4e4, kind: 'promo', trig: (S) => S.aum >= 6e4, desc: 'Des éditorialistes qui trouvent votre actif passionnant. Dépensez pour entretenir l’euphorie et attirer les épargnants.' },
    { id: 'levier', name: 'Compte sur marge', cost: 8e4, kind: 'lev', trig: (S) => S.aum >= 2e5, desc: 'Emprunter pour acheter plus. Vos gains sont multipliés. Vos pertes aussi, et le prêteur peut rappeler son argent au pire moment.' },
    { id: 'momentum', name: 'Algorithme de tendance', cost: 2e5, kind: 'tool', trig: (S) => S.tools.desk && S.cycle >= 1, desc: 'Acheter ce qui monte parce que ça monte. L’euphorie grimpe plus vite, et plus haut.' },
    { id: 'tranche', name: 'Titrisation', cost: 7e5, kind: 'tool', trig: (S) => S.aum >= 1.5e6, desc: 'Découper, mélanger et revendre le risque jusqu’à ce que plus personne ne sache ce qu’il détient. Les épargnants affluent même quand l’actif est douteux.' },
    { id: 'shill', name: 'Influenceurs', cost: 2e6, kind: 'tool', trig: (S) => S.tools.promo && S.assetsSeen >= 4, desc: 'Payer des inconnus pour dire à leurs abonnés d’acheter. L’euphorie monte plus haut, mais la bulle devient plus fragile.' },
    { id: 'quant', name: 'Modèles de risque', cost: 5e6, kind: 'tool', trig: (S) => S.tools.levier && S.cycle >= 2, desc: 'Des équations qui prouvent que tout va bien. Vous pouvez emprunter beaucoup plus avant l’appel de marge.' },
    { id: 'pension', name: 'Mandat de caisses de retraite', cost: 1.2e7, kind: 'tool', trig: (S) => S.aum >= 8e6 && S.cycle >= 2, desc: 'Des caisses de retraite vous confient des milliards : encours bien plus élevés, plus stables dans la tempête. Mais ce sont les économies de millions de retraités. Un krach les ruine, et si vous tombez, on ne vous laissera pas tomber seul.' },
    { id: 'lobby', name: 'Lobbying', cost: 4e7, kind: 'tool', trig: (S) => S.aum >= 3e7, desc: 'Des amis au ministère. En cas d’effondrement, l’État pourrait vous renflouer plutôt que vous laisser tomber.' },
    { id: 'index', name: 'Fonds indiciels', cost: 2e8, kind: 'tool', trig: (S) => S.aum >= 1.5e8, desc: 'Vendre « le marché entier » aux épargnants. L’argent entre automatiquement, chaque mois, quoi qu’il arrive.' },
    // voie de sortie
    { id: 'prudence', name: 'Note de prudence', cost: 3e5, kind: 'exit', trig: (S) => S.crashCount >= 1 || META.runs >= 1, desc: 'Avertir vos clients qu’un actif est surévalué. Vous gagnez un peu moins, mais la vraie valeur et la surévaluation deviennent visibles en permanence.' },
    { id: 'patient', name: 'Fonds patient', cost: 5e6, kind: 'exit', trig: (S) => S.tools.prudence && S.cycle >= 2, desc: 'Investir dans ce qui produit vraiment quelque chose. Commissions +30 %, et vos krachs ruinent trois fois moins d’épargnants. Ouvre une autre manière de finir.' },
  ];
  const TOOL = {};
  TOOLS.forEach((t) => { TOOL[t.id] = t; });

  function newState() {
    return {
      v: 1, year: C.START_YEAR, month: 0, rt: 0, phase: 'intro', paused: false, speed: 1,
      cash: 5e4 * (1 + 0.25 * Math.min(4, META.runs)), aum: 0, debt: 0, units: 0, assetId: null,
      price: 0, fair: 0, sentiment: 0.1, peakPrice: 0, boughtAvg: 0, lastPrice: 0,
      trades: 0, promoLevel: 0, leverTarget: 0, autoBuy: false,
      feesTotal: 0, realized: 0, investorPnL: 0, bailouts: 0,
      cycle: 0, crashCount: 0, assetsSeen: 1, maxNetWorth: 0, saversWiped: 0,
      hype: 0, fragility: 0.15, crashCooldown: 0, crashT: 0, tension: 0, crashThreshold: 1.2, burned: {},
      rate: 2.5, rateUp: false, rateTimer: 30, heat: 0, investigations: 0, fines: 0, law: 0,
      tools: {}, flags: {}, timers: [], log: [], news: [], ending: null,
      stats: { clicks: 0, exits: 0, topExits: 0, buysInCrash: 0, maxLeverage: 0, cyclesRidden: 0, promoSpend: 0 },
      lastSave: Date.now(),
    };
  }
  function cur(S) { return S.assetId ? ASSET[S.assetId] : null; }

  function log(S, msg, kind) { S.log.unshift({ y: Math.floor(S.year), msg, kind: kind || '' }); if (S.log.length > 100) S.log.length = 100; }
  function news(S, msg) { if (S.news[0] && S.news[0].msg === msg) return; S.news.unshift({ y: Math.floor(S.year), msg }); if (S.news.length > 40) S.news.length = 40; }
  function later(S, months, msg, kind) { S.timers.push({ at: S.year + months / 12, msg, kind: kind || '' }); }

  // ---------- grandeurs dérivées ----------
  function derive(S) {
    const d = {};
    const a = cur(S);
    d.asset = a;
    d.holdings = S.units * S.price;
    d.netWorth = S.cash + d.holdings - S.debt;
    d.over = S.fair > 0 ? S.price / S.fair : 1;
    d.feeRate = (0.02 / 12) * S.aum * (S.tools.prudence ? 0.8 : 1) * (S.tools.patient ? 1.3 : 1) * (S.law >= 2 ? (S.tools.lobby ? 0.85 : 0.7) : 1);
    d.maxDebt = d.holdings * (S.tools.quant ? 1.5 : 0.6);
    const lawF = S.law === 0 ? 1 : S.law === 1 ? (S.tools.lobby ? 0.75 : 0.5) : (S.tools.lobby ? 0.5 : 0.3);
    d.lawF = lawF;
    d.leverRoom = Math.max(0, d.maxDebt * lawF - S.debt); // la loi limite les nouveaux prêts, pas les anciens
    // ce que le joueur accepte d'emprunter : à 0 %, jamais rien ; à 100 %, jusqu'à deux fois sa valeur nette
    d.borrowRoom = Math.max(0, Math.min(d.leverRoom, d.netWorth * 2 * S.leverTarget - S.debt));
    d.marginCall = S.debt > d.maxDebt * 1.03 && d.holdings > 0;
    d.burned = a ? !!S.burned[a.id] : false;
    d.capEff = a ? a.cap * (d.burned ? 0.12 : 1) : 0;
    d.savers = S.aum / 2500 * (S.tools.pension ? 1.8 : 1); // épargnants exposés (les retraités comptent double)
    d.leverage = d.netWorth > 0 ? S.debt / d.netWorth : 0;
    d.crashing = !!S.flags.crashing;
    return d;
  }

  // ---------- cœur réflexif : prix + euphorie ----------
  function step(S, dt) {
    const a = cur(S);
    if (!a) return;
    // fondamentaux : dérive lente
    S.fair *= Math.exp(0.0016 * dt + (Math.random() - 0.5) * 0.006 * dt);
    const over = S.fair > 0 ? S.price / S.fair : 1;
    const d0 = derive(S);
    const mom = clamp((S.price - S.lastPrice) / Math.max(S.lastPrice, 1e-9), -0.3, 0.3);

    // macro : la banque centrale alterne argent facile et resserrement
    S.rateTimer -= dt;
    const oldRate = S.rate;
    if (S.rateTimer <= 0) {
      S.rateUp = !S.rateUp; S.rateTimer = 28 + Math.random() * 40;
      news(S, S.rateUp ? 'La banque centrale relève ses taux pour freiner l’inflation. L’argent facile, c’est fini.' : 'La banque centrale baisse ses taux pour soutenir l’économie. L’argent redevient bon marché.');
    }
    S.rate += ((S.rateUp ? 6 : 1.5) - S.rate) * clamp(0.04 * dt, 0, 0.5);
    const dRate = (S.rate - oldRate) / Math.max(dt, 1e-6);

    if (S.flags.crashing) {
      S.sentiment = Math.max(0, S.sentiment - 0.55 * dt);
      S.hype = 0;
      const floor = S.fair * 0.7;
      const prev = S.price;
      S.price += (floor - S.price) * clamp(0.5 * dt, 0, 0.9);
      S.lastPrice = prev;
      S.aum = Math.max(0, S.aum - (S.tools.pension ? 0.2 : 0.35) * S.aum * dt);
      S.crashT += dt;
      if (S.debt > 0) S.cash -= S.debt * (S.rate + 1.5) / 1200 * dt;
      const dc = derive(S);
      if (dc.marginCall) marginCall(S, dc);
      if (S.sentiment <= 0.08 && S.price <= S.fair * 1.12) { S.flags.crashing = false; S.fragility = 0.15; S.crashCooldown = 1.2; }
      if (derive(S).netWorth < -1) checkRuin(S);
      return;
    }

    // euphorie : momentum + hype achetée + auto-renforcement logistique + afflux − gravité
    const momK = S.tools.momentum ? 2.2 : 1.3;
    const burned = !!S.burned[a.id];
    const self = (burned ? 0.35 : 0.9) * S.sentiment * (1 - S.sentiment);
    const inflowPush = 0.015 * Math.log10(1 + S.aum / 3e4);
    const grav = (0.02 + 0.07 * Math.max(0, over - 2.5)) * (0.4 + S.sentiment) + 0.012 * (S.rate - 3);
    S.sentiment = clamp(S.sentiment + (momK * mom + S.hype + self + inflowPush - grav) * C.PACE * dt, 0, 1);
    S.hype *= Math.exp(-dt / 1.5);
    if (S.crashCooldown > 0) S.crashCooldown -= dt;

    // fragilité
    S.fragility = clamp(0.1 + 0.11 * Math.max(0, over - 2) + 0.35 * S.sentiment
      + (S.tools.shill ? 0.18 : 0) + 0.15 * Math.min(1, S.debt / Math.max(1, d0.holdings)), 0, 1);

    // prix cible
    const capEff = a.cap * (burned ? 0.12 : 1);
    const mania = 1 + (burned ? 2.5 : 10) * Math.pow(S.sentiment, 1.9) * a.vol;
    const crowd = 1 + clamp(d0.holdings / capEff, 0, 2) * 0.35;
    const target = S.fair * mania * crowd;
    const prev = S.price;
    S.price += (target - S.price) * clamp(0.3 * C.PACE * dt, 0, 0.9);
    S.lastPrice = prev;
    S.peakPrice = Math.max(S.peakPrice, S.price);

    // tension : le krach se construit, puis éclate — on peut le voir venir
    if (S.fragility > 0.55) S.tension += (S.fragility - 0.55) * C.PACE * dt; else S.tension = Math.max(0, S.tension - 0.1 * dt);
    if (dRate > 0.02 && S.sentiment > 0.45) S.tension += 0.05 * dt; // le resserrement fragilise les bulles
    const overNow = S.fair > 0 ? S.price / S.fair : 1;
    const rollOver = S.sentiment > 0.6 && mom < -0.01 && overNow > 3; // l'euphorie se retourne
    if (S.crashCooldown <= 0 && (S.tension > S.crashThreshold || overNow > 16 || (rollOver && Math.random() < 0.25 * dt + 0.02))) {
      triggerCrash(S, derive(S)); return;
    }

    // afflux / reflux des épargnants
    const ret = (S.price - prev) / Math.max(prev, 1e-9);
    const trust = clamp(0.4 + 5 * ret + 0.5 * (S.sentiment - 0.3) + (S.tools.tranche ? 0.15 : 0) + (S.tools.index ? 0.2 : 0), 0, 1);
    const pull = (S.tools.index ? 0.05 : 0.025) * (S.tools.promo ? 1.3 : 1);
    const capEff2 = a.cap * (burned ? 0.12 : 1);
    const inflow = pull * trust * capEff2 * (1 - S.aum / (capEff2 * 0.9)) * C.PACE * dt * clamp(1 + (3 - S.rate) * 0.06, 0.7, 1.2) * (S.tools.pension ? 2.2 : 1);
    S.aum = Math.max(0, S.aum + inflow);
    S.investorPnL += S.aum * ret * dt;

    // commissions, intérêts
    const d = derive(S);
    const fee = Math.max(0, d.feeRate * dt);
    S.cash += fee; S.feesTotal += fee;
    if (S.debt > 0) S.cash -= S.debt * (S.rate + 1.5) / 1200 * dt;

    // régulateur : l'attention monte avec les pratiques douteuses
    const hg = (S.tools.shill ? 0.006 : 0) + (S.tools.tranche ? 0.004 : 0) + (S.hype > 0.02 ? 0.003 : 0) + Math.min(3, d.leverage) * 0.003 + (S.saversWiped > 0 ? 0.002 : 0);
    S.heat = clamp(S.heat + (hg * (S.tools.lobby ? 0.4 : 1) - 0.004) * dt, 0, 1.2);
    if (S.heat >= 1) investigate(S, d);
    if (S.law < 1 && S.saversWiped >= 2e6) lawPass(S, 1);
    else if (S.law === 1 && S.saversWiped >= 3e7) lawPass(S, 2);

    // achat automatique vers la cible d'exposition
    if (S.autoBuy && S.tools.desk) {
      const want = clamp(S.leverTarget, 0, 1);
      const targetHold = Math.max(0, d.netWorth) * (1 + want * 2);
      if (d.holdings < targetHold * 0.97) buy(S, Math.min(S.cash * 0.25 + (S.tools.levier ? d.borrowRoom * 0.25 : 0), targetHold - d.holdings));
    }
    const d2 = derive(S);
    if (d2.marginCall) marginCall(S, d2);
    S.maxNetWorth = Math.max(S.maxNetWorth, d2.netWorth);
  }

  function lawPass(S, lvl) {
    S.law = lvl;
    const soft = !!S.tools.lobby;
    if (lvl === 1) {
      news(S, soft ? 'Le Parlement plafonne l’effet de levier des fonds. Après un long travail de couloir, le plafond est plus souple que prévu.' : 'Le Parlement plafonne l’effet de levier des fonds : « plus jamais ça ».');
      log(S, 'Nouvelle loi : vous ne pouvez plus emprunter autant qu’avant. Vos dettes existantes ne sont pas touchées.', 'crash');
    } else {
      news(S, soft ? 'Une taxe sur les transactions financières est votée, avec de nombreuses exemptions.' : 'Une taxe sur les transactions financières est votée. Vos commissions fondent.');
      log(S, 'Seconde loi : vos commissions sont taxées.', 'crash');
    }
  }

  function investigate(S, d) {
    S.heat = 0.3; S.investigations++;
    if (S.tools.lobby && Math.random() < 0.5) { news(S, 'Le régulateur classe l’enquête sans suite. Vos avocats sont chers, mais efficaces.'); return; }
    const fine = Math.max(5e4, 0.12 * Math.max(0, d.netWorth));
    S.cash -= fine; S.fines += fine;
    news(S, `Le régulateur ouvre une enquête sur vos pratiques et vous inflige ${fmtShort(fine)} d’amende.`);
    log(S, `Amende de ${fmtShort(fine)}. Vous la passez en « frais de fonctionnement ».`, 'crash');
  }

  function triggerCrash(S, d) {
    S.flags.crashing = true; S.crashCount++; S.crashT = 0; S.tension = 0; S.stats.cyclesRidden++;
    if (S.tools.pension) { S.heat = Math.min(1.1, S.heat + 0.15); news(S, 'Des caisses de retraite perdent une part de leurs réserves dans l’effondrement. Des retraités se demandent pourquoi leur argent était là.'); }
    if (cur(S)) S.burned[cur(S).id] = true;
    const over = d.over;
    const drop = Math.round(clamp(40 + over * 7, 40, 92));
    news(S, `Krach : le marché des « ${cur(S).name.toLowerCase()} » s’effondre. −${drop} % en quelques semaines.`);
    const lead = ['Le sommet était un mirage.', 'Tout le monde voulait vendre en même temps.', 'Les acheteurs ont disparu d’un coup.', 'La musique s’est arrêtée.'][S.crashCount % 4];
    log(S, `Krach n°${S.crashCount}. ${lead} L’euphorie se retourne.`, 'crash');
    const wiped = d.savers * clamp(0.25 + 0.5 * (over - 1) / 6, 0.2, 0.85) * (S.tools.patient ? 0.35 : 1);
    S.saversWiped += wiped; // nombre de personnes
    if (!S.tools.prudence && S.crashCount === 1) later(S, 1, 'Vous auriez pu voir venir ce krach. Une « note de prudence » vous le montrerait, la prochaine fois.', 'you');
  }

  function marginCall(S, d) {
    const need = S.debt - d.maxDebt;
    if (need <= 0 || S.units <= 0) { if (derive(S).netWorth < -1) checkRuin(S); return; }
    const sellUnits = Math.min(S.units, (need / Math.max(S.price, 1e-9)) * 1.3);
    S.units -= sellUnits;
    S.debt -= sellUnits * S.price * 0.9;
    S.cash -= sellUnits * S.price * 0.1;
    if (!S.flags.calledOnce) { S.flags.calledOnce = true; log(S, 'Appel de marge : le prêteur vend vos titres à votre place, au plus bas. C’est comme ça qu’on se réveille ruiné.', 'crash'); }
    if (derive(S).netWorth < -1) checkRuin(S);
  }

  // ---------- actions ----------
  function buy(S, euros) {
    if (!cur(S) || S.ending) return 0;
    euros = Math.max(0, euros);
    const fromCash = Math.min(euros, Math.max(0, S.cash));
    const d = derive(S);
    const fromDebt = (euros > fromCash && S.tools.levier) ? Math.min(euros - fromCash, d.borrowRoom) : 0;
    const spend = fromCash + fromDebt;
    if (spend < 1 || S.price <= 0) return 0;
    const units = spend / S.price;
    S.boughtAvg = (S.boughtAvg * S.units + spend) / Math.max(S.units + units, 1e-9);
    S.units += units; S.cash -= fromCash; S.debt += fromDebt;
    if (S.flags.crashing) S.stats.buysInCrash++;
    S.hype += 0.006 * Math.log10(1 + spend);
    S.stats.maxLeverage = Math.max(S.stats.maxLeverage, derive(S).leverage);
    return units;
  }
  function sell(S, fraction) {
    if (!cur(S) || S.units <= 0 || S.ending) return 0;
    fraction = clamp(fraction, 0, 1);
    const units = S.units * fraction;
    const gross = units * S.price;
    const costBasis = units * S.boughtAvg;
    const perf = Math.max(0, gross - costBasis) * 0.2;
    S.units -= units;
    const repay = Math.min(S.debt, gross * 0.6);
    S.debt -= repay;
    S.cash += gross - repay - perf;
    S.feesTotal += perf; S.realized += gross - costBasis;
    if (fraction >= 0.5) {
      S.stats.exits++;
      if (S.peakPrice > 0 && S.price >= S.peakPrice * 0.8 && derive(S).over > 2.5) { S.stats.topExits++; log(S, 'Vous vendez près du sommet. Quelqu’un d’autre tiendra le mistigri.', 'you'); }
    }
    return gross;
  }
  function manualTrade(S) {
    if (!cur(S) || S.ending) return null;
    S.stats.clicks++; S.trades++;
    const edge = S.aum * 0.0006 + S.price * 0.015 + 20;
    S.cash += edge; S.feesTotal += edge;
    S.hype += 0.012;
    S.sentiment = clamp(S.sentiment + 0.004, 0, 1);
    return { edge };
  }
  function switchAsset(S, id) {
    const a = ASSET[id];
    if (!a || S.ending || S.assetId === id) return false;
    const cu = cur(S);
    if (cu && !S.burned[cu.id]) {
      if (S.sentiment < 0.3) return false; // encore calme : rien à fuir, rien à récolter
      // partir d'un marché gonflé donne le signal : il s'effondre derrière vous, et vos épargnants le paient
      if (S.units > 0) sell(S, 1);
      triggerCrash(S, derive(S));
      S.aum *= 0.6;
      log(S, 'Votre départ donne le signal : la foule vend à son tour, et le marché que vous avez gonflé s’effondre derrière vous.', 'crash');
    }
    if (S.units > 0) sell(S, 1);
    S.assetId = id;
    S.price = a.f0 * (0.9 + Math.random() * 0.2);
    S.fair = a.f0; S.sentiment = 0.12; S.hype = 0; S.fragility = 0.15; S.crashCooldown = 0; S.crashT = 0;
    S.peakPrice = S.price; S.lastPrice = S.price; S.boughtAvg = 0; S.units = 0;
    S.tension = 0; S.crashThreshold = 0.8 + Math.random() * 1.0;
    S.cycle++; S.assetsSeen = Math.max(S.assetsSeen, a.idx + 1); S.flags.crashing = false;
    if (a.y > S.year) { S.year = a.y; S.month = 0; } // le calendrier suit l'époque du marché
    log(S, `Nouveau fonds : « ${a.name} ». ${a.story}`, 'asset');
    if (S.cycle >= 2 && !S.flags.thistime) { S.flags.thistime = true; later(S, 2, 'Un éditorialiste : « Les anciennes règles ne s’appliquent plus. Cette fois, c’est différent. »', 'news'); }
    return true;
  }
  function tool(S, id) {
    const t = TOOL[id];
    if (!t || S.tools[id] || S.cash < t.cost || !toolVisible(S, t)) return false;
    S.cash -= t.cost; S.tools[id] = true;
    if (t.kind === 'auto') S.autoBuy = true;
    if (id === 'lobby') log(S, 'Vous dînez avec un conseiller du ministre. « L’État ne laissera jamais tomber un acteur de votre importance. »', 'you');
    if (id === 'patient') log(S, 'Vous ouvrez un fonds patient. Vos clients gagneront moins, et dormiront mieux.', 'you');
    return true;
  }
  function toolVisible(S, t) { return !S.tools[t.id] && !S.ending && t.trig(S); }
  function visibleTools(S) { return TOOLS.filter((t) => toolVisible(S, t)); }
  function availableAssets(S) { return ASSETS.filter((a) => a.idx <= S.assetsSeen); }

  function checkRuin(S) {
    if (derive(S).netWorth > -1) return;
    if ((S.tools.lobby || (S.tools.pension && S.aum > 5e7)) && S.bailouts < 3) {
      S.bailouts++;
      const aid = Math.max(5e6, S.debt * 1.3);
      S.cash += aid; S.debt = 0;
      S.heat = Math.min(1.1, S.heat + 0.4); // l'opinion et le régulateur n'oublient pas
      if (S.bailouts === 2) later(S, 1, 'Le ministre vous le dit sans détour : « La prochaine fois, il n’y aura pas de prochaine fois. »', 'news');
      news(S, 'L’État vous renfloue : « trop d’épargnants seraient touchés. » L’argent public éponge vos pertes.');
      log(S, `Renflouement de ${fmtShort(aid)}. Vos pertes deviennent celles de tout le monde.`, 'crash');
      S.flags.systemic = true;
      return;
    }
    S.ending = 'ruin';
  }

  // Indices à interpréter : ce que dit le monde avant un krach
  function signals(S, d) {
    const out = [];
    if (!cur(S)) return out;
    if (S.sentiment > 0.45) out.push('Vos proches ne parlent plus que de ce marché.');
    if (S.sentiment > 0.7) out.push('Un chauffeur de taxi vous donne un conseil d’investissement.');
    if (d.over > 4) out.push('Les analystes ne parlent plus de rendement, mais de « potentiel ».');
    if (S.rateUp && S.sentiment > 0.5) out.push('Les taux montent : l’argent facile se raréfie.');
    if (S.tools.prudence && S.tension > 0.55 * S.crashThreshold) out.push('Des initiés commencent à vendre discrètement.');
    if (S.tools.prudence && d.over > 8) out.push('Vos propres modèles disent que ce prix est absurde.');
    return out;
  }

  function fmtShort(n) {
    const a = Math.abs(n), sg = n < 0 ? '−' : '';
    if (a >= 1e15) { const e = Math.floor(Math.log10(a)); return sg + (a / Math.pow(10, e)).toFixed(1).replace('.', ',') + '·10' + supEx(e) + ' €'; }
    if (a >= 1e12) return sg + (a / 1e12).toFixed(2) + ' Bn€';
    if (a >= 1e9) return sg + (a / 1e9).toFixed(2) + ' Md€';
    if (a >= 1e6) return sg + (a / 1e6).toFixed(2) + ' M€';
    if (a >= 1e3) return sg + Math.round(a / 1e3) + ' k€';
    return sg + Math.round(a) + ' €';
  }
  function supEx(e) { const m = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }; return String(e).split('').map((c) => m[c] || c).join(''); }

  // ---------- succès ----------
  const ACH = [
    { id: 'first', name: 'Premier million', cond: (S, d) => d.netWorth >= 1e6 },
    { id: 'ten', name: 'Dix fois la valeur', cond: (S, d) => d.over >= 10 },
    { id: 'exit', name: 'Sortie au sommet', cond: (S) => S.stats.topExits >= 1 },
    { id: 'ride', name: 'Monté puis descendu', cond: (S) => S.crashCount >= 1 },
    { id: 'lev', name: 'Jusqu’au cou', cond: (S) => S.stats.maxLeverage >= 3 },
    { id: 'cycles', name: 'Rien appris', cond: (S) => S.cycle >= 5 },
    { id: 'billion', name: 'Milliardaire', cond: (S, d) => d.netWorth >= 1e9 },
    { id: 'wipe', name: 'Dommages collatéraux', cond: (S) => S.saversWiped >= 1e6 },
    { id: 'bail', name: 'Trop gros pour tomber', cond: (S) => S.bailouts >= 1 },
    { id: 'patient', name: 'L’argent patient', cond: (S) => !!S.tools.patient },
    { id: 'clicks', name: 'Carnet d’ordres', cond: (S) => S.stats.clicks >= 400 },
    { id: 'probe', name: 'Sous enquête', cond: (S) => S.investigations >= 1 },
    { id: 'pens', name: 'L’argent des retraités', cond: (S) => !!S.tools.pension },
    { id: 'law', name: 'Il y a désormais une loi', cond: (S) => S.law >= 1 },
    { id: 'all', name: 'Tout vu, rien retenu', cond: (S) => S.assetsSeen >= ASSETS.length },
  ];

  function story(S, d) {
    const once = (id, cond, fn) => { if (!S.flags['s_' + id] && cond) { S.flags['s_' + id] = true; fn(); } };
    once('start', true, () => log(S, 'Vous ouvrez un petit fonds. Cinquante mille euros, et une conviction : le marché récompense l’audace.', 'you'));
    once('aum1', S.aum >= 1e5, () => log(S, 'Les premiers épargnants vous confient leur argent. Ils ont vu vos rendements, pas vos risques.', 'you'));
    once('over3', d.over >= 3, () => news(S, `Les « ${cur(S).name.toLowerCase()} » valent trois fois leur valeur raisonnable. « Nouveau paradigme », titre la presse économique.`));
    once('over8', d.over >= 8, () => log(S, 'Un vieux gérant vous écrit : « J’ai déjà vu ça. Vendez pendant qu’on vous achète encore. » Vous rangez la lettre.', 'news'));
    once('big', d.savers >= 1e6, () => news(S, 'Des millions d’épargnants sont désormais exposés à votre fonds, souvent sans le savoir : retraites, assurances-vie, livrets.'));
    once('systemic', S.flags.systemic, () => news(S, 'Les économistes parlent de « risque systémique ». Votre fonds est devenu trop gros pour qu’on le laisse tomber.'));
    once('prud', !!S.tools.prudence, () => log(S, 'Vous publiez votre première note de prudence. Un concurrent en rit : « La prudence ne paie pas de commissions. »', 'you'));
    once('enough', S.cycle >= 6, () => log(S, 'Un stagiaire vous demande : « À partir de combien d’argent est-ce qu’on arrête ? » Vous ne savez pas répondre.', 'you'));
  }

  function checkEndings(S, d) {
    if (S.ending) return;
    if (S.flags.wantRetire) { S.ending = (S.saversWiped < 1e6 && S.bailouts === 0) ? 'cashout' : 'cashout_dirty'; return; }
    if (S.flags.wantSym && S.tools.patient) { S.ending = 'patient'; return; }
    if (S.flags.wantForever) { S.ending = 'forever'; return; }
    if (d.netWorth < -1) checkRuin(S);
    const last = ASSETS[ASSETS.length - 1];
    if (S.burned[last.id] && !S.flags.lastBurned) { S.flags.lastBurned = true; log(S, 'Vous avez gonflé puis crevé le dernier marché imaginable. Il n’y a plus rien de nouveau à vendre… pour l’instant. Vos équipes planchent déjà sur le suivant.', 'you'); }
  }

  function tick(S, dtSec) {
    if (S.phase !== 'play' || S.paused || S.ending) return [];
    S.rt += dtSec;
    let left = (dtSec / C.SEC_PER_MONTH) * S.speed;
    while (left > 0) {
      const st = Math.min(0.4, left); left -= st;
      step(S, st);
      S.month += st;
      while (S.month >= 12) { S.month -= 12; S.year++; }
      if (S.ending) break;
    }
    const d = derive(S);
    story(S, d);
    checkEndings(S, d);
    const out = [];
    for (const a of ACH) if (!S.flags['a_' + a.id] && a.cond(S, d)) { S.flags['a_' + a.id] = Math.floor(S.year); out.push({ type: 'ach', a }); }
    for (let i = S.timers.length - 1; i >= 0; i--) if (S.timers[i].at <= S.year) { const m = S.timers[i]; S.timers.splice(i, 1); (m.kind === 'news' ? news : log)(S, m.msg, m.kind); }
    return out;
  }

  const A = {
    start(S) { if (S.phase === 'intro') { S.phase = 'play'; switchAsset(S, ASSETS[0].id); S.cycle = 0; } },
    trade(S) { return manualTrade(S); },
    buyFrac(S, f) { const d = derive(S); return buy(S, (Math.max(0, S.cash) + (S.tools.levier ? d.borrowRoom : 0)) * clamp(f, 0, 1)); },
    sell(S, f) { return sell(S, f); },
    sellAll(S) { return sell(S, 1); },
    promote(S, euros) { if (!S.tools.promo || S.ending) return false; euros = Math.min(euros, S.cash); if (euros < 1) return false; S.cash -= euros; S.hype += 0.06 * Math.log10(1 + euros / 1e4); S.promoLevel++; S.stats.promoSpend += euros; return true; },
    setLever(S, v) { if (S.tools.levier) S.leverTarget = clamp(+v, 0, 1); },
    toggleAuto(S) { if (S.tools.desk) S.autoBuy = !S.autoBuy; },
    setSpeed(S, v) { S.speed = v; S.paused = false; },
    pause(S) { S.paused = !S.paused; },
    tool(S, id) { return tool(S, id); },
    switchAsset(S, id) { return switchAsset(S, id); },
    retire(S) { S.flags.wantRetire = true; },
    symbiose(S) { if (S.tools.patient) S.flags.wantSym = true; },
    forever(S) { S.flags.wantForever = true; },
  };

  function save(S) { S.lastSave = Date.now(); try { localStorage.setItem(C.SAVE_KEY, JSON.stringify(S)); } catch (e) { /* indisponible */ } }
  function load() { try { const r = localStorage.getItem(C.SAVE_KEY); if (!r) return null; const S = Object.assign(newState(), JSON.parse(r)); S.stats = Object.assign(newState().stats, S.stats || {}); return S; } catch (e) { return null; } }
  function wipe() { try { localStorage.removeItem(C.SAVE_KEY); } catch (e) { /* rien */ } }

  root.Bulle = { META, recordEnding, signals, C, ASSETS, ASSET, TOOLS, ACH, newState, derive, tick, A, cur, visibleTools, availableAssets, toolVisible, save, load, wipe, fmtShort };
})(typeof window !== 'undefined' ? window : globalThis);
