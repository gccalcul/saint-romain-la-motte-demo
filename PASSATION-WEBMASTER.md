# Passation technique — développeur / webmaster

> Actualisation du 9 décembre 2026 : le socle applicatif RGPD testé est déployé sur le Worker pilote existant. Aucun registre externe, cron, purge, rotation automatique ni service antivirus activé. Les outils de sauvegarde autonome et de récupération administrative locale sont livrés dans le dépôt ; la récupération D1 à distance et la MFA restent à traiter. Les instructions ci-dessous relatives à l'hébergement municipal restent applicables. Le retour à une version antérieure ignorant les restrictions est interdit après de nouveaux retraits, sauf procédure garantissant leur maintien.

**Saint-Romain-la-Motte · document vivant · 16 décembre 2026**

Ce fichier centralise tous les raccordements, paramétrages et contrôles différés vers l'hébergement définitif. Il doit être tenu à jour à chaque développement qui ajoute une dépendance, un secret, une tâche planifiée, une migration, un contrôle de production ou un prérequis d'activation. Ne jamais y inscrire de secret, de donnée municipale privée ni d'identifiant d'accès réel.

## 1. État de départ et règles impératives

- Dépôt unique : `gccalcul/saint-romain-la-motte-demo`, référence `main`. Le socle RGPD est déployé depuis le 9 décembre 2026 à 14 h 49 (version 86). Lire `DEVLOG.md` et `pilot/production-manifest.json`. Les anciennes branches sont historiques ; ne pas les redéployer.
- Architecture actuelle : Cloudflare Worker, D1 (SQLite), R2, HTML/JS, API et rôles. Le serveur Node.js fourni dans le ZIP est un outil de reprise **locale**, pas un serveur de production prêt à exposer.
- Priorités : maintenance minimale pour la mairie, coût récurrent faible, continuité de service, réversibilité et minimisation. Ne conserver les originaux que lorsqu'une obligation légale le justifie, ou provisoirement le temps du traitement/du réexamen.
- Aucun changement sur GC Calcul. Compte, domaine, secrets et stockage de destination appartenant à la commune et isolés des ressources de développement.
- Aucun déploiement, contrat payant, changement DNS ou suppression réelle sans accord et recette. Les contrôles unitaires du DEVLOG ne valent pas recette intégrée.
- Les présélections RGPD sont des suggestions de gestion, pas une conformité certifiée. La purge physique et l'antivirus ne sont pas opérationnels à cette date.

**Légende :** « À raccorder » = code/architecture existant à configurer ; « À développer » = fonctionnalité ou adaptation non terminée ; « À valider » = décision, contrôle ou recette nécessaire. Ne cocher une ligne qu'avec preuve datée et responsable identifié.

### Recette et maintenance

Depuis le dépôt, Node.js 22.23.5 et age/unzip : `npm run check:pilot`, `npm test`, `npm run build` (dossier dist/pilot inexistant), `npm run test:live` (lecture seule). La CI unique exécute aussi les parcours Chromium sur corpus fictif. L'ancien build `npm run demo:build` est historique et ne doit pas servir au déploiement. La référence des sept modules est vérifiée contre le manifeste ; ne pas actualiser ce dernier avant une mise en ligne vérifiée.

## 2. Inventaire des raccordements

| ID | Élément | État au 09/12/2026 | Responsable pressenti |
|---|---|---|---|
| H01 | Compte municipal, hébergement, domaine et HTTPS | À valider / raccorder | Webmaster + mairie |
| H02 | Base DB, stockage MEDIA et ressources PDF/OCR | À migrer / raccorder | Développeur |
| H03 | Secrets, MFA, rôles, révocation, accès de secours | À raccorder / développer et tester | Webmaster + mairie |
| R01 | Stockage indépendant RGPD_REGISTRY | Adaptateur candidat développé ; à raccorder | Webmaster |
| R02 | Déclencheur périodique du registre | Handler candidat développé ; à configurer | Webmaster |
| R03 | Registre indépendant : authenticité, fraîcheur, copie hors compte, compaction | À développer / valider | Développeur |
| R04 | Antivirus, quarantaine, analyse bloquante | À développer / raccorder | Développeur + hébergeur |
| R05 | Règles d'archives, durées, DPO et mentions | À valider / compléter | Mairie + DPO + archives |
| R06 | Promotion de copie et suppression physique reprise sur incident | Transaction, staging et orchestration interne candidats ; verrou, autorisations, activation et recette à achever | Développeur |
| B01 | Sauvegarde périodique chiffrée hors hébergeur | Producteur chiffré candidat développé ; à raccorder et recetter | Webmaster |
| B02 | Rotation des sauvegardes et restauration sélective | Restauration sélective et moteur de rotation candidats ; inventaire, verrou et adaptateurs réels à raccorder | Webmaster + développeur |
| M01 | Supervision, alertes, mises à jour, budget | À configurer / tester | Webmaster |
| Q01 | Audit documentaire, recette sécurité, accessibilité et bascule | À effectuer | Développeur + mairie |

## 3. Hébergement et paramètres (H01–H03)

- [ ] Choisir l'offre après comparaison des coûts complets (HT/TTC, domaine, stockage, trafic, sauvegarde, antivirus, maintenance) et des garanties contractuelles. Voir `pilot/PROMPTS-TRANSFERT.txt`. Vérifier localisation effective des données, sous-traitants, transferts, clauses RGPD, réversibilité et support. Ne pas présumer que la gratuité est garantie.
- [ ] Créer une instance de recette isolée sur le compte de la commune ; ne pas lier les ressources GC Calcul. Accès nominatifs, MFA du compte hébergeur, procédures de récupération/révocation.
- [ ] Utiliser le code exact de référence ou un candidat explicitement validé. Construire via `node pilot/build-production.mjs --candidate <nouveau-dossier>` pour les sources divergentes ; ne pas modifier le manifeste de production pour masquer les écarts. Tester les sept modules, les ressources et le retour arrière.
- [ ] Cloudflare : associer les ressources **DB** (D1), **MEDIA** (R2 privé), le secret **PILOT_PASSWORD** (au moins 20 caractères, nouveau secret) ; ajouter **RGPD_REGISTRY** séparément selon R01. Importer comptes, contenus, révisions, propositions, audit, métadonnées et médias sans doubler les triggers. Vérifier clés, empreintes et comptages, y compris les ressources OCR hébergées par parties selon `pilot/vendor/ocr/manifest.json` et `serveOcr`. Ne pas introduire de secret dans Git.
- [ ] Autre hébergeur : adapter le runtime Worker, SQLite/D1 et stockage objet, les opérations réellement utilisées (get/head/put/list et future suppression), la planification et le stockage indépendant. Node.js maintenu compatible node:sqlite (minimum 22.13 pour le serveur actuel). Proxy HTTPS, Host/Origin corrects, cookies Secure, CSRF, processus non-root, pare-feu, disque persistant et service supervisé. Ne jamais exposer directement `pilot/backup-server.mjs` ni les dossiers de données. Le serveur local n'implémente pas encore le binding indépendant.
- [ ] MFA applicative réelle pour les administrateurs et récupération sur hébergement définitif : à raccorder et recetter. Récupération locale préparée : après arrêt du serveur restauré et contrôle d’une sauvegarde privée, exécuter `node pilot/recover-admin.mjs <dossier-instance-local> <identifiant-admin>` depuis un terminal de confiance non enregistré. Génère un mot de passe individuel aléatoire, révoque les sessions du seul administrateur actif choisi, efface son verrou de connexion et journalise le changement dans une transaction. Ne pas exécuter sur une base ouverte par le site ; ce script ne modifie pas D1 à distance et ne récupère pas le secret général. Mettre immédiatement le nouveau mot de passe dans le gestionnaire de mots de passe, fermer le terminal et traiter les anciennes archives selon la procédure de rotation. Pour D1/production : procédure de récupération réservée au propriétaire de l’hébergement, validée en recette avant mise en service. Le secret général et le mot de passe individuel ne constituent pas une MFA. Tester secrétariat, équipe/élus, associations, anonyme ; limiter les droits des comptes techniques.
- [ ] Vérifier domaine/zone DNS, certificat HTTPS, URL absolues du pilote, redirections et liens. Préserver MX, SPF, DKIM, DMARC et services non web. Bascule seulement après validation finale.

## 4. Registre indépendant des retraits (R01–R03)

**Code déployé, raccordement indépendant restant :** `syncIndependentRegistry`, `mergeRestoreRegistries`, `reconcileRestoreSnapshot`, `scheduled` dans `pilot/worker.mjs`, export/état dans Conservation documentaire, restauration dans `pilot/restore-backup.mjs`.

- [ ] Raccorder `RGPD_REGISTRY` à un stockage **privé réellement distinct de MEDIA et du cycle de restauration DB**. Sur Cloudflare : bucket R2 dédié, pas d'URL publique, droits de lecture/écriture limités. Aucun bucket créé à ce stade. Sur VPS : stockage indépendant et adaptateur compatible, hors dossier restauré.
- [ ] Configurer un déclencheur régulier (proposition : une fois par jour ; fuseau de planification à confirmer, UTC pour le Cron Cloudflare) appelant le handler `scheduled`. La synchronisation est également tentée lors de chaque retrait.
- [ ] Initialiser depuis le tableau Conservation documentaire ou `POST /api/rgpd/registry-sync`. Vérifier `GET /api/rgpd/registry-status` (admin) : configured=true, synced=true, historicalRestrictionsMissingFromDB=false. L'export `GET /api/rgpd/restore-registry` consolide la base et les états indépendants. Ne pas confondre statut d'une photo enregistrée avec preuve d'exhaustivité.
- [ ] Mettre en place une copie du registre hors compte hébergeur, contrôle d'authenticité et de fraîcheur, surveillance des échecs et preuve de persistance **avant** une purge. Les instantanés adressés par SHA-256 sous `srm-registry/v1/` évitent l'écrasement d'un état plus récent par un état ancien ; le hash seul ne prouve ni authenticité ni absence d'omission. La date canonique neutre n'est pas une date de fraîcheur.
- [ ] Définir compaction/rétention sans perte des restrictions nécessaires, mesurer le coût et les limites de lecture de tous les états (l'export relit les objets). Ne pas appliquer une règle de cycle de vie qui efface arbitrairement l'historique du registre.
- [ ] Recette : restriction d'un fichier témoin ; panne du stockage indépendant ; retrait public toujours effectif, alerte visible ; rétablissement et relance ; restauration d'une ancienne base sans perte des retraits. Une restauration brute D1 n'applique pas automatiquement la réconciliation. Aucun retour en ligne d'une base divergente ; privilégier la restauration sélective des contenus sains.

## 5. Antivirus et quarantaine (R04)

- [ ] Choisir et chiffrer le moteur lors du choix de l'hébergeur. Piste privilégiée : ClamAV hébergé côté serveur, sans agent à installer sur les postes de la mairie. Logiciel libre ne signifie pas hébergement gratuit. L'estimation antérieure de 5 USD/mois était une base indicative d'offre Workers payante, **pas** un devis du coût total de l'antivirus. Vérifier ressources, stockage, CPU/RAM, mises à jour, trafic, quotas et coût annuel réel. Autre solution seulement après examen de confidentialité et de coût.
- [ ] Développer/raccorder le connecteur d'analyse bloquante : quarantaine privée avant diffusion, analyse des octets réellement publiés (originaux/copies/versions anonymisées/couvertures concernées), cache par empreinte et invalidation si changement du fichier. Inclure imports directs, restaurations et anciens médias. Aucun verdict « sain » simulé en production.
- [ ] Mettre à jour automatiquement les signatures, vérifier santé/âge des signatures, délais et reprise ; refuser la publication d'un fichier infecté, non analysable, chiffré sans contrôle ou non scanné, y compris en cas de panne. Autoriser la conservation du brouillon privé et les usages indépendants du site. Ne pas ouvrir les fichiers suspects pour vérification visuelle.
- [ ] Aucun transfert vers un service public d'analyse (ex. VirusTotal). Tout prestataire externe, localisation et sous-traitance à valider avec DPO. Conserver PDF.js et OCR local/embarqué autant que possible.
- [ ] Tests : EICAR dans une instance isolée, fichier sain, faux positif/procédure de traitement, fichier trop volumineux, panne, signatures périmées, changement de copie, accès direct et publication/restore. Les vérifications de format, métadonnées et SHA-256 déjà codées **ne constituent pas un antivirus**.

## 6. Conservation et conformité (R05–R06)

- [ ] Valider avec commune, DPO et service d'archives compétent les règles par catégorie, références de procédure, durées d'utilité, sort final et autorisations d'élimination applicables. Le délai provisoire de six mois proposé à l'écran est un délai de réexamen modifiable, pas une durée légale CNIL. Conserver l'original légal ailleurs lorsque nécessaire ; ne pas multiplier les copies sans raison.
- [ ] Compléter mentions légales/confidentialité, registre de traitements, contacts DPO/droits des personnes, retrait des données, contrats, incidents et notification selon obligations applicables, traceurs, accessibilité/RGAA et droits de diffusion. Faire approuver les textes et procédures, sans inventer coordonnées.
- [ ] Recetter l'audit documentaire et l'anonymisation : OCR, détection des alertes, images, texte caché, métadonnées, index, couvertures, doublons, liens, révisions/restauration, droits des rôles. Les contrôles textuels ne garantissent pas la détection exhaustive ; les images et données recopiées hors références restent à examiner.
- [ ] Développer la promotion atomique de la copie optimisée approuvée avec identifiant/lien stable, contrôle d'intégrité et verrou/concurrence, journal de reprise de suppression objet. Distinguer une compression équivalente d'une anonymisation. Traiter originaux, dérivés, historiques, index, sauvegardes et empreintes sans fuite ni réapparition. La procédure `GET /api/rgpd/purge-preflight?id=...` est une **simulation non destructive**, pas une autorisation d'effacer.
- [ ] Prototype de recette : `pilot/promotion-plan.mjs`, `tests/rgpd-promotion-plan.test.mjs`. La simulation annule toujours la transaction, n'accède pas au stockage et n'est pas appelée par le Worker. Adapter à une transaction D1 réellement atomique, recalculer la fermeture des restrictions dans la transaction (le prototype reçoit un ensemble externe), vérifier les octets de la copie dans une nouvelle clé `originals/`, mettre à jour les métadonnées de pièces jointes courantes/historiques par lecture canonique sans altérer l'historique légal, et valider l'idempotence/reprise du nettoyage des anciennes clés. Préparer registre et sauvegardes avant tout effet irréversible. Vérifier également l'absence de doublons et de nouvelles contributions sous concurrence.
- [ ] Interdire toute purge tant que le registre indépendant et le cycle des sauvegardes ne sont pas validés, que les preuves légales ne sont pas réunies et que le moteur de suppression n'est pas recetté sur copie isolée.

## 7. Sauvegardes et restauration (B01–B02)

- [ ] Automatiser les sauvegardes cohérentes DB + médias + logiciel, chiffrées, sur support hors hébergeur ; secrets et clés protégés séparément. Fréquence, RPO/RTO et durée/rotation à faire approuver ; l'export ZIP manuel est non chiffré et ne contient pas sessions ni secret général.
- [ ] Mettre en place rotation/suppression des anciennes sauvegardes selon procédure validée. Respecter les obligations d'archives : une sauvegarde technique ne remplace pas l'archive légale. Ne pas effacer de données archivistiques sans autorisation. Prévoir le sort des ZIP déjà téléchargés et des copies locales ; ils ne sont pas modifiés automatiquement.
- [ ] Tester sur données fictives et sauvegarde privée autorisée avec le logiciel courant : `node restore.mjs instance --backup-dir "<ZIP extrait>" --registry "<registre courant indépendant.json>" --require-registry`. Dans le dépôt, utiliser `pilot/restore-backup.mjs`. Node compatible node:sqlite requis. Le registre ne doit pas se trouver dans le dossier du ZIP. `SRM_CURRENT_REGISTRY` et `SRM_REQUIRE_CURRENT_REGISTRY=1` sont aussi pris en charge.
- [ ] Vérifier le manifeste, les comptes, l'intégrité SQLite, les médias, les liens, l'historique et le rapport `rapport-restauration-rgpd.json`. Les fichiers affectés restent exclus de l'instance et les contenus liés neutralisés ; le reste doit fonctionner. Vérifier les informations recopiées indépendamment des références. Les vieux ZIP peuvent embarquer un script qui ignore ces contrôles ; ne jamais republier leur logiciel directement. Sans registre actuel, reprise locale isolée de test uniquement.
- [ ] Tester la récupération après panne, restauration antérieure à un retrait, registre corrompu/manquant, écriture concurrente et sauvegarde partielle. Ne pas bloquer tout le site pour quelques documents concernés ; réserver le refus global à l'impossibilité d'une reprise sécurisée/intègre. Tenir un compte rendu de restauration périodique.

## 8. Exploitation et réception (M01–Q01)

### Dossiers de séance (Q01) — version 93, 16 décembre 2026

- [x] Regroupement public automatique des documents de conseil municipal, CCAS et conseil des enfants par instance/date de réunion, sans fusion des fiches ni changement de leurs identifiants. Conserver les liens individuels, la recherche et les restrictions de diffusion.
- [ ] Recetter le flux authentifié : import multiple, catégorie correcte, date de réunion et numérotation explicites, validation habituelle. Limite actuelle de six pièces jointes par contribution ; plusieurs contributions de même séance se regroupent automatiquement. Si une validation atomique de l'ensemble est demandée, la développer et tester sans contourner les contrôles par pièce. Vérifier les dates ambiguës, les convocations dont la date de publication diffère, les rectificatifs et les dossiers incomplets. Ne pas inventer de date de séance.
- [ ] Vérifier les deux publications de même titre du 02/12/2026 (« Aménagement du jardin pédagogique »), ainsi que les fiches sans PDF local ; décider de la suite avec le secrétariat. Contrôler les routes de dossier et les anciens liens individuels sur l'hébergement définitif. Voir DEVLOG, jalon du 16/12.

### Autonomie vis-à-vis de l'ancien site (H01 / Q01)

- [x] Nettoyage des liens redondants réalisé lors de la recette F1–F2 du 8 décembre 2026 : dédoublonnage des références, priorité aux PDF locaux et remplacement des anciens liens de téléchargement Neopse lorsqu'un fichier local était disponible. 132 destinations internes vérifiées à cette date.
- [ ] Avant la fermeture de l'ancien site ou la bascule DNS, recenser les liens encore dirigés vers `st-romain-la-motte.fr`, Neopse et leurs fichiers distants. Les notices historiques conservées volontairement comme sources ne doivent pas devenir des liens morts ou des renvois circulaires vers le nouveau domaine : préserver la provenance et, lorsque les droits le permettent, conserver une référence documentaire locale pérenne.
- [ ] Examiner les **55 fiches documentaires publiques sans PDF local** recensées le 9 décembre 2026. Ce nombre ne correspond pas nécessairement à 55 fichiers manquants : distinguer les notices autonomes, les liens externes légitimes et les fichiers dépendant réellement de l'ancien hébergement. Récupérer ou remplacer les fichiers nécessaires après contrôle des droits et de la confidentialité, sans publication automatique.
- [ ] Rendre portables les URL absolues pointant vers le pilote dans les contenus, notamment les liens vers ses médias et bulletins. Tester les téléchargements, les références internes et les liens externes sur le domaine définitif avant résiliation de l'ancien service. Consigner les dépendances résiduelles et leur traitement dans la recette de passation.


- [ ] Supervision des erreurs, saturation/quotas, stockage, échéances de certificat, sauvegardes, scanner et registre. Alertes techniques au webmaster ; solliciter la mairie uniquement pour décision métier ou incident. Limiter les données personnelles dans les journaux ; définir leurs durées.
- [ ] Définir responsables, accès de secours, mises à jour de sécurité des dépendances/OS, tests de régression et procédure de rollback. Audit de sécurité indépendant recommandé avant ouverture. Budgets/alertes de consommation validés ; aucun montant garanti à ce stade.
- [ ] Lancer les tests du dépôt avec un Node compatible (dont node:sqlite) et les contrôles du build candidat ; exécuter des essais HTTP authentifiés, navigateurs/mobile, PDF/OCR, performances et sauvegardes réelles sur environnement isolé. Lire les limites de chaque lot du DEVLOG : les assertions extraites/simulées ne suffisent pas.
- [ ] Auditer le corpus effectivement migré (comptages et empreintes), corriger les alertes, vérifier fichiers sensibles et droits. Pas de purge ni de transfert à un tiers pendant l'audit.
- [ ] Avant mise en ligne : faire approuver la recette technique, la conformité, les responsabilités, le coût et les modalités de transfert. Geler les écritures le temps du dernier export, vérifier le registre actuel, restaurer sélectivement, comparer les écarts, puis basculer le DNS sur accord. Plan de retour arrière code + données sans réintroduire de fichiers retirés ni perdre de nouvelles contributions. Mettre à jour la visite guidée et la documentation.

## 9. Suivi de recette à compléter (sans secrets)

| ID | Responsable | Date | Preuve / référence non sensible | Résultat |
|---|---|---|---|---|
| H01–H03 | À désigner | — | — | Non réceptionné |
| R01–R03 | À désigner | — | — | Non réceptionné |
| R04–R06 | À désigner | — | — | Non réceptionné |
| B01–B02 | À désigner | — | — | Non réceptionné |
| M01–Q01 | À désigner | — | — | Non réceptionné |

**Références :** `DEVLOG.md` (état détaillé et tests), `pilot/BACKUP-README.txt` (reprise), `pilot/PROMPTS-TRANSFERT.txt` (migration guidée), `pilot/production-manifest.json` (référence déployée), `tests/rgpd-*.test.mjs`.

**Règle de maintenance :** à chaque nouvelle fonctionnalité, ajouter ici son raccordement éventuel, la configuration attendue, les tests et le statut réel. Tenir le DEVLOG synchronisé. Quand un point est résolu, noter la preuve et la date ; ne pas simplement supprimer la ligne.

### R06 — Compatibilité lecture des PDF promus (F8.1A.7f)
- [ ] Recetter la lecture canonique sur les routes publiques, catalogue, historique, contributions et médiathèque ; les anciens liens `?copy=1` et `?original=1` doivent servir la version définitive validée sans accès à l'ancien objet. Vérifier la fermeture des restrictions via le journal de promotion. Un retrait de redondance seul ne rend pas le PDF confidentiel ; un retrait de confidentialité de l'ancien PDF doit également bloquer le PDF promu.
- [ ] Recetter une sauvegarde post-promotion et une sauvegarde antérieure : la correspondance indépendante entre identifiant, tailles et SHA-256 permet désormais de récupérer la copie approuvée exacte. Sans correspondance valide, la famille concernée reste écartée. La recette ZIP réelle et l'authentification du registre restent nécessaires.
- [ ] La compatibilité de lecture ne constitue pas un moteur de promotion. Aucun endpoint d'écriture ou de purge actif ; achever et tester la transaction D1, l'adaptateur objet et le journal de reprise, puis valider les prérequis R01–R06 et B01–B02 avant tout effacement.


### R06 — Transaction et nettoyage reprenable (F8.1A.7g)
- [ ] Intégrer le staging réel de la copie approuvée : nouvelle clé privée immuable, taille/SHA-256 relus, absence de collision, vérification des octets et équivalence préalablement validée. Construire le plan à partir des données serveur, jamais à partir de paramètres non vérifiés du navigateur.
- [ ] Recetter `buildPromotionBatch` / `executePromotionBatch` sur D1 isolée (ou adaptateur transactionnel équivalent). Six requêtes dans un seul batch atomique : garde de toutes les références/règles et droits, changement du média, retrait de la ligne de copie, empreinte de retrait, audit et contrôle final. Refus de garde ou de postcondition par contrainte NOT NULL doit annuler tout le lot ; vérifier aussi les collisions et la concurrence. La ligne de copie supprimée en SQL ne correspond pas à un effacement d'objet.
- [ ] Raccorder `resumePromotionCleanup` à un orchestrateur autorisé, avec preuve indépendante d'autorisation d'élimination, de sauvegardes compatibles et de persistance du registre, et exclusion mutuelle des restaurations, promotions, sauvegardes en cours et opérations concurrentes touchant les clés. Ne pas fournir une fonction d'autorisation qui retourne simplement true. Les fonctions ne sont appelées par aucune route ni tâche planifiée à cette date.
- [ ] Recetter sur stockage isolé : relecture du PDF définitif, contrôle du registre consolidé, contrôle des deux anciennes clés et de leurs empreintes, interruption entre les deux effacements, reprise après réponse perdue, ancienne clé déjà absente, registre indisponible/divergent, journal changé, restauration ancienne, erreur de suppression, clôture conditionnelle. Le journal reste en attente si un contrôle échoue. Les correspondances minimales sont désormais intégrées au registre candidat ; vérifier leur persistance indépendante et leur authenticité avant effacement.
- [ ] Recetter la preuve de correspondance original/copie dans le registre indépendant et la restauration sélective avant activation ; valider R01–R06 et B01–B02. Aucun traitement automatique destructif activé par ce lot.


### R06 — Reprise antérieure à une promotion (F8.1A.7h)
- [ ] Le champ facultatif promotions du registre v1 contient identifiant, empreintes et tailles original/final. Confirmer l'export, la fusion des snapshots indépendants, la persistance avant effacement, l'authenticité et la fraîcheur. Une correspondance contradictoire ne doit pas autoriser la récupération de ce document. Une restriction de confidentialité doit se propager aux empreintes liées ; un simple retrait de redondance ne doit pas bloquer la copie finale.
- [ ] Recette avec archive antérieure contenant l'original et une copie approuvée exacte : original exclu, copie récupérée avec même ID et clé optimized/, ancienne publication accessible, rapport recovered, ZIP source inchangé. Vérifier également l'absence de copie, une copie non approuvée, une empreinte différente, des preuves contradictoires et une restriction de confidentialité. Tester ensuite une nouvelle sauvegarde de l'instance réconciliée, y compris /api/backup/asset sur une clé optimized/ devenue canonique. Aucun traitement destructif activé.


### R06 — Orchestration de promotion et reprise (F8.1A.7i)
- [ ] Le point d'intégration interne `orchestratePromotionCandidate(env,user,id,controls)` relie réservation, staging, promotion et nettoyage. Il n'est appelé par aucune route ni tâche planifiée. Fournir côté serveur les contrôles `withExclusive(id,work)` et `authorize(phase,state)` ; jamais depuis un corps de requête HTTP. La fonction de verrou doit exclure les opérations concurrentes touchant le média et les sauvegardes/restaurations pendant les phases critiques, y compris les opérations externes. Ne jamais utiliser un simple callback qui exécute sans verrou ou autorise systématiquement.
- [ ] Recetter la réservation persistante `rgpd:promotion-stage:<id>`, le fingerprint du périmètre, la relecture SHA-256 de l'original, de la copie approuvée et de la clé finale, et l'écriture conditionnelle sans écrasement. Une réponse perdue doit reprendre la même clé ; une réservation obsolète doit être isolée, pas automatiquement écrasée. Prévoir procédure de réconciliation et nettoyage des réservations abandonnées/objets orphelins, sans affecter de média référencé. Mesurer l'espace temporaire, les limites de mémoire, CPU et sous-requêtes.
- [ ] Le batch D1 avec réservation ajoute deux instructions aux six précédentes : garde du journal de staging exact et suppression atomique des marqueurs de staging/garde. Vérifier le rollback intégral en cas de réservation modifiée, droits/règles changés, collision ou erreur SQL. En cas de réponse perdue après commit, repartir du journal de promotion sans recommencer l'opération.
- [ ] Raccorder l'autorisation indépendante par phase (stage, promote, cleanup, cleanup-object) aux décisions de conservation validées, à la politique de sauvegardes et au registre authentifié. La synchronisation du registre est vérifiée avant promotion et pendant le nettoyage ; les preuves de correspondance doivent être effectivement persistées et récupérables avant effacement. Prévoir une file de travail bornée, supervision et relance sur incident. Un document bloqué ne doit pas suspendre les autres traitements ni le site.
- [ ] Recette de bout en bout sur environnement isolé : vrais objets, D1, sauvegarde ancienne/nouvelle, interruption à chaque étape, refus d'autorisation, verrou perdu, quotas et nettoyage des objets orphelins. L'adaptateur Node local devra supporter l'écriture conditionnelle et la suppression avant utilisation de cette orchestration. Aucun déclencheur destructif activé par ce lot.


### B01–B02 — Politique et simulation de rotation (F8.1A.8)
- [ ] Dans Sauvegarde et transfert, enregistrer une politique validée. Proposition : sauvegarde quotidienne, un point journalier pendant 7 jours, un point hebdomadaire jusqu'à 4 semaines, durée maximale souhaitée 30 jours, au moins 2 points dont la restauration a été vérifiée. Ces valeurs sont des choix de gestion, pas des durées légales ; adapter au RPO/RTO et aux obligations. Les archives légales ne relèvent pas de cette rotation technique.
- [ ] Raccorder le producteur de sauvegardes cohérentes, chiffrées, hors compte hébergeur et le service privé BACKUP_INVENTORY (service binding ou adaptateur équivalent) : GET https://backup-inventory.internal/inventory, JSON {complete:true,authenticated:true,generatedAt:<ISO>,items:[{id,createdAt,managed,complete,encrypted,integrityVerified,restoreVerified,manifestHash,hold}]}. Les booléens ne doivent être émis qu'après vérification par le service de confiance ; un inventaire non exhaustif, non authentifié, périmé ou mal formé est refusé. Ne jamais exposer ce service publiquement ni transmettre les archives au Worker. Identifiants opaques, aucune donnée documentaire ou secret dans l'inventaire.
- [ ] Le handler scheduled lance une simulation lorsque la politique est enregistrée et le service raccordé ; utiliser le déclencheur quotidien existant prévu R02. Route administrative POST /api/backup/rotation-preview pour contrôle ponctuel et GET /api/backup/policy pour état. Le rapport enregistré est un résumé, pas une preuve d'effacement ni de bonne restauration. Surveiller les échecs et l'âge du rapport ; aucune suppression ni création automatique de ZIP par ce code.
- [ ] Vérifier les derniers points de reprise réellement testés, la fraîcheur des sauvegardes, les protections/hold, les archives inconnues, la limite de durée et les changements de politique. Le plan conserve les points de reprise minimaux même au-delà de la durée souhaitée et signale le conflit. Une sauvegarde ancienne ne doit pas être conservée indéfiniment par défaut : résoudre le conflit par production et test d'une sauvegarde récente, pas par effacement aveugle.
- [ ] Développer/raccorder l'exécution de rotation avec nouvelle vérification indépendante des preuves, clés, manifestes, dépendances, sauvegardes en cours, rétention légale, copies hors compte et autorisations. L'élimination des anciens originaux exige la maîtrise de toutes les copies techniques concernées et la procédure de restauration sélective. Une simple simulation ou un inventaire incomplet ne suffit pas. Ne jamais appliquer la rotation ordinaire au registre RGPD indépendant. La purge physique reste désactivée.


### Q01 — Audit rétroactif des contenus (F8.1A.9a)
- [ ] Dans Conservation documentaire, lancer l'audit admin sans publication concurrente ; comparer le nombre de contenus réellement parcourus avec l'inventaire D1, vérifier alertes, couverture, arrêt/reprise par relance, erreur, pagination, ouverture du bon contenu et rejet d'une révision modifiée. Tester l'accès interdit pour un compte non administrateur. Les résultats temporaires ne valent pas une attestation de conformité.
- [ ] Contrôler séparément le binaire des médias, images, documents sans OCR, métadonnées, couvertures, références historiques, fichiers orphelins, liens externes et droits. Le détecteur textuel n'est pas un antivirus. Recetter l'anonymisation et le retrait sur une copie isolée ; vérifier que la recherche et les anciens liens ne divulguent plus les données concernées. Ne pas supprimer ni ouvrir des fichiers potentiellement infectés avant contrôle.


### Q01 — Résultats agrégés de l'audit réel (F8.1A.9b–9c)
- [ ] Premier passage du 9 décembre sur la base pilote : 850 contenus publiés, 174 alertes textuelles (principalement coordonnées), 149 incomplets sans alerte, aucun signalement de niveau élevé selon les règles v1. Vérifier en priorité les sept mentions de domiciliation potentiellement renseignées dans les PDF, puis les autres alertes ; ne pas assimiler un formulaire vierge ou une mention informative à une divulgation. Ne consigner aucune valeur personnelle dans Git.
- [ ] Contrôler les 149 PDF distincts avec au moins une analyse manquante/partielle et les 267 images distinctes référencées. Vérifier les 35 médias sans référence de pièce jointe publiée, dont 18 sans référence de pièce jointe retrouvée dans documents/révisions/contributions. Contrôler autres références et obligations archivistiques ; aucun effacement sur la base de cet inventaire. Vérifier physiquement les objets et dérivés, scanner les binaires avant ouverture, compléter l'OCR et revue visuelle.
- [ ] Recetter le tri, filtres, retour direct à Conservation documentaire avec résultats temporaires conservés pour le même compte, refus de révision obsolète, arrêt du parcours pendant requête et isolation entre comptes. Relancer le passage après corrections et consigner les décisions de diffusion. Les chiffres ci-dessus ne sont pas un certificat de conformité.


### R05/Q01 — Dossier réglementaire (F8.1A.10)
- [ ] Renseigner une seule fois la fiche de réception dans `pilot/CONFORMITE-MENTIONS.md` et compléter `pilot/REGISTRE-TRAITEMENTS.md` avec le DPO ; intégrer les huit fiches au registre communal existant. Les bases proposées, durées, destinataires et transferts ne sont pas validés. Distinguer responsable du pilote et commune après transfert.
- [ ] Publier les trois textes via le circuit éditorial après validation ; corriger la notice pilote obsolète (accès public sans compte), confirmer l'identité et le canal du responsable du pilote si maintenu accessible. Vérifier les liens dans les formulaires et la cohérence du libellé d'accessibilité avec le résultat de recette. Déclaration RGAA, schéma pluriannuel et plan d'action, canal d'assistance et recours à établir.
- [ ] Examiner en navigateur les cookies, stockage local, requêtes tierces, journaux de l'hébergeur et services externes ; documenter les exemptions et mettre en place le consentement si nécessaire. Définir la durée et le retrait des brouillons locaux sur les postes partagés.
- [ ] Avant ouverture officielle : preuve versionnée du consentement aux avis, retrait par référence avec procédure de vérification proportionnée, durée de conservation et suppression effective à recetter, y compris copies et sauvegardes. Aucun nouveau système de demande de droits ne doit collecter des données supplémentaires sans nécessité. Les mentions courtes déjà présentes dans le candidat ne remplacent pas la notice complète.
- [ ] Les deux nouveaux documents sont dans Git, non inclus dans le ZIP actuellement déployé ; joindre à la prochaine sauvegarde logicielle / dossier de transfert validé. Aucun secret ni donnée privée dans ces fichiers.


### R05/Q01 — Consentement et retrait des avis (F8.1A.11)
- [ ] Recetter le questionnaire et les deux interfaces : consentement volontaire/versionné, référence et code secret générés correctement, absence du code brut dans la base et la liste, copie des informations, perte de réponse et réessai, refus des collisions et du mauvais code. Vérifier protection contre abus, origine HTTP, absence de secrets dans les journaux et révocation après retrait. Le retrait autonome ne concerne que les nouveaux avis ; canal de demande proportionné pour les anciens ou codes perdus, retrait administratif après vérification.
- [ ] Recetter le marqueur de retrait dans le registre indépendant, synchronisation en panne et reprise, restauration d'un ZIP antérieur avec logiciel courant, refus de réinsertion, absence de l'avis retiré et conservation des autres. Ne jamais republier une sauvegarde brute ou un ancien runtime ; la synchronisation doit être authentifiée et complète. Aucun ZIP ancien n'est effacé par le retrait dans la base active.
- [ ] Approuver la durée des avis avec le DPO (90 jours = simple proposition de simulation), durée des marqueurs, politique effective de conservation et rotation des archives techniques. La simulation ne supprime rien ; automatisation à finaliser avant mise en service si retenue. Mettre à jour la notice et le registre des traitements avec la version et le canal approuvés.


### Q01 — Recette intermédiaire F8.1A.12
- [ ] Consulter `pilot/RECETTE-RGPD.md` : 16 suites rejouées sur environnement adapté, 363 assertions JS (dont 8 après correctif) et 65 contrôles SQL locaux. Exécuter les 20 fichiers RGPD avec Node 22 récent sur une copie intégrale ; joindre sorties, version et commit. Rejouer build et manifeste, tests en navigateur et instance isolée avant déploiement.
- [ ] Vérifier que le retrait d'un avis ne réinitialise pas le quota journalier, que le jour connu est conservé après restauration, que les anciens marqueurs sans date ne sont pas falsifiés et que les limites de croissance du registre sont maîtrisées. Tester la suite native des avis (crypto, HTTP, SQLite), non exécutée intégralement durant cette campagne.
- [ ] Suivre les neuf portes de réception du dossier : tests/build, navigateur, instance isolée, registre, sauvegardes, suppression, corpus, gouvernance, sécurité/accessibilité. Pas de mise en service tant que les contrôles requis et les validations ne sont pas acquis.


### Q01 — Recette native et build F8.1A.13
- [x] Rejouer les tests natifs : run GitHub Actions 48302734289, 48 tests sur 21 fichiers, Node v22.23.5, zéro échec. Sept modules candidats construits et manifeste de production inchangé. Voir pilot/RECETTE-RGPD.md. La recette automatique ne se déclenche que sur f8-1-rgpd, sans secrets ni déploiement.
- [x] Tester le script CLI réel sur une archive extraite fictive : SQLite, fichiers exclus, copie approuvée, retrait d'avis, intégrité, archive corrompue et refus d'écrasement. Les binaires OCR de test sont factices ; génération/extraction d'un ZIP complet et fonctionnement navigateur non validés.
- [x] Corriger la lenteur du détecteur sur les longs textes OCR ; test limite ramené de 54,69 s à 7,62 ms, test de non-régression ajouté.
- [ ] Rejouer après tout changement technique ; actualiser les actions GitHub épinglées (avertissement runtime Node 20), maintenir le workflow en lecture seule et sans déploiement. Recette des portes B à I, sauvegarde/registre indépendants et procédures de réception à compléter.


### R01–R06 / B01–B02 / Q01 — Clôture du socle portable F8.1A.14–15
- [x] Préparer le producteur Node/age, l'export HTTPS en lecture seule et le checkpoint Ed25519 signé. Essais de chiffrement, déchiffrement et intégrité ZIP sur fixtures, vérification de signature et fraîcheur, 54 tests natifs et build réussi (run 48304524186).
- [x] Préparer le moteur conditionnel de rotation, non activé et sans adaptateur destructif.
- [ ] Suivre `pilot/TRANSFERT-FINAL.md` lors du choix de l'hébergeur : clés et stockage indépendants, secret BACKUP_READ_TOKEN, planification, alertes, verrou global, inventaire de confiance, vérification de restauration, rotation et contrôle du registre. Les nouveaux outils sont hors ZIP déployé ; joindre les sources de confiance au transfert. Ne jamais supposer que le checkpoint signé prouve l'exhaustivité du registre.
- [ ] Choisir et recetter la MFA effective et l'antivirus/quarantaine ; leurs intégrations applicatives ne sont pas livrées. Rétention effective des avis, purge physique, recette navigateur/OCR, audit sécurité/accessibilité, corpus et validation DPO restent ouverts. La clôture de préparation n'autorise ni publication ni suppression.

### Q02 — Débogage transversal F8.2
- [x] Mettre en place une CI Chromium sur Worker et SQLite isolés, corpus et comptes fictifs, sans accès à la production.
- [x] Corriger recherche sur corpus incomplet, actualisation de la liste des comptes et affichage des erreurs d'avis. Rejouer les 12 parcours navigateur (run 48306569716), y compris import et anonymisation réels PNG/PDF, zéro exception JS. 54 tests RGPD natifs et build réussis.
- [x] Rectifier l'URL de téléchargement du fichier de langue française OCR (branche gh-pages) ; empreinte et taille vérifiées à l'installation.
- [ ] À la réception : recetter sur l'hébergeur cible, vérifier corpus réel, liens externes, navigateurs hors Chromium, appareils, charge, accessibilité RGAA, sécurité et fonctions non couvertes. Revoir les anciens scripts de test autonomes dont les fixtures sont obsolètes. Les corrections restent candidates ; aucun déploiement effectué.

- [x] Validation étendue run 48307792227 : 54/54 natifs, 16/16 parcours navigateur, zéro exception JS. OCR réel français sur scan de recette, isolement des associations, date du calendrier et conservation du brouillon après panne. Build candidat OK. Recette sur stockage et hébergeur réels toujours à faire.
