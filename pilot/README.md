# Pilote communal V2 — reprise du 2 décembre 2026

Le pilote est distinct de la démonstration V1.8 et de GC Calcul. Les données réelles ne doivent jamais être déposées dans ce dépôt public.

## État vérifié après interruption
- Worker dédié : saint-romain-la-motte-pilote, déployé ; aperçus désactivés.
- D1 dédiée : 556 contenus initiaux (51 pages, 377 références documentaires, 68 fiches d'annuaire, 45 événements, 13 actualités, réglages et alerte) et 556 révisions initiales.
- Aucun compte ni proposition au moment du contrôle.
- Construction du site public et syntaxe JavaScript des deux interfaces vérifiées. Pas de test authentifié de bout en bout à ce stade.
- Secret PILOT_PASSWORD absent : le Worker refuse l'accès par défaut. Ne pas supprimer cette protection.
- R2 non activé sur le compte Cloudflare ; aucun stockage R2 créé. Ne pas activer de service payant sans accord.

## Première ouverture (propriétaire uniquement)
1. Dans Cloudflare > Workers & Pages > saint-romain-la-motte-pilote > Settings > Variables and Secrets, ajouter un secret nommé PILOT_PASSWORD (mot de passe unique et aléatoire, 20 caractères minimum).
2. Ouvrir https://saint-romain-la-motte-pilote.contact-gccalcul.workers.dev/gestion . Authentification de l'accès pilote : identifiant mairie, mot de passe du secret.
3. Initialiser le secrétariat avec un identifiant personnel et un autre mot de passe (16 caractères minimum).
4. Se connecter, vérifier le catalogue, créer une contribution fictive, valider et vérifier son affichage public, puis restaurer ou dépublier.
5. Avant de partager l'accès : vérifier que l'administrateur existe. Les nouveaux comptes communaux et associatifs sont soumis à approbation.

## Portabilité
- Code : exporter le dépôt (ZIP ou Git). Le site V1.8 constitue le modèle public ; build-public.mjs génère sa variante raccordée au serveur.
- Base : export D1 SQL, à conserver en lieu privé et chiffré (contient notamment empreintes de mots de passe et sessions).
- Export JSON via /gestion : contenus, révisions, propositions, comptes sans secrets ni empreintes, journal. Cet export n'est pas encore un mécanisme complet de restauration ; les identifiants doivent être recréés et les comptes réactivés selon une procédure contrôlée.
- Exécution locale : Node.js >= 22.13, variable PILOT_PASSWORD et commande node pilot/portable-server.mjs. Base SQLite indépendante de Cloudflare. Adapter la gestion HTTPS et les cookies pour les tests locaux ; ce serveur est destiné à la boucle locale uniquement.
- Médias : liens d'origine et deux images autorisées intégrées au modèle. R2, pipeline d'import/OCR et export des fichiers restent à développer.

## À faire avant une utilisation réelle
Tests authentifiés des permissions, publication concurrente, sauvegarde/restauration complète, gestion des médias, récupération des comptes, durcissement de l'authentification, contrôle des coûts, conformité et validation municipale. Le pilote reste un environnement de test, non un site officiel.
