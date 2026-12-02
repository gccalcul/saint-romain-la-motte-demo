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
Conserver l'original importé sans modification et contrôler son empreinte SHA-256. Générer séparément une copie PDF optimisée, en préservant le texte, la pagination, les plans et la lisibilité des petits caractères. Le stockage du site conserve les originaux pendant deux ans maximum à compter de leur import (convention de calcul proposée, à confirmer avant activation). À échéance, conserver seulement la copie optimisée validée, les métadonnées et le texte indexé. Exception de sécurité : aucune suppression tant que la copie optimisée n'est pas vérifiée, et pour un document administratif officiel tant que l'original authentique n'est pas confirmé conservé dans les archives de la commune ou qu'une élimination régulière n'est pas autorisée. Le site n'est pas un système d'archivage légal. Préserver les URL publiques et distinguer explicitement original et copie de consultation ; journaliser la vérification et la purge. Ne jamais présenter un PDF recompressé comme un original signé. Prévoir export avec manifeste avant purge et un mode simulation sans suppression ; aucune règle R2 d'expiration aveugle. Aucun gain chiffré garanti avant mesure des fichiers réels. Cette politique est une décision de conception, pas une fonctionnalité active.

Seuils initiaux de compression PDF (ajustables après mesures) : ne pas lancer de compression sous 512 000 octets (512 ko décimaux). À partir de ce seuil, privilégier la compression sans perte pour les PDF textuels/vectoriels ; ne jamais rasteriser des pages textuelles pour les alléger. Pour les images intégrées et les scans, optimiser leur résolution et leur encodage en conservant la lisibilité et la couche texte existante. Ne retenir une copie optimisée que si le gain est à la fois d'au moins 20 % et de 100 000 octets (100 ko), et si le contrôle qualité est concluant. Sinon, écarter la copie générée et conserver le fichier unique comme version de consultation : la rétention à deux ans s'applique à l'original redondant, jamais à l'unique fichier valide. OCR et indexation indépendants du seuil de compression. Prévoir tests aux bornes, mesure des gains et réglage des seuils avant activation.

## V3.0 — analyse documentaire dans le navigateur

- PDF.js 5.4.149 (Apache 2.0) archivé dans `pilot/vendor/pdfjs`. Deux modules distribués, vérifiés par leurs empreintes Git et servis sous la même origine. Le Worker récupère uniquement les modules publics depuis un commit GitHub figé ; le serveur portable lit les copies locales. Aucun PDF ni texte extrait n’est envoyé à un prestataire de traitement externe.
- Après import d’un PDF ou sélection depuis la médiathèque, extraction automatique du texte existant, propositions de titre/date/catégorie (heuristiques, pas de déduction certaine), correction manuelle, reprise volontaire du texte dans le corps Markdown, indexation sur confirmation puis validation de la publication. Les analyses non indexées sont exclues de l’API publique. Le secrétariat voit l’extrait dans la contribution avant validation.
- Limites volontaires du pilote : fichier 5 Mio, 40 pages et 16 000 caractères analysés par fichier, 42 ko de texte cumulé par publication, limite existante de 100 ko pour la requête JSON, délai d’analyse de 45 secondes. Les analyses partielles et scans probables sont signalés ; OCR, conversion HTML structurée et copies PDF optimisées restent à développer. Aucun traitement automatique des anciennes références distantes dans cette version.
- Original et SHA-256 inchangés. Aucun service supplémentaire activé. Les fichiers PDF non fiables restent à proscrire : l’analyse de texte n’est pas un contrôle antivirus. Le module PDF n’exécute pas de scripts du document et le mode eval est désactivé.
- Vérifications : syntaxe des modules applicatifs et des fonctions publiques modifiées ; test simulé de validation des métadonnées et exclusion des extraits non approuvés. Test authentifié avec un véritable PDF textuel puis un PDF scanné nécessaire avant extension aux archives.

## V3.1 — catalogue repliable et moteur PDF embarqué

Le catalogue des contenus existants est replié à l’ouverture d’un formulaire, et reste consultable en dépliant son en-tête. Les deux modules PDF.js sont maintenant embarqués comme modules texte `pdf-engine.txt` et `pdf-worker.txt` dans le Worker pilote, avec `entry.mjs` les transmettant à `createWorker({site,admin,pdfVendor})`. Aucun appel GitHub à l’exécution dans ce déploiement. Empreintes Git des deux modules contrôlées avant déploiement. Le serveur portable conserve ses copies locales. Le chargement authentifié dans le navigateur et l’extraction restent à vérifier.

## V3.4 — OCR français dans le navigateur

Tesseract.js 6.0.1, core LSTM 6.0.0, modèle français rapide. Les quatre ressources (environ 4,74 Mo) sont dans le bucket privé R2 du pilote sous `vendor/ocr-v6/`, en parties à concaténer selon le manifeste. Le Worker ne sert que les noms autorisés, après authentification, contrôle de taille et empreinte Git SHA-1. Toutes les empreintes des objets R2 assemblés ont été vérifiées après upload. Aucun appel de traitement externe ; les pages sont rendues en canvas puis reconnues dans le navigateur. Installation portable : `node pilot/setup-ocr.mjs` avant le démarrage (télécharge les ressources publiques, vérifie les empreintes et échoue si elles diffèrent). Conserver le manifeste et les quatre ressources dans les sauvegardes techniques. Le texte déjà présent reste prioritaire ; OCR automatique pour les pages comportant moins de 20 caractères non blancs, au plus 8 tentatives OCR par document, 40 pages et 16 000 caractères au total, délai global 180 secondes. Confiance OCR <75 signalée comme partielle ; seuil heuristique, pas une garantie. L'original reste intact ; relecture et confirmation avant indexation. La syntaxe et les actifs sont vérifiés, le test navigateur authentifié reste nécessaire. L'OCR portable nécessite les ressources installées ; sinon l'extraction textuelle continue et le scan reste à traiter.
