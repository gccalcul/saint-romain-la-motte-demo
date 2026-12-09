# Recette et maintenance du pilote — candidature de passation

Ce document concerne le Worker pilote, et non l'ancienne démonstration. La branche de passation ne modifie aucun module de production, donnée D1/R2 ou secret.

## Exécution locale sans installation de dépendances

Node.js 22.18 ou supérieur, avec node:sqlite. Depuis un checkout Git complet :

- `npm run check:pilot` : vérification des sept modules de référence et tests d'accès du vrai Worker avec SQLite en mémoire.
- `npm test` : tests pilote et démonstration historique, sans réseau.
- `npm run test:pilot` : seulement les tests du pilote.
- `npm run build` : construit les sept modules vérifiés dans dist/pilot, qui doit être absent au démarrage. Aucun déploiement.
- `npm run pilot:build -- --candidate dist/candidat` : prépare un candidat isolé, sans altérer la référence.
- `npm run test:legacy` et `npm run demo:build` : démonstration historique uniquement. Ne pas déployer.

Les tests utilisent exclusivement des données fictives, une base SQLite en mémoire et un stockage média simulé. Ils n'utilisent ni le compte Cloudflare ni le site réel. Les tests de navigateur, R2/D1 réels, droits authentifiés et sauvegarde sur nouvel hébergement restent complémentaires. Ne pas considérer une branche candidate comme une version déployée.

## Exploitation et réception

Avant mise en service officielle : validation des pages réglementaires par la commune, audit RGAA, recette sur les rôles, plan de récupération et MFA administrateur, sauvegarde périodique chiffrée hors hébergement, gestion des incidents et des mises à jour, transfert des comptes et droits à la commune. Maintenir le noindex du pilote tant que le domaine officiel n'est pas prêt. Préparer l'indexation et les redirections sur une version candidate dédiée.

La restauration locale de l'archive de production a été confirmée le 8 décembre (DEVLOG F3.4). Tester périodiquement une nouvelle archive sur un poste isolé. Ne jamais déposer d'archive, secrets ou données internes dans GitHub, qui est public.

Le manifeste de production ne doit être actualisé qu'après vérification de la version effectivement déployée. Les dépendances historiques de la démonstration ne sont pas nécessaires aux commandes de recette ou de construction du pilote ; leur verrouillage et une éventuelle suppression doivent être traités séparément. 
