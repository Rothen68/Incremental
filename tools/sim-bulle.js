// Simulation headless de La Bulle, pour l'équilibrage.
// Usage : node tools/sim-bulle.js [greedy|cautious|patient] [graine]
'use strict';
require('../bulle/model.js');
const { Bulle } = globalThis;
const mode = process.argv[2] || 'greedy';
let seed = +(process.argv[3] || 1);
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const S = Bulle.newState();
const A = Bulle.A;
A.start(S);
const out = [];
const dt = 0.1;
let lastRep = 0;
let soldThisBubble = false;

while (!S.ending && S.rt < 180 * 60) {
  const d = Bulle.derive(S);
  // outils abordables
  for (const t of Bulle.visibleTools(S)) {
    if (mode === 'greedy' && t.kind === 'exit') continue;
    if (mode === 'patient' && (t.kind === 'promo' || t.id === 'shill' || t.id === 'lobby' || t.id === 'pension')) continue;
    if (t.cost < S.cash * 0.5) { A.tool(S, t.id); out.push(`${Math.floor(S.year)} outil ${t.id}`); }
  }
  if (S.tools.desk) { S.autoBuy = true; }
  if (S.tools.levier) A.setLever(S, mode === 'greedy' ? 0.9 : mode === 'cautious' ? 0.3 : 0);
  // clics manuels tôt
  if (S.trades < 30) A.trade(S);
  // promotion
  if (S.tools.promo && mode !== 'patient' && S.cash > 1e5) A.promote(S, S.cash * 0.05);
  // stratégie d'achat / vente selon l'euphorie
  const cu = Bulle.cur(S);
  const burned = cu && S.burned[cu.id];
  if (!S.flags.crashing && !burned) {
    if (d.over < 2 && S.cash > S.price * 10) A.buyFrac(S, mode === 'greedy' ? 0.7 : 0.4);
    // sortie : cautious vend quand la tension est haute ; greedy attend trop
    const exitSignal = mode === 'cautious' ? (S.tension > 0.5 || d.over > 7) : mode === 'patient' ? d.over > 3.5 : (d.over > 11);
    if (exitSignal && S.units > 0) A.sellAll(S);
  }
  // passer à l'actif suivant une fois l'actif courant grillé
  if (burned && !S.flags.crashing && S.sentiment < 0.2) {
    if (S.units > 0) A.sellAll(S);
    const avail = Bulle.availableAssets(S);
    const next = avail.find((a) => !S.burned[a.id] && a.idx > cu.idx);
    if (next && S.cash > 1e4) A.switchAsset(S, next.id);
    else if (!next && mode === 'patient' && S.tools.patient) A.symbiose(S);
    else if (!next) A.forever(S);
  }
  // sortie volontaire
  if (mode === 'patient' && S.tools.patient && S.cycle >= 4 && Bulle.derive(S).netWorth > 1e8) A.symbiose(S);
  if (mode === 'cautious' && Bulle.derive(S).netWorth > 1e9 && S.cycle >= 5) A.retire(S);

  for (const e of Bulle.tick(S, dt)) { /* succès */ }
  if (S.rt - lastRep >= 300) {
    lastRep = S.rt;
    const dd = Bulle.derive(S);
    out.push(`${Math.floor(S.year)} [${Bulle.cur(S) ? Bulle.cur(S).id : '-'}] prix=${S.price.toExponential(1)} over=${dd.over.toFixed(1)} sent=${S.sentiment.toFixed(2)} frag=${S.fragility.toFixed(2)} cash=${Bulle.fmtShort(S.cash)} dette=${Bulle.fmtShort(S.debt)} VN=${Bulle.fmtShort(dd.netWorth)} aum=${Bulle.fmtShort(S.aum)} rt=${(S.rt/60).toFixed(0)}min éparg=${(dd.savers/1e6).toFixed(2)}M cycle=${S.cycle} krachs=${S.crashCount}`);
  }
}
out.push(`FIN ${S.ending} rt=${(S.rt/60).toFixed(0)}min · ${Math.floor(S.year)} · VN=${Bulle.fmtShort(Bulle.derive(S).netWorth)} · cycles=${S.cycle} · krachs=${S.crashCount} · épargnants ruinés=${(S.saversWiped/1e6).toFixed(2)}M · renflouements=${S.bailouts}`);
console.log(out.join('\n'));
