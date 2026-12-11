// Parcours complet de La Bulle : tous les marchés, achat de tous les outils, jusqu'à la fin.
// Usage : node tools/sim-bulle-full.js [graine] [exposition 0..1]
'use strict';
require('../bulle/model.js');
const { Bulle } = globalThis;
let seed = +(process.argv[2] || 5);
const lev = +(process.argv[3] || 0.4);
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const S = Bulle.newState(), A = Bulle.A;
A.start(S);
let guard = 0;
while (!S.ending && guard++ < 3e6) {
  const d = Bulle.derive(S), cu = Bulle.cur(S), burned = cu && S.burned[cu.id];
  for (const t of Bulle.visibleTools(S)) if (t.kind !== 'exit' && t.cost < S.cash * 0.4) A.tool(S, t.id);
  if (S.tools.desk) S.autoBuy = true;
  if (S.tools.levier) A.setLever(S, lev);
  if (S.trades < 25) A.trade(S);
  if (!S.flags.crashing && !burned) {
    if (d.over < 2 && S.cash > S.price * 10) A.buyFrac(S, 0.5);
    if ((S.tension > 0.5 || d.over > 8) && S.units > 0) A.sellAll(S);
  }
  if (burned && !S.flags.crashing && S.sentiment < 0.2) {
    if (S.units > 0) A.sellAll(S);
    const nx = Bulle.availableAssets(S).find((a) => !S.burned[a.id] && a.idx > cu.idx);
    if (nx && S.cash > 1e4) A.switchAsset(S, nx.id); else if (!nx) A.forever(S);
  }
  Bulle.tick(S, 0.1);
}
const d = Bulle.derive(S);
console.log(`FIN ${S.ending} rt=${(S.rt / 60).toFixed(0)}min an=${Math.floor(S.year)} cycles=${S.cycle} krachs=${S.crashCount} enquêtes=${S.investigations} loi=${S.law} renflouements=${S.bailouts} outils=${Object.keys(S.tools).length} VN=${Bulle.fmtShort(d.netWorth)} ruinés=${(S.saversWiped / 1e6).toFixed(0)}M`);
