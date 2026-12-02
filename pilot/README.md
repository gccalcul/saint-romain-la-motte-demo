# Pilote communal V2 — reprise du 2 décembre 2026

Le pilote est distinct de la démonstration V1.8 et de GC Calcul. Les données réelles ne doivent jamais être déposées dans ce dépôt public.

## État vérifié après interruption
- Worker dédié : saint-romain-la-motte-pilote, déployé ; aperçus désactivés.
- D1 dédiée : 556 contenus initiaux (51 pages, 377 références documentaires, 68 fiches d'annuaire, 45 événements, 13 actualités, réglages et alerte) et 556 révisions initiales.
- Aucun compte ni proposition au moment du contrôle.
- Construction du site public et syntaxe JavaScript des deux interfaces vérifiées. Pas de test authentifié de bout en bout à ce stade.
- Secret PILOT_PASSWORD absent lors de la reprise initiale ; configuré depuis (voir V2.1). Ne pas supprimer cette protection.
- R2 non activé lors de la reprise initiale ; raccordé depuis (voir V2.1). Surveiller les quotas.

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

## V2.1 — médiathèque raccordée (2 décembre 2026)

- PILOT_PASSWORD configuré et conservé, base D1 et bucket R2 privé `saint-romain-la-motte-pilote-media` raccordés. Bucket Standard en Europe occidentale, URL R2 publique désactivée. Le pilote reste protégé par Basic Auth et par ses comptes individuels.
- 556 contenus initiaux toujours présents. Aucun compte ni fichier au contrôle suivant le déploiement. Le propriétaire doit initialiser le premier secrétariat avant de partager le mot de passe d'accès.
- Import navigateur PDF/JPEG/PNG/WebP : taille et signature de fichier vérifiées, SHA-256, dédoublonnage par déposant, confirmation des droits, 5 Mio/fichier, six pièces par contenu, plafond de test global de 256 Mio. Aperçu et téléchargement au secrétariat avant publication. Contrôle serveur des accès aux objets, pas de lien R2 public.
- Export JSON avec manifeste et liens d'accès aux originaux. Téléchargement séparé nécessaire ; ZIP complet et restauration d'export à développer. Adaptateur local : fichiers sous SRM_MEDIA/originals/<id>, Node.js et SQLite. Aucun identifiant de service dans l'export public.
- Tests unitaires simulés : signatures PDF/PNG, rejet du HTML, propriétaire, accès interdit aux autres contributeurs, crédit/alt requis, accès admin, refus d'accès au fichier non publié, fichier publié et HEAD. Syntaxe des interfaces vérifiée. Le test réel depuis le navigateur reste à faire après création du compte.
- Pas d'antivirus ni de traitement documentaire automatique à ce stade. Une signature de fichier valide ne garantit pas qu'un fichier est sain. Ne pas importer de fichiers confidentiels ni de fichiers d'origine douteuse.

### Politique de compression retenue
Conserver chaque original officiel sans modification et contrôler son empreinte SHA-256. Générer séparément des copies de consultation, en préservant le texte vectoriel et la lisibilité des plans et petits caractères. Prioriser les documents de plus de deux ans, avec optimisation forte adaptative et contrôle humain avant remplacement de la copie de consultation. OCR sur les scans lorsque nécessaire, index plein texte, métadonnées et état du traitement. Repartir de l'original à chaque nouvelle optimisation. Aucun gain chiffré garanti avant mesure des fichiers réels. Prévoir export des originaux et des copies avec manifeste. Le plafond de test actuel sera réévalué avant la migration de masse, en tenant compte des quotas et des coûts ; le stockage des originaux s'ajoute à celui des copies.
