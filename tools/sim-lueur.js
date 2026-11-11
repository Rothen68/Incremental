// Simulation headless d'Encore cinq minutes, pour l'équilibrage.
// Usage : node tools/sim-lueur.js [dark|humane|mixed] [graine]
'use strict';
require('../lueur/model.js');
const { Lueur } = globalThis;

const mode = process.argv[2] || 'dark';
let seed = +(process.argv[3] || 1);
Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const S = Lueur.newState();
const A = Lueur.A;
A.start(S);
const out = [];
const ev = (m) => out.push(`${(S.rt / 60).toFixed(1).padStart(5)} min  j${Math.floor(S.day).toString().padStart(4)}  ${m}`);
const dt = 0.1;
let lastRep = 0;
const skip = {
  dark: ['law', 'coop', 'letgo', 'buyback'],
  humane: ['seed', 'seriesA', 'seriesB', 'ipo', 'lobby', 'second', 'work', 'companion', 'night', 'kids', 'last', 'algo', 'push'],
  mixed: ['law', 'coop', 'letgo', 'buyback', 'kids', 'companion', 'night', 'last', 'lobby'],
  redeem: ['law', 'coop', 'letgo', 'buyback', 'lobby'],
}[mode];
let turned = false;

while (!S.ending && S.rt < 150 * 60) {
  const d = Lueur.derive(S);
  // « redeem » : sombre jusqu'à la série B, puis rachat, retrait de tout, coopérative
  if (mode === 'redeem' && !turned && S.proj.seriesB && S.U >= 1e8) { turned = true; ev('--- changement de cap ---'); skip.length = 0; skip.push('ipo', 'lobby', 'second', 'work', 'companion', 'night', 'kids', 'last', 'algo', 'seed', 'seriesA', 'seriesB'); }
  if (turned) {
    if (S.board.on && S.board.control < 50) { /* on attend d'avoir de quoi racheter */ }
    else { for (const id in S.feat) if (S.feat[id] === 'B') { A.deploy(S, id, 'A'); ev(`retrait ${id}`); } }
  }
  if (S.U < 3000 && Math.random() < 0.5) A.invite(S);
  if (mode !== 'humane' && !turned) A.push(S);
  if (S.proj.ads) A.setAdLoad(S, (mode === 'humane' || (turned && !(S.board.on && S.board.control < 50))) ? 0.1 : 0.5);
  if (d.perf < 1 && S.money >= Lueur.serverCost(S)) A.buyServers(S);
  if (Lueur.mktCost(S) < S.money * 0.15) A.buyMkt(S);
  for (const p of Lueur.visibleProjects(S)) {
    if (skip.includes(p.id)) continue;
    if (Lueur.canAfford(S, Lueur.projCost(S, p))) { A.project(S, p.id); ev(`projet ${p.id}`); break; }
  }
  if (S.test && S.test.t >= S.test.dur) {
    const id = S.test.id;
    const v = (mode === 'dark' || (mode === 'redeem' && !turned)) ? 'B' : (mode === 'humane' || turned) ? 'A' : (['notif', 'feed', 'scroll', 'video', 'recos', 'refresh'].includes(id) ? 'B' : 'A');
    A.deploy(S, id, v); ev(`test ${id} → ${v}`);
  }
  if (!S.test) { const t = Lueur.availableTests(S)[0]; if (t && S.data >= t.cost) A.startTest(S, t.id); }
  Lueur.tick(S, dt);
  if (S.rt - lastRep >= 300) {
    lastRep = S.rt;
    const dd = Lueur.derive(S);
    ev(`U=${S.U.toExponential(2)} m=${dd.m.toFixed(0)} €=${S.money.toExponential(2)} profit/j=${dd.profit.toExponential(2)} (pub ${dd.adRev.toExponential(1)} abo ${dd.subRev.toExponential(1)} coût ${dd.cost.toExponential(1)}) data=${S.data.toExponential(1)} humeur=${dd.mood.toFixed(0)} sat=${dd.sat.toFixed(2)} croiss=${(dd.growth * 100).toFixed(2)}%/j conf=${S.board.on ? S.board.conf : '-'} ctrl=${S.board.control} algo=${S.algo} reg=${S.reg} vies/j=${dd.livesPerDay.toFixed(1)}`);
  }
}
ev(`FIN : ${S.ending || 'aucune'}`);
console.log(out.join('\n'));
