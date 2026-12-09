# Saint-Romain-la-Motte — site communal pilote

Projet de refonte non officiel, indépendant de GC Calcul.

## Site unique — référence consolidée au 9 décembre 2026

- Site public : https://saint-romain-la-motte-pilote.contact-gccalcul.workers.dev/
- Administration protégée : https://saint-romain-la-motte-pilote.contact-gccalcul.workers.dev/gestion
- Seul Worker actif : `saint-romain-la-motte-pilote`. La démonstration V1.8 a été retirée de Cloudflare ; son code historique reste dans ce dépôt, uniquement comme historique et données initiales de recette locale. Ne pas redéployer l'ancien Worker.
- Lire `DEVLOG.md` et `pilot/README.md` avant toute intervention. Conserver D1, R2 et le secret PILOT_PASSWORD.

Ce dépôt public ne doit contenir ni secrets, ni données internes, ni photographies dont les droits de diffusion ne sont pas confirmés.

**Maintenance :** le site public de référence est `pilot/site.html`. `npm run pilot:verify` vérifie le code exact de la version déployée ; `npm run pilot:build -- dist/pilot` prépare les sept modules sans déployer. Le générateur historique ne doit plus servir à reconstruire la production. Voir `pilot/README.md`.

## Recette de passation

Voir [PASSATION-WEBMASTER.md](PASSATION-WEBMASTER.md), dossier central de passation. Node.js 22.23.5, outils système age et unzip pour les tests RGPD de chiffrement. `npm run test:live` contrôle le pilote en lecture seule. `npm run check:pilot` vérifie la référence et teste le vrai Worker sur SQLite en mémoire et les outils RGPD. `npm run build` prépare les modules du pilote sans déployer ; l'ancien build est réservé à `npm run demo:build`.
