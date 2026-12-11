# Incrémental

Quatre jeux incrémentaux en français, chacun avec un fond de réflexion sur un sujet actuel.

Ouvrez `index.html` dans un navigateur et choisissez votre partie. Il n'y a ni serveur, ni connexion, ni dépendance. Chaque partie est sauvegardée automatiquement dans le navigateur.

| Jeu | Thème | Durée |
| --- | --- | --- |
| **Polyphonie** | écriture et intelligence artificielle | environ 1 h à 1 h 30 |
| **Sept générations** | climat et héritage | environ 35 à 45 min |
| **Encore cinq minutes** | écrans et attention | environ 45 min à 1 h 15 |
| **La Bulle** | finance et spéculation | environ 40 min à 1 h |

> Conseil : ne lisez pas le code avant d'avoir terminé une partie.

## Pour les curieux (après avoir joué)

- `polyphonie/` : `js/game.js` (logique), `js/text.js` (textes), `js/ui.js` (interface)
- `sept/` : `model.js` (économie, énergie, climat), `story.js` (lettres), `ui.js` (interface)
- `lueur/` : `model.js` (logique), `ui.js` (interface)
- `bulle/` : `model.js` (marché et euphorie), `codex.js` (faits réels), `ui.js` (interface)
- `tools/` : simulations headless pour régler le rythme
  - `node tools/sim-polyphonie.js greedy|careful`
  - `node tools/sim-sept.js naive|balanced|green`
  - `node tools/sim-lueur.js dark|humane|mixed|redeem`
  - `node tools/sim-bulle.js greedy|cautious|patient`
  - `node tools/sim-bulle-full.js [graine] [levier]` (parcours complet de La Bulle)

Les ordres de grandeur climatiques de *Sept générations* (CO₂ cumulé, réchauffement par tonne émise, émissions et événements historiques jusqu'en 2026) sont inspirés de données réelles, mais très simplifiés.
