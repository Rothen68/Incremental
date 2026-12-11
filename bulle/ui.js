'use strict';
// La Bulle — interface.
(function () {
  const { Bulle, BulleCodex } = window;
  const A = Bulle.A, C = Bulle.C;
  let S = Bulle.load() || Bulle.newState();
  const fmt = Bulle.fmtShort;

  // ---------- formats ----------
  const nf = (n, d) => n.toLocaleString('fr-FR', { maximumFractionDigits: d || 0 });
  function units(n) { const a = Math.abs(n); if (a >= 1e9) return nf(n / 1e9, 2) + ' Md'; if (a >= 1e6) return nf(n / 1e6, 2) + ' M'; if (a >= 1e3) return nf(n / 1e3, 1) + ' k'; return nf(n, a < 10 ? 2 : 0); }
  function price(n) { if (n >= 1000) return fmt(n); return nf(n, n < 10 ? 2 : n < 100 ? 1 : 0) + ' €'; }
  function people(n) { const a = Math.abs(n); if (a >= 1e6) return nf(n / 1e6, a >= 1e8 ? 0 : 1) + ' millions'; if (a >= 1e3) return nf(n / 1e3, 0) + ' 000'; return nf(Math.round(n)); }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pct = (x) => nf(x * 100, 0) + ' %';

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const cache = {};
  const set = (id, t) => { if (cache[id] !== t) { cache[id] = t; $(id).textContent = t; } };
  const show = (id, on) => { const k = 's' + id; if (cache[k] !== on) { cache[k] = on; $(id).classList.toggle('hide', !on); } };
  const enable = (id, on) => { const k = 'e' + id; if (cache[k] !== on) { cache[k] = on; $(id).disabled = !on; } };
  const width = (id, x) => { const w = Math.round(Math.max(0, Math.min(1, x)) * 1000) / 10 + '%'; const k = 'w' + id; if (cache[k] !== w) { cache[k] = w; $(id).style.width = w; } };
  const klass = (id, c) => { const k = 'k' + id; if (cache[k] !== c) { cache[k] = c; $(id).className = c; } };
  const now = () => performance.now();

  function toast(msg, bad) { const el = document.createElement('div'); el.className = 'toast' + (bad ? ' bad' : ''); el.innerHTML = msg; $('toasts').appendChild(el); setTimeout(() => el.remove(), 4200); while ($('toasts').children.length > 4) $('toasts').firstChild.remove(); }

  // ---------- chart buffer (non sauvegardé) ----------
  let hist = [];
  function pushHist() { const d = Bulle.derive(S); hist.push({ p: S.price, f: S.fair, c: !!S.flags.crashing }); if (hist.length > 160) hist.shift(); }

  // ---------- actions ----------
  const after = () => render();
  const bind = (id, fn) => $(id).addEventListener('click', () => { fn(); after(); });
  bind('b-trade', () => { const r = A.trade(S); if (r) { const f = $('float'); f.textContent = '+' + fmt(r.edge); f.className = 'float'; void f.offsetWidth; f.classList.add('go'); } });
  bind('b-buy25', () => A.buyFrac(S, 0.25));
  bind('b-buymax', () => A.buyFrac(S, 1));
  bind('b-sell50', () => A.sell(S, 0.5));
  bind('b-sellall', () => A.sellAll(S));
  bind('b-retire', () => confirmEnd('Fermer le fonds ?', 'Vous liquidez tout, vous remboursez vos épargnants, et vous partez avec ce qu’il vous reste.', 'Fermer le fonds', () => A.retire(S)));
  bind('b-patient', () => confirmEnd('Devenir un fonds patient ?', 'Vous ne spéculez plus. Vous investissez seulement dans ce qui produit quelque chose, et vous acceptez de gagner moins, et plus lentement.', 'Devenir patient', () => A.symbiose(S)));
  bind('b-promo', () => A.promote(S, Math.min(S.cash, Math.max(5e3, S.cash * 0.05))));
  $('t-auto').addEventListener('change', () => { A.toggleAuto(S); after(); });
  $('i-lever').addEventListener('input', (e) => { A.setLever(S, e.target.value / 100); after(); });
  document.querySelectorAll('#controls button').forEach((b) => b.addEventListener('click', () => { const v = +b.dataset.speed; if (v === 0) A.pause(S); else A.setSpeed(S, v); after(); }));
  document.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target.tagName !== 'INPUT' && $('modal').classList.contains('hide')) { e.preventDefault(); A.pause(S); after(); } });
  $('tools').addEventListener('click', (e) => { const el = e.target.closest('.tool'); if (el && A.tool(S, el.dataset.id)) after(); });
  $('assets').addEventListener('click', (e) => { const el = e.target.closest('.asset-row'); if (el && !el.classList.contains('burned') && el.dataset.id !== S.assetId) confirmSwitch(el.dataset.id); });
  function restart() { Bulle.wipe(); S = Bulle.newState(); hist = []; location.reload(); }
  $('b-reset').addEventListener('click', () => { if (confirm('Effacer la partie et recommencer ?')) restart(); });

  function confirmEnd(title, text, ok, fn) {
    modal('confirm', `<h3>${esc(title)}</h3><div class="txt"><p>${esc(text)}</p></div>`, [[ok, () => { fn(); closeModal(); after(); }], ['Continuer à jouer', () => { closeModal(); }]]);
  }
  function confirmSwitch(id) {
    const a = Bulle.ASSET[id];
    const cu = Bulle.cur(S);
    if (cu && !S.burned[cu.id] && S.sentiment < 0.3) {
      modal('switch', `<h3>Ce marché est encore calme</h3><div class="txt"><p>Il n’y a rien à fuir, et rien à y récolter. Gonflez-le d’abord : on ne change de marché qu’une fois l’euphorie installée.</p></div>`, [['Compris', () => { closeModal(); }]]);
      return;
    }
    const leaving = cu && !S.burned[cu.id];
    modal('switch', `<h3>Changer de marché</h3><div class="txt"><p>Vous allez liquider votre position actuelle et lancer un fonds « ${esc(a.name)} ».</p>${leaving ? '<p><b>Attention :</b> vous quittez un marché gonflé. Dès que vous partez, la foule comprend, et il s’effondre derrière vous. Vos épargnants en paieront une partie, et ce marché sera grillé.</p>' : ''}<p class="small muted">${esc(a.story)}</p></div>`,
      [['Lancer ce fonds', () => { A.switchAsset(S, id); closeModal(); after(); }], ['Annuler', () => { closeModal(); }]]);
  }

  // ---------- codex ----------
  const codexShown = new Set(S.flags.codex || []);
  function revealCodex(id) { if (BulleCodex[id] && !codexShown.has(id)) { codexShown.add(id); S.flags.codex = [...codexShown]; sigs.codex = ''; } }
  function codexCheck(d) {
    const a = Bulle.cur(S);
    if (a) revealCodex(a.id);
    if (d.over >= 3) revealCodex('greaterfool');
    if (S.crashCount >= 1) revealCodex('minsky');
    if (S.cycle >= 2) revealCodex('newton');
    if (S.bailouts >= 1) revealCodex('bailout');
    if (S.investigations >= 1) revealCodex('regulator');
    if (S.tools.pension) revealCodex('ldi');
    if (S.law >= 1) revealCodex('glass');
    if (S.rateUp || S.rate > 3.2) revealCodex('rates');
  }

  // ---------- listes ----------
  const seen = new Set(S.flags.seen || []);
  const sigs = {};
  function renderTools() {
    const vis = Bulle.visibleTools(S);
    const sig = vis.map((t) => t.id).join('|');
    const box = $('tools');
    if (sig !== sigs.tools) {
      sigs.tools = sig; box.innerHTML = '';
      for (const t of vis) {
        const el = document.createElement('div');
        el.className = 'tool' + (seen.has(t.id) ? '' : ' new') + (t.kind === 'exit' ? ' exit' : '');
        el.dataset.id = t.id;
        el.innerHTML = `<span class="tc">${fmt(t.cost)}</span><div class="tn"></div><div class="td"></div>`;
        el.querySelector('.tn').textContent = t.name;
        el.querySelector('.td').textContent = t.desc;
        box.appendChild(el); seen.add(t.id);
      }
      S.flags.seen = [...seen];
    }
    for (const el of box.children) { const t = Bulle.TOOLS.find((x) => x.id === el.dataset.id); el.classList.toggle('off', S.cash < t.cost); }
    set('v-notools', vis.length ? '' : 'Rien de neuf à acheter pour l’instant.');
  }
  function renderAssets() {
    const vis = Bulle.availableAssets(S);
    show('p-assets', vis.length > 1 || S.cycle >= 1);
    const sig = vis.map((a) => a.id + (S.burned[a.id] ? 'b' : '') + (a.id === S.assetId ? 'c' : '')).join('|');
    if (sig === sigs.assets) return;
    sigs.assets = sig;
    const box = $('assets'); box.innerHTML = '';
    for (const a of vis) {
      const el = document.createElement('div');
      const burned = !!S.burned[a.id], curr = a.id === S.assetId;
      el.className = 'asset-row' + (burned ? ' burned' : '') + (curr ? ' cur' : '');
      el.dataset.id = a.id;
      el.innerHTML = `<span class="ac">${curr ? 'en cours' : ''}</span><div class="an"></div><div class="ad"></div>`;
      el.querySelector('.an').textContent = a.name;
      el.querySelector('.ad').textContent = burned ? 'La foule s’est brûlée ici. On n’y revient pas.' : curr ? '' : 'marché plus vaste';
      box.appendChild(el);
    }
  }
  function renderCodex() {
    const ids = [...codexShown];
    const sig = ids.join('|');
    if (sig === sigs.codex) return;
    sigs.codex = sig;
    const box = $('codex'); box.innerHTML = '';
    // ordre : plus récent révélé en haut
    for (const id of ids.slice().reverse()) {
      const [h, b] = BulleCodex[id];
      const el = document.createElement('div'); el.className = 'cx';
      el.innerHTML = '<div class="cxh"></div><div class="cxb"></div>';
      el.querySelector('.cxh').textContent = h; el.querySelector('.cxb').textContent = b;
      box.appendChild(el);
    }
  }
  function renderFeed(listId, arr, sigKey) {
    const sig = arr.length + (arr[0] ? arr[0].msg : '');
    if (sig === sigs[sigKey]) return; sigs[sigKey] = sig;
    const ul = $(listId); ul.innerHTML = '';
    for (const n of arr.slice(0, 6)) { const li = document.createElement('li'); li.innerHTML = `<span class="y">${n.y}</span>`; li.appendChild(document.createTextNode(n.msg)); ul.appendChild(li); }
  }
  function renderLog() {
    const sig = S.log.length + (S.log[0] ? S.log[0].msg : '');
    if (sig === sigs.log) return; sigs.log = sig;
    const box = $('console'); box.innerHTML = '';
    for (const l of S.log.slice(0, 6)) { const p = document.createElement('p'); p.className = l.kind; p.innerHTML = `<span class="y">${l.y}</span>`; p.appendChild(document.createTextNode(l.msg)); box.appendChild(p); }
  }

  // ---------- chart ----------
  function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
  function drawChart(cv) {
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height, pad = 6;
    ctx.clearRect(0, 0, W, H);
    if (hist.length < 2) return;
    const showFair = !!S.tools.prudence;
    let min = Infinity, max = -Infinity;
    for (const h of hist) { min = Math.min(min, h.p, showFair ? h.f : h.p); max = Math.max(max, h.p, showFair ? h.f : h.p); }
    const lo = Math.log(Math.max(min, 1e-9)), hi = Math.log(Math.max(max, min * 1.01));
    const x = (i) => pad + i / (hist.length - 1) * (W - 2 * pad);
    const y = (v) => H - pad - (Math.log(Math.max(v, 1e-9)) - lo) / (hi - lo + 1e-9) * (H - 2 * pad);
    if (showFair) {
      ctx.strokeStyle = css('--muted'); ctx.globalAlpha = 0.5; ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.beginPath();
      hist.forEach((h, i) => (i ? ctx.lineTo(x(i), y(h.f)) : ctx.moveTo(x(i), y(h.f)))); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = css('--accent'); ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((h, i) => (i ? ctx.lineTo(x(i), y(h.p)) : ctx.moveTo(x(i), y(h.p)))); ctx.stroke();
    // marquer les krachs
    ctx.fillStyle = css('--down');
    hist.forEach((h, i) => { if (h.c && (i === 0 || !hist[i - 1].c)) { ctx.beginPath(); ctx.arc(x(i), y(h.p), 3, 0, 7); ctx.fill(); } });
  }

  // ---------- rendu principal ----------
  const TAGS = ['Petit fonds, grandes ambitions.', 'L’argent appelle l’argent.', 'Cette fois, c’est différent.', 'Trop gros pour tomber ?', 'Il reste toujours un marché à gonfler.'];
  let lastChg = 0;
  function render() {
    const d = Bulle.derive(S);
    const a = Bulle.cur(S);
    codexCheck(d);

    // teinte selon la tendance
    const chg = S.lastPrice > 0 ? (S.price - S.lastPrice) / S.lastPrice : 0;
    const hue = S.flags.crashing ? 2 : clamp(150 + chg * 400, 8, 150);
    if (cache.hue !== Math.round(hue)) { cache.hue = Math.round(hue); document.documentElement.style.setProperty('--h', hue); }

    set('v-tag', TAGS[Math.min(TAGS.length - 1, S.cycle)]);
    document.querySelectorAll('#controls button').forEach((b) => { const v = +b.dataset.speed; b.classList.toggle('on', v === 0 ? S.paused : (!S.paused && S.speed === v)); });
    set('v-clock', `${Math.floor(S.year)} · ${Math.floor(S.rt / 60)} min`);

    // actif
    set('v-aname', a ? a.name : '—');
    set('v-price', a ? price(S.price) : '—');
    const chgTxt = (chg >= 0 ? '+' : '−') + nf(Math.abs(chg) * 100, 1) + ' %';
    set('v-pchg', chgTxt); klass('v-pchg', chg > 0.001 ? 'up' : chg < -0.001 ? 'down' : '');
    set('v-pstate', S.flags.crashing ? 'KRACH EN COURS' : S.burned[S.assetId] ? 'marché grillé' : S.sentiment > 0.75 ? 'euphorie' : S.sentiment > 0.4 ? 'engouement' : 'calme');
    set('v-sent', pct(S.sentiment)); width('bar-sent', S.sentiment); klass('bar-sent', 'hot'.replace('hot', S.sentiment > 0.75 ? 'warm' : ''));
    // survalorisation (seulement avec la note de prudence)
    show('g-over', !!S.tools.prudence);
    if (S.tools.prudence) { set('v-over', '×' + nf(d.over, 1)); width('bar-over', (d.over - 1) / 15); klass('bar-over', d.over > 6 ? 'hot' : d.over > 3 ? 'warm' : 'cool'); }
    // tension
    const rawTension = Math.min(1, S.tension / S.crashThreshold);
    const fragShow = S.tools.prudence ? S.fragility : Math.floor(rawTension * 4) / 4; // sans la note de prudence : lecture grossière
    set('l-frag', S.tools.prudence ? 'Fragilité (précise)' : 'Tension du marché (approx.)');
    set('v-frag', pct(fragShow)); width('bar-frag', fragShow); klass('bar-frag', fragShow > 0.66 ? 'hot' : fragShow > 0.33 ? 'warm' : 'cool');
    set('v-story', a ? a.story : '');
    const sg = Bulle.signals(S, d);
    const sgSig = sg.join('|');
    if (sigs.signals !== sgSig) { sigs.signals = sgSig; const ul = $('signals'); ul.innerHTML = ''; for (const t of sg.slice(-4)) { const li = document.createElement('li'); li.textContent = t; if (/initiés|absurde/.test(t)) li.className = 'hot'; ul.appendChild(li); } }

    // position
    set('v-units', a ? units(S.units) + ' ' + a.unit + (S.units >= 2 ? 's' : '') : '—');
    set('v-hold', fmt(d.holdings));
    show('r-plat', S.units > 0 && S.boughtAvg > 0);
    if (S.units > 0 && S.boughtAvg > 0) { const pl = (S.price - S.boughtAvg) * S.units; set('v-plat', (pl >= 0 ? '+' : '−') + fmt(Math.abs(pl))); }
    enable('b-buy25', !S.ending && S.cash > 1); enable('b-buymax', !S.ending && (S.cash > 1 || (S.tools.levier && d.borrowRoom > 1)));
    enable('b-sell50', !S.ending && S.units > 0); enable('b-sellall', !S.ending && S.units > 0);
    enable('b-trade', !S.ending && !!a);
    set('v-tradehint', S.trades < 20 ? 'Chaque ordre gratte une commission et chauffe un peu le marché.' : 'Un ordre passé à la main, pour entretenir le mouvement.');
    show('r-lever', !!S.tools.levier);
    if (S.tools.levier) {
      set('v-lever', pct(S.leverTarget));
      if (document.activeElement !== $('i-lever')) $('i-lever').value = Math.round(S.leverTarget * 100);
      set('v-debt', fmt(S.debt));
      set('v-margin', d.marginCall ? 'Appel de marge imminent : vendez ou le prêteur le fera pour vous.' : d.leverage > 2 ? 'Vous jouez avec beaucoup d’argent emprunté.' : (S.leverTarget === 0 ? 'À 0 %, vous n’empruntez jamais.' : ''));
    }
    show('r-auto', !!S.tools.desk);
    $('t-auto').checked = S.autoBuy;

    // fonds
    set('v-nw', fmt(d.netWorth));
    set('v-cash', fmt(S.cash));
    set('v-aum', fmt(S.aum));
    set('v-fees', fmt(S.feesTotal));
    show('r-final', S.cycle >= 1 && d.netWorth >= 1e6);
    show('b-patient', !!S.tools.patient);
    show('r-promo', !!S.tools.promo);
    if (S.tools.promo) set('c-promo', fmt(Math.max(5e3, S.cash * 0.05)));
    renderTools();
    renderAssets();

    // monde
    set('v-savers', people(d.savers));
    show('r-wiped', S.saversWiped > 0);
    if (S.saversWiped > 0) set('v-wiped', people(S.saversWiped));
    set('v-rate', nf(S.rate, 1) + ' %');
    set('v-law', S.law === 0 ? 'aucune règle' : S.law === 1 ? 'plafond de levier' : 'plafond + taxe');
    show('r-pension', !!S.tools.pension);
    if (S.tools.pension) set('v-pension', fmt(S.aum * 0.6));
    set('v-ratehint', S.rateUp ? 'Resserrement : l’argent se raréfie, les bulles fragiles s’inquiètent.' : 'Argent facile : emprunter coûte peu, tout ce qui monte attire.');
    set('v-heat', pct(Math.min(1, S.heat)));
    width('bar-heat', S.heat); klass('bar-heat', S.heat > 0.7 ? 'hot' : S.heat > 0.4 ? 'warm' : 'cool');
    set('v-saverhint', d.savers > 1e6 ? 'Retraites, assurances-vie, livrets : leur argent est chez vous, souvent sans qu’ils le sachent.' : 'Les premiers épargnants vous ont confié leurs économies.');
    renderFeed('news', S.news, 'news');
    renderCodex();

    // succès
    const got = Object.keys(S.flags).filter((k) => k.startsWith('a_')).length;
    set('v-ach', `${got} / ${Bulle.ACH.length}`);
    if (sigs.ach !== got) { sigs.ach = got; $('ach').innerHTML = Bulle.ACH.map((a2) => `<span class="${S.flags['a_' + a2.id] !== undefined ? 'got' : ''}" title="${esc(a2.name)}">${S.flags['a_' + a2.id] !== undefined ? esc(a2.name) : '?'}</span>`).join(''); }

    renderLog();
    endings(d);
  }
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- modales & fins ----------
  let modalKey = '';
  function modal(key, body, buttons) {
    if (modalKey === key) return; modalKey = key;
    const card = $('modal-card'); card.innerHTML = body;
    for (const [label, fn, cls] of buttons) { const b = document.createElement('button'); b.textContent = label; if (cls) b.className = cls; b.addEventListener('click', fn); card.appendChild(b); }
    $('modal').classList.remove('hide'); card.scrollTop = 0;
  }
  function closeModal() { modalKey = ''; $('modal').classList.add('hide'); }
  const paras = (l) => l.map((p) => `<p>${esc(p)}</p>`).join('');

  const ENDINGS = { ruin: 'Ruiné', cashout: 'Retrait au sommet', cashout_dirty: 'Retrait, fortune faite', patient: 'L’argent patient', forever: 'La fuite en avant' };
  function endScreen(d) {
    if (!S.flags.recorded) { S.flags.recorded = true; Bulle.recordEnding(S.ending); Bulle.save(S); }
    const E = {
      ruin: ['Ruiné', [
        S.bailouts >= 3 ? 'L’État vous avait déjà sauvé trois fois. Cette fois, personne n’a décroché le téléphone. Le prêteur a vendu vos titres au plus bas, et il en manquait encore.' : 'L’appel de marge est tombé un matin. Le prêteur a vendu vos titres au plus bas, et il en manquait encore. En quelques jours, tout ce que vous aviez bâti a disparu.',
        S.saversWiped > 0 ? `Vos ${people(S.saversWiped)} d’épargnants ruinés, eux, ne seront pas renfloués. Ils ne vous avaient jamais rencontré.` : 'Vous étiez seul dans la chute. Cette fois.',
        'C’est l’effet de levier : il multiplie les gains tant que ça monte, et vous efface d’un coup quand ça tourne.',
      ], 'Newton, ruiné en 1720 : « Je peux calculer le mouvement des astres, mais pas la folie des hommes. »'],
      cashout: ['Vous vous retirez', [
        `Vous fermez le fonds au sommet, et vous partez avec ${fmt(d.netWorth)}. Vous avez su reconnaître un sommet, et surtout vous arrêter.`,
        'Peu de gens y parviennent. La plupart rendent tout à la bulle suivante, persuadés que la prochaine fois sera différente.',
        'Vous laissez derrière vous des marchés plus chers, mais pas de champ de ruines. C’est déjà rare.',
      ], null],
      cashout_dirty: ['Vous vous retirez, fortune faite', [
        `Vous partez riche : ${fmt(d.netWorth)}. Vous avez su sortir à temps.`,
        `Derrière vous, ${people(S.saversWiped)} d’épargnants ont vu leurs économies partir en fumée dans vos krachs${S.bailouts ? ', et l’État a épongé vos pertes avec l’argent public' : ''}. Vous, non.`,
        'On appellera ça du talent. C’était surtout de la vitesse : sortir avant les autres.',
      ], 'Un dicton de marché : « Privatiser les gains, socialiser les pertes. »'],
      patient: ['L’argent patient', [
        'Vous avez fermé les fonds spéculatifs pour n’investir que dans ce qui produit vraiment quelque chose : des entreprises, des gens, du temps.',
        `Les rendements sont lents. Vous ne serez jamais l’homme le plus riche du cimetière. Mais l’argent de vos ${people(d.savers)} d’épargnants ne part plus en fumée, et vous dormez.`,
        'Il n’y a pas de bulle ici. Juste de la valeur qui s’accumule, doucement, pour de bon.',
      ], 'Warren Buffett : « Le marché est une machine à transférer l’argent des impatients vers les patients. »'],
      forever: ['La fuite en avant', [
        'Vous avez gonflé puis crevé tous les marchés imaginables : les fleurs, les rails, la pierre, le code, les images, le ciel, les têtes.',
        'Quand il n’est plus rien resté à vendre, vos équipes en ont inventé un nouveau. Il y aura toujours un nouveau. Et toujours quelqu’un pour dire que, cette fois, c’est différent.',
        d.netWorth > 5e14 ? `Votre fortune dépasse maintenant la richesse de la planète entière. Elle n’existe que tant que quelqu’un croit au marché suivant.` : `Votre fortune est colossale. Elle n’existe que tant que quelqu’un croit au marché suivant.`,
        `${people(S.saversWiped)} d’épargnants ruinés en chemin. Vous ne vous souvenez d’aucun. À la question « à partir de combien d’argent est-ce qu’on arrête ? », vous n’avez jamais trouvé de réponse.`,
      ], 'C’est le propre d’une bulle : on ne sait qu’après. Et après, il y en a une autre.'],
    }[S.ending];
    let h = `<h3>${esc(E[0])}</h3><div class="txt">${paras(E[1])}</div>`;
    if (E[2]) h += `<blockquote>${esc(E[2])}</blockquote>`;
    h += '<h4>Votre partie</h4><div class="stats">'
      + `<div class="row"><span>Valeur nette finale</span><b>${fmt(d.netWorth)}</b></div>`
      + `<div class="row"><span>Marchés gonflés</span><b>${S.assetsSeen} / ${Bulle.ASSETS.length}</b></div>`
      + `<div class="row"><span>Krachs provoqués</span><b>${S.crashCount}</b></div>`
      + `<div class="row"><span>Épargnants ruinés</span><b>${people(S.saversWiped)}</b></div>`
      + `<div class="row"><span>Renflouements publics</span><b>${S.bailouts}</b></div>`
      + `<div class="row"><span>Commissions encaissées</span><b>${fmt(S.feesTotal)}</b></div>`
      + `<div class="row"><span>Vous avez joué</span><b>${Math.floor(S.rt / 60)} min</b></div>`
      + '</div>';
    const seenN = Object.keys(Bulle.META.endings).length;
    h += '<h4>Fins découvertes · ' + seenN + ' / ' + Object.keys(ENDINGS).length + '</h4><div class="stats">'
      + Object.entries(ENDINGS).map(([k, v]) => `<div class="row"><span>${Bulle.META.endings[k] ? esc(v) : '?'}</span><b>${k === S.ending ? 'cette partie' : ''}</b></div>`).join('') + '</div>';
    if (seenN < Object.keys(ENDINGS).length) h += '<div class="txt"><p class="small muted" style="margin-top:10px">Chaque nouvelle partie démarre avec 25 % de capital en plus (jusqu’à +100 %), et la « note de prudence » est disponible dès le départ : vous avez déjà vu ça.</p></div>';
    const quiet = S.ending === 'patient' || S.ending === 'cashout';
    modal('end', h, quiet ? [['Fermer', () => { location.href = '../index.html'; }], ['recommencer', restart, 'tiny']] : [['Recommencer', restart], ['Retour au menu', () => { location.href = '../index.html'; }]]);
  }

  function endings(d) {
    if (S.phase === 'intro') {
      const back = Bulle.META.runs >= 1 ? [`Ce n’est pas votre première fois. Vous avez déjà vu ${Object.keys(Bulle.META.endings).length} fin${Object.keys(Bulle.META.endings).length > 1 ? 's' : ''} de cette histoire. Vous repartez avec un peu plus de capital, et l’envie de faire mieux. Ou pire.`] : [];
      modal('intro', '<h3>La Bulle</h3><div class="txt">' + paras(back.concat([
        `Vous ouvrez un petit fonds d’investissement. ${Bulle.fmtShort(S.cash)}, et une conviction : le marché récompense l’audace.`,
        'Votre métier : acheter un actif, convaincre les autres qu’il va monter, et le revendre plus cher. Tant qu’il se trouve quelqu’un pour payer davantage, tout va bien.',
        'Une bulle finit toujours par éclater. La seule question est : serez-vous sorti à temps, et qu’aurez-vous laissé derrière vous ?',
      ])) + '</div>', [['Ouvrir le fonds', () => { A.start(S); closeModal(); after(); }]]);
      return;
    }
    if (!S.ending) {
      // proposer les fins volontaires quand elles deviennent possibles
      if (S.flags.lastBurned && !S.flags.foreverAsked && !S.tools.patient) {
        S.flags.foreverAsked = true;
        modal('forever?', '<h3>Plus rien à vendre ?</h3><div class="txt"><p>Vous avez fait éclater tous les marchés. Vos équipes planchent sur le prochain. Vous pourriez continuer indéfiniment… ou vous arrêter là.</p></div>',
          [['Inventer le marché suivant', () => { A.forever(S); closeModal(); after(); }], ['Fermer le fonds et partir', () => { A.retire(S); closeModal(); after(); }]]);
      }
      return;
    }
    endScreen(d);
  }

  // ---------- boucle ----------
  let last = now(), saveAt = now(), chartAt = 0;
  setInterval(() => {
    const t = now();
    let dt = Math.min(30, (t - last) / 1000); last = t;
    while (dt > 0) { const stp = Math.min(0.25, dt); for (const e of Bulle.tick(S, stp)) if (e.type === 'ach') toast(`<b>Succès : ${esc(e.a.name)}</b>`); dt -= stp; }
    if (t - chartAt > 700 && S.phase === 'play') { chartAt = t; pushHist(); }
    render();
    if (S.phase === 'play' && !S.ending) drawChart($('chart'));
    if (t - saveAt > 4000) { saveAt = t; Bulle.save(S); }
  }, 100);
  window.addEventListener('beforeunload', () => Bulle.save(S));
  document.addEventListener('visibilitychange', () => { if (document.hidden) Bulle.save(S); });
  render();
  window.__S = () => S;
})();
