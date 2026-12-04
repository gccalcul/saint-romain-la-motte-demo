# Suivi du développement — Saint-Romain-la-Motte

Dernière mise à jour : 3 décembre 2026  
Version de référence du site unique : **V3.16.5**.

Ce fichier est le point de reprise entre les conversations et les sessions de développement. Projet de démonstration non officiel, indépendant de GC Calcul.

## État actuel

| Jalon | Acquis rapportés lors des sessions précédentes |
| --- | --- |
| V1.4–V1.6 | Démonstration Cloudflare, visite guidée, navigation et recherche améliorées, agenda avec exports ICS/CSV, annuaire avec export VCF, enrichissement patrimonial. |
| V1.8 | Version antérieure conservée. |
| V2.3 | Administration raccordée à D1 et R2 ; publication d'un article test. Actualités sous forme d'articles individuels avec source. |
| V2.4 | Actualités : texte à gauche, image à droite (28 %), fond vectoriel thématique par catégorie en l'absence d'image, adaptation mobile. |
| V3.4 | Import PDF avec extraction directe par PDF.js et OCR Tesseract en français pour les pages scannées ; prise en charge annoncée des PDF mixtes. |
| V3.4.1 | Correction des dates dans les noms PDF avec underscores, 13 tests logiques réussis, correctif déployé. |
| V3.4.2 | Menu des salles et adresse libre dans le formulaire événement ; déployé. |
| V3.5 | OCR des affiches, préremplissage des événements et conversion d'une page PDF en couverture JPEG ; déployé. |
| V3.5.1 | OCR affiches trois lectures, prétraitement, choix du meilleur texte et garde-fou contre le bruit ; déployé. |
| V3.5.2 | Avertissement sur les affiches IA et consigne de rédaction prête à copier ; déployé. |
| V3.6 | OCR PDF par lots, barre de progression, pause et reprise, sauvegarde des pages terminées ; déployé. |
| V3.7 | Compression locale des scans simples, copie de consultation validée, simulation de rétention ; déployé. |
| V3.7.1 | Rétention anticipée simulée pour originaux >3 Mo et gain ≥60 % ; déployé. |
| V3.8 | Tableau de stockage du secrétariat, statistiques et retour à l'original sans suppression ; déployé. |
| V3.9 | Sauvegarde ZIP autonome, manifeste et restauration SQLite locale ; déployé. |
| V3.10 | Import serveur des illustrations recensées, galeries de 60 médias sur pages permanentes ; déployé. |

Les jalons ci-dessus sont issus des comptes rendus de développement, non d'un nouvel audit du code. Les versions intermédiaires non documentées ne sont pas reconstituées artificiellement.

## Dernière session — OCR (V3.4)

- Moteur OCR exécuté dans le navigateur, ressources hébergées sur l'infrastructure du projet, sans abonnement ni envoi des PDF à un prestataire OCR.
- Conservation du texte natif du PDF et reconnaissance des pages images.
- Signalement des résultats peu fiables, relecture humaine avant publication, conservation des originaux.
- Limite actuelle annoncée : 8 pages scannées par document.
- PDF témoin : délibération de deux pages converties en images, sans couche textuelle.
- Déploiement et intégrité des ressources annoncés vérifiés ; premier essai utilisateur apparemment réussi le 2 décembre. Recette complète non effectuée.

## Recette technique V3.4.1 — 2 décembre 2026

- Comparaison des empreintes Git des modules déployés et du dépôt : administration et Worker identiques avant correction. Après déploiement, seul le module d’administration a changé ; les cinq autres modules ont conservé leurs empreintes. L’administration déployée correspond au nouveau fichier GitHub. Les modules générés du site et de l’entrée ont été comparés avant/après, pas reconstruits.
- 13 cas logiques exécutés avec moteurs PDF/OCR simulés : texte natif, scan, mixte, confiance faible, 9 scans, OCR indisponible, 41 pages, 16 000 caractères, suggestions/indexation, quatre cas de date. Tous réussis après correction des séparateurs underscores. Test reproductible : `node pilot/test-pdf-analysis.mjs` (pas une recette OCR réelle).
- Correctif de `pdfDate` déployé à 100 % sur le pilote ; D1, R2 et secret d’accès conservés par héritage strict, présence vérifiée après déploiement. Aucun contenu modifié ni opération sur GC Calcul.
- Limites actuelles confirmées dans le code : 5 Mio/fichier, 40 pages, 8 tentatives OCR, 16 000 caractères/fichier, 42 ko cumulés par publication, délai global 180 s. Un dépassement de délai peut faire perdre l’analyse en cours : amélioration à prévoir.
- La recette authentifiée avec PDF réels, la qualité effective de reconnaissance, l’indexation publique et le téléchargement de l’original restent à vérifier.

## V3.4.2 — lieux des événements (2 décembre 2026)

- Menu des lieux : salle municipale, salle E.R.A. (gymnase), salle paroissiale, autre lieu/adresse personnalisée. Adresse préremplie et modifiable ; valeur existante conservée à la réouverture ; champ facultatif. Seul `place` est enregistré, sans changement du schéma.
- Sources : [salle municipale](https://www.roannais-tourisme.com/equipement/salle-municipale-salle-a-louer/), [salle E.R.A.](https://www.loiretourisme.com/offres/salle-e-r-a-gymnase-salle-a-louer-saint-romain-la-motte-fr-3634097/), [présentation de la commune](https://www.roannais-tourisme.com/commerces-et-services/mairie-de-saint-romain-la-motte/). Rue de la salle paroissiale à confirmer, aucun numéro inventé. Liste initiale codée dans l’interface ; gestion des lieux par le secrétariat à envisager.
- Syntaxe JS et sept cas de logique simulés vérifiés. Déploiement à 100 %, empreinte du module administration identique à GitHub, autres modules inchangés, D1/R2/secret conservés. Test interactif authentifié encore à faire.
- Nouvelle priorité fonctionnelle : permettre à une association d’importer son affiche PNG/JPEG/WebP/PDF et proposer automatiquement les champs d’un événement (titre, date, horaires, lieu parmi les salles ou adresse libre, organisateur, description et tarif si explicites). OCR image local puis interprétation prudente, aucune donnée inventée, relecture obligatoire. Implémenté en V3.5 (voir ci-dessous).

## V3.5 — affiches associatives et couvertures PDF (2 décembre 2026)

- Formulaire événement : import en premier. Analyse automatique des PNG/JPEG/WebP par Tesseract français local (segmentation texte dispersé, dimension de travail maximale 2400 px, 120 s) et des PDF par le moteur existant. Préremplissage des champs vides si confiance OCR >=75 ou extraction PDF prête ; commande manuelle après correction du texte pour les résultats partiels. Actualités : analyse et reprise sur demande.
- Suggestions heuristiques : titre, texte, catégorie événementielle, date française avec année explicite, horaires, lieu parmi les salles connues ou adresse explicitement indiquée, téléphone et courriel uniques. Organisateur, tarif et autres informations restent dans le texte reconnu ; pas de champs dédiés ni de reformulation générative. Dates multiples, invalides ou sans année laissées vides ; horaires ambigus non repris ; salles extérieures explicites conservées en texte libre. Les champs saisis ne sont pas écrasés. Relecture humaine indispensable. Texte OCR image conservé dans le brouillon local, pas dans les métadonnées serveur ; champs repris enregistrés normalement. Pas d'indexation séparée du texte OCR image, mais le corps repris est recherchable selon le fonctionnement existant.
- PDF : choix de la page, bouton Créer l'image de couverture, confirmation des droits, rendu PDF.js local puis JPEG (1800 px max, qualité 0,9), upload comme fichier distinct et insertion en tête des pièces jointes. PDF et images précédentes conservés. Le texte alternatif proposé est modifiable ; crédit à compléter. Couverture disponible pour événements, actualités, documents et fiches associatives ; mode image entière choisi lorsque le rendu public le permet. Six pièces jointes et 5 Mio par fichier restent applicables. Aucun changement de schéma ni service payant supplémentaire.
- 23 contrôles logiques simulés réussis, dont dates, horaires, lieux, conservation des saisies, conversion de la page 2, original intact et couverture prioritaire. Script `node pilot/test-poster-analysis.mjs`. Syntaxe de l'interface contrôlée. Déploiement 100 % vérifié : empreinte de l'administration identique à GitHub, cinq autres modules inchangés, D1/R2/secret présents. Aucune donnée existante ni GC Calcul modifiés.
- Limites : qualité OCR réelle, rendu JPEG, comportement du navigateur et parcours de validation à tester avec des fichiers réels et une session authentifiée. L'analyse PDF longue (8 tentatives OCR, délai 180 s) n'a pas été modifiée. Les heuristiques ne constituent pas une IA générative et peuvent se tromper sur les affiches complexes.

## V3.5.1 — qualité OCR des affiches (2 décembre 2026)

- Retour utilisateur sur une affiche de brocante : transcription fortement bruitée, titre significatif noyé, date illisible. Le fichier image exact n'est pas disponible pour une nouvelle recette ici ; aucun résultat visuel réel amélioré n'est revendiqué.
- Trois passages Tesseract avec segmentations 11, 3 et 6 : image couleur, niveaux de gris/contraste, binarisation Otsu et inversion si fond sombre dominant. Agrandissement jusqu'à 2×, limite 3200 px et 8 mégapixels, délai global 180 s ; meilleur résultat disponible conservé en cas de dépassement. Aucun service externe supplémentaire.
- Priorité aux lignes contenant un intitulé événementiel. Classement heuristique des lectures par confiance, cohérence et bruit ; préremplissage automatique uniquement si titre et date concordent entre deux lectures, confiance et qualité suffisantes. Sinon correction manuelle. Pour les PDF ayant recours à l'OCR, reprise des champs sur demande ; le texte natif cohérent peut encore être repris automatiquement. Les saisies existantes ne sont pas écrasées.
- 30 contrôles simulés réussis (23 précédents + 7 régressions), notamment transcription bruitée anonymisée, date invalide, lectures contradictoires. Syntaxe contrôlée ; nouvelle administration déployée à 100 %, empreinte identique à GitHub, cinq autres modules inchangés, D1/R2/secret conservés. Réessai réel de la même affiche nécessaire. Si insuffisant, évaluer une approche OCR spécialisée ou vision multimodale, avec validation préalable des coûts et de la confidentialité.

## V3.5.2 — aide à la rédaction depuis une affiche IA (2 décembre 2026)

- Retour utilisateur après V3.5.1 : reconnaissance améliorée sur la même affiche, titre et plusieurs coordonnées lisibles, mais texte toujours incomplet et date absente. Ne pas considérer la reconnaissance comme fiable sans relecture.
- Ajout dans l'analyse image et PDF des événements et actualités d'un avertissement sur les limites OCR des affiches générées par IA ou très illustrées, et d'une consigne à copier dans son IA pour obtenir un texte structuré, sans invention. Le texte peut être collé dans le corps de la publication ou la zone de reconnaissance lorsqu'elle est disponible. Aucune transmission automatique à une IA externe ; rappel de confidentialité.
- Cinq vérifications logiques du rendu et syntaxe JS réussies. Déploiement à 100 % vérifié, empreinte de l'administration identique à GitHub, autres modules inchangés, D1/R2/secret conservés. Le clic de copie et le rendu réel dans le navigateur restent à vérifier. Pas de changement du moteur OCR ni de GC Calcul.

## V3.6 — traitement progressif des PDF longs (2 décembre 2026)

- Suppression du plafond de huit pages scannées. Chaque session traite jusqu'à 40 pages ou 180 secondes ; reprise à la prochaine page non terminée si le document dépasse ces limites. PDF.js et Tesseract restent exécutés localement, sans nouveau service externe.
- Ajout d'une barre de progression, d'une commande de pause et d'une commande de reprise. Chaque page terminée est enregistrée dans le brouillon local ; la reprise conserve le texte déjà obtenu (et les corrections apportées entre les sessions). Si le navigateur est fermé avant enregistrement serveur, récupérer le brouillon sur le même appareil. Lors d'un enregistrement serveur, le point de reprise est désormais conservé dans les métadonnées privées du PDF.
- En cas d'échec OCR, le traitement s'arrête avant la page concernée afin de pouvoir la reprendre. Le texte déjà extrait est conservé. L'original reste intact ; l'indexation est décochée lors d'une nouvelle analyse et demande une nouvelle validation humaine.
- Limites conservées : 5 Mio par fichier, 16 000 caractères et 30 000 octets UTF-8 par texte extrait, 42 000 octets cumulés par publication. Lorsque le plafond de texte est atteint, l'analyse est signalée comme partielle et la reprise n'est pas proposée tant que cette limite empêche de poursuivre. Pas de promesse d'indexation exhaustive pour les longs documents.
- 19 tests logiques simulés réussis, notamment neuf pages OCR, lot de 40 pages et reprise des trois dernières sur 43, interruption après deux pages, délai dépassé, reprise après échec OCR, conservation des corrections, limites caractères/octets et métadonnées. Contrôle séparé de normalisation des métadonnées serveur réussi ; syntaxe JS de l'administration contrôlée. Script `node pilot/test-pdf-analysis.mjs` actualisé. Le premier essai simulé a nécessité une adaptation du banc de test pour reproduire les API navigateur absentes de l'environnement d'exécution.
- Déploiement à 100 % vérifié : empreintes de l'administration et du Worker identiques à GitHub, quatre autres modules inchangés, D1/R2/secret présents. Aucune modification de contenu existant ni de GC Calcul. Les parcours réels de pause/reprise et la sauvegarde serveur doivent encore être vérifiés dans un navigateur authentifié avec un véritable PDF de plus de huit pages.

## Décision de conception — compression et rétention (2 décembre 2026)

Conserver l'original importé sans modification et contrôler son empreinte SHA-256. Générer séparément une copie PDF optimisée, en préservant le texte, la pagination, les plans et la lisibilité des petits caractères. Le stockage du site conserve les originaux pendant deux ans maximum à compter de leur import (convention de calcul proposée, à confirmer avant activation). À échéance, conserver seulement la copie optimisée validée, les métadonnées et le texte indexé. Exception de sécurité : aucune suppression tant que la copie optimisée n'est pas vérifiée, et pour un document administratif officiel tant que l'original authentique n'est pas confirmé conservé dans les archives de la commune ou qu'une élimination régulière n'est pas autorisée. Le site n'est pas un système d'archivage légal. Préserver les URL publiques et distinguer explicitement original et copie de consultation ; journaliser la vérification et la purge. Ne jamais présenter un PDF recompressé comme un original signé. Prévoir export avec manifeste avant purge et un mode simulation sans suppression ; aucune règle R2 d'expiration aveugle. Aucun gain chiffré garanti avant mesure des fichiers réels. Cette politique est une décision de conception, pas une fonctionnalité active.

Seuils initiaux de compression PDF (ajustables après mesures) : ne pas lancer de compression sous 512 000 octets (512 ko décimaux). À partir de ce seuil, privilégier la compression sans perte pour les PDF textuels/vectoriels ; ne jamais rasteriser des pages textuelles pour les alléger. Pour les images intégrées et les scans, optimiser leur résolution et leur encodage en conservant la lisibilité et la couche texte existante. Ne retenir une copie optimisée que si le gain est à la fois d'au moins 20 % et de 100 000 octets (100 ko), et si le contrôle qualité est concluant. Sinon, écarter la copie générée et conserver le fichier unique comme version de consultation : la rétention à deux ans s'applique à l'original redondant, jamais à l'unique fichier valide. OCR et indexation indépendants du seuil de compression. Prévoir tests aux bornes, mesure des gains et réglage des seuils avant activation.

- Décision utilisateur : deux ans maximum pour les originaux, puis uniquement les versions compressées sur le site. Les garde-fous d'archivage sont une condition de mise en œuvre ; référence : [Code du patrimoine, articles L212-1 à L212-14](https://www.legifrance.gouv.fr/codes/id/LEGISCTA000006177301).
- Prochaine étape : pipeline de compression, contrôle qualité, mesure des gains et simulation de rétention avant toute activation de purge. Pas de suppression ni modification Cloudflare lors de cette décision.

## V3.7 — copies PDF optimisées et rétention simulée (2 décembre 2026)

- À l'import d'un PDF éligible (512 ko ou plus), tentative de compression après l'analyse OCR si celle-ci n'est pas en pause ; bouton de vérification/optimisation également disponible. Seuls les PDF exclusivement constitués de pages images, sans texte, vecteurs, annotations, formulaires, signatures, pièces jointes, structure complexe ou protection détectés, sont reconstruits. Rendu couleur JPEG 0,86, échelle maximale 2,5, côté maximal 3000 px et 8 mégapixels ; contrôle de la pagination et des dimensions via réouverture PDF.js. Limite de 40 pages pour la compression (distincte de la reprise OCR). Les autres PDF sont conservés sans transformation ; compression sans perte des PDF textuels/mixtes non implémentée.
- Seuils identiques client/serveur : 512 000 octets, gain >=20 % et >=100 000 octets. Pas de copie stockée si seuil non atteint. L'original reste immuable, OCR et couverture continuent à lire l'original. Copie stockée séparément sous optimized/ et liée au même identifiant de média ; la table media_copies comporte le poids, l'empreinte SHA-256, l'état et la validation. Le quota de 256 Mio inclut les copies. L'adaptateur portable accepte ces clés. Le secrétariat doit comparer les pages et valider la copie ; avant validation, accès réservé au propriétaire et au secrétariat. Après validation, URL de consultation inchangée, copie servie par défaut, original accessible avec ?original=1, copie avec ?copy=1. Repli sur l'original si copie absente. Export des deux versions via manifeste.
- Endpoint réservé au secrétariat /api/media-retention : simulation des originaux redondants dont l'import remonte à deux ans ou plus. Vérification archivistique requise pour chaque candidat ; aucune suppression ni règle R2 d'expiration. Interface de suivi de rétention, rejet/remplacement des copies, purge effective et confirmation des archives restent à développer.
- 28 contrôles logiques simulés réussis (18 client et 10 serveur) ; syntaxe JS vérifiée. Tests dans pilot/test-pdf-compression.mjs. Table D1 créée ; 559 contenus avant et après, zéro copie lors de la migration. Déploiement 100 % vérifié, empreintes administration/Worker conformes à GitHub, quatre autres modules inchangés, D1/R2/secret conservés. Version Cloudflare a901321d-2ee7-4a52-a091-d7b5faaf14d9.
- PDF témoin fictif de deux pages images, 4 736 357 octets, préparé pour une recette utilisateur (pas dans le dépôt). Pagination, absence de texte natif et rendu de la première page vérifiés hors navigateur. La compression effective et son gain restent à mesurer dans l'administration authentifiée ; aucun résultat de compression réelle annoncé. Aucun original supprimé ni contenu GC Calcul modifié.

## V3.7.1 — rétention anticipée des PDF lourds (2 décembre 2026)

- Seuil validé par l'utilisateur : original strictement supérieur à 3 000 000 octets (3 Mo décimaux), gain de compression d'au moins 60 %. Après validation de la copie et contrôle archivistique, le retrait de l'original web peut intervenir avant deux ans. À 3 Mo exactement ou en dessous, ou si le gain est inférieur à 60 %, la durée ordinaire reste deux ans. Fichier unique non compressé conservé.
- Règle intégrée au panneau de compression et à l'endpoint de simulation réservé au secrétariat /api/media-retention. Seules les copies approuvées avec gain utile entrent dans la simulation ; le résultat indique le motif et le gain. Aucune purge activée, aucune suppression effectuée. L'original officiel doit rester dans les archives municipales lorsque requis.
- 7 cas de seuil vérifiés côté serveur et 7 côté interface ; syntaxe contrôlée et tests ajoutés au script de compression. Déploiement 100 % vérifié, empreintes administration et Worker conformes au dépôt, autres modules et bindings inchangés. Recette authentifiée de bout en bout et contrôle de la compression réelle encore nécessaires.

## V3.8 — tableau de suivi du stockage documentaire (2 décembre 2026)

- Nouvel onglet « Stockage documentaire », réservé au secrétariat. Compteurs des PDF, copies, poids enregistrés en base, copies à contrôler, originaux éligibles et économies potentielles. Filtres toutes les copies / en attente / validées / éligibles / dépôts en cours ; dates d'import, échéances calendaires à deux ans, motifs d'éligibilité, accès aux deux versions.
- Validation depuis le tableau. Nouveau retour non destructif à l'original : réservé au secrétariat, contrôle de présence et taille de l'original, remise de la copie en attente, journalisation ; aucun fichier supprimé. La copie peut être revalidée après contrôle. Le remplacement et le rejet définitif de copies restent à développer. La purge réelle reste désactivée ; vérification archivistique obligatoire.
- 14 tests logiques réussis (8 serveur, 6 rendu interface), script pilot/test-retention-dashboard.mjs. Syntaxe JS contrôlée. Déploiement 100 % vérifié, empreintes administration/Worker conformes à GitHub, quatre autres modules inchangés, D1/R2/secret conservés. Requêtes de comptage D1 réelles réussies : 2 PDF importés, 327 502 octets d'originaux, aucune copie. Les poids excluent les images et ressources techniques. Pas de test authentifié de navigation ni de validation/retour réel d'une copie à ce stade. Aucune suppression et aucune modification de GC Calcul.

## V3.9 — sauvegarde autonome et restauration SQLite (2 décembre 2026)

- Onglet « Sauvegarde et transfert » du secrétariat : téléchargement ZIP complet, export JSON historique conservé. Archive srm-backup-v1 contenant un instantané des huit tables métier (dont comptes et empreintes de mots de passe, historiques, propositions, journal, métadonnées et médiathèque), originaux et copies, logiciel exécutable, schéma SQL, page publique et administration, ressources PDF.js et OCR françaises, manifeste SHA-256 et guide de restauration. Sessions, tentatives de connexion et secret général PILOT_PASSWORD exclus. Le ZIP n'est pas chiffré : à conserver sur un support privé chiffré ; aucune donnée réelle exportée pendant cette intervention.
- ZIP32 en flux, sans dépendance de compression, lecture d'un média à la fois, CRC32 et SHA-256. Instantané des tables par batch SELECT, export bloqué si une copie est en dépôt ; incohérence d'objet ou empreinte invalide interrompt le flux. Plafond de données JSON de 32 Mio pour le pilote ; fichiers importés soumis aux limites précédentes. Les liens externes et brouillons locaux non enregistrés au serveur ne sont pas inclus. Les limites de durée/CPU pour les archives volumineuses restent à mesurer.
- Restauration : extraire dans un dossier privé, installer Node.js >=22.13, exécuter node restore.mjs instance, définir un nouveau PILOT_PASSWORD puis node server.mjs instance. Vérification du manifeste, création d'un nouveau dossier SQLite/médias, contrôle des références et des comptes, historique préservé. Refus d'écraser une instance existante. Serveur local uniquement (localhost), pas d'hébergement public direct. Manifeste d'intégrité, pas une signature d'authenticité ; ne pas exécuter d'archive non fiable.
- 7 contrôles logiques ZIP/instantané réussis. Petit ZIP produit avec le vrai générateur et les API cryptographiques de l'environnement Cloudflare, ouvert avec Python zipfile : CRC et SHA-256 corrects, texte UTF-8 préservé. Restauration réelle sous Node.js 22.16 sur fixture : huit tables, deux médias fictifs, sessions vides, historique fonctionnel, intégrité SQLite, refus d'écrasement et d'altération. Les empreintes Git des scripts de restauration et du schéma testés concordent. Les autres ressources logicielles de cette fixture sont factices : pas de recette complète du serveur restauré. L'accès réseau direct au dépôt depuis le conteneur de test était indisponible ; vérifications par copie à empreinte contrôlée.
- Déploiement 100 % vérifié : version Cloudflare 4ee3d751-dae2-42cf-90e4-2f98277ae812 ; administration, Worker, entrée et paquet logiciel vérifiés. D1/R2/secret conservés, modules site et PDF.js inchangés. Pour chaque évolution suivante, régénérer backup-runtime.txt via pilot/build-backup-runtime.mjs ou à partir des mêmes sources, et contrôler que le Worker inclus correspond à celui déployé. Aucun contenu modifié ni original supprimé.
- À tester : téléchargement ZIP réel authentifié, restauration et navigation complètes sur une instance isolée avec vraies ressources, sauvegarde automatique, procédure de reprise sur hébergement externe. Pas de restauration en production ni de purge activée.

## Révision éditoriale E1 — 2 décembre 2026 (logiciel V3.9 inchangé)

- Instruction utilisateur : attendre son envoi pour les PDF manquants. Aucun téléchargement, import, ajout ou modification documentaire effectué.
- Comparaison du plan officiel (48 entrées dans la version ouverte, Agriculture visible dans une autre capture) et des huit sous-rubriques Patrimoine avec les 51 pages et les collections du pilote. Tableau détaillé dans [pilot/INVENTAIRE-CONTENUS.md](pilot/INVENTAIRE-CONTENUS.md). Correspondances structurelles établies, pas une preuve d'exhaustivité de chaque contenu. Certaines sources sont anciennes ou inaccessibles ; ne pas rétrograder les informations récentes sur cette base.
- Neuf pages actualisées avec sources et historique : urbanisme, eau, enfance, periscolaire, mediatheque, ormes, ponts, loup, confidentialite. Patch public [pilot/editorial-2026-12-02.json](pilot/editorial-2026-12-02.json), garde-fou révision 1 et contenu identique à la référence avant modification. Neuf révisions 2 vérifiées dans D1 et neuf entrées d'historique créées. Données du site officiel et de la Roannaise de l'Eau reformulées ; confidentialité alignée sur le fonctionnement réel du pilote, à valider avant ouverture officielle.
- Comptages après modification inchangés : 51 pages, 68 fiches d'annuaire, 379 entrées documentaires, 45 événements, 14 actualités, une alerte et un réglage (559 entrées). Aucun changement logiciel, aucune suppression, aucun changement de ressources ni de GC Calcul.
- Reste : contrôle détaillé des autres notices et des annuaires, photos et droits, dates récentes, vérification authentifiée du rendu, recette générale. PDF en attente utilisateur.

## Révision éditoriale E2 — annuaire (2 décembre 2026)

- 68 entrées conservées : 23 associations, 44 professionnels et une fiche générique de renvoi vers l'annuaire économique. Comparaison des noms et activités de 50 fiches individuelles avec cinq pages de listes officielles accessibles : associations pages 1–2 (20) et professionnels pages 1, 2 et 4 (30). Les 50 sont déjà présentes. Pages associations 3 et professionnels 3 et 5 non accessibles malgré nouvelles tentatives ; 17 fiches individuelles restent à contrôler. Les captures des listes officielles datent de plusieurs mois et ne prouvent pas l'activité actuelle de chaque structure.
- Huit fiches enrichies : dénomination MARPA, description du centre de loisirs, six liens directs vers des fiches officielles accessibles (basket, comité des fêtes, épicerie, boulangerie, station-service, pizzeria). Patch limité aux champs publics non personnels dans [pilot/annuaire-2026-12-02.json](pilot/annuaire-2026-12-02.json). Garde-fou révision 1 et payload courant, huit révisions 2 et historique vérifiés dans D1. Aucune modification des numéros, adresses, noms de responsables ou autres coordonnées personnelles ; divergence de téléphone pour l'accueil pèlerins et le centre de loisirs entre certaines captures et les données de référence, à confirmer avec les responsables. Pas de changement des catégories sur une simple différence de taxonomie. Ancienne rubrique Boule lyonnaise redirige vers une 404, ancienne rubrique PG-CATM inaccessible ; fiches existantes conservées.
- Comptages identiques : 559 entrées dont 68 d'annuaire, 51 pages, 379 documents, 45 événements, 14 actualités. Aucun PDF ni média téléchargé, aucune suppression, aucun changement logiciel (V3.9). Ne pas présenter l'annuaire comme exhaustivement à jour. Prochaine étape : enrichissement historique et photographique avec vérification des droits, puis recette générale.

## Révision éditoriale E3 — patrimoine et images (2 décembre 2026)

- Instruction utilisateur : réutiliser les ressources publiées sur l'ancien site. Priorité aux images authentiques ; préserver les crédits et vérifier les droits de tiers avant ouverture officielle. Cette instruction ne prouve pas une licence générale sur les œuvres de tiers. Les PDF manquants restent en attente de son envoi.
- Quatre pages enrichies : église (construction, clocher, mobilier), châteaux (motte castrale, Haute-Maison, Temple), grands-couverts (architecture et références), histoire (bibliographie). Patch sourcé [pilot/patrimoine-2026-12-02.json](pilot/patrimoine-2026-12-02.json). Garde-fou révision 1 et contenu de référence identique ; quatre révisions 2 et entrées d'historique confirmées dans D1. Nombre d'entrées inchangé (559). Aucun changement logiciel, PDF, média ou GC Calcul.
- Inventaire de 16 références d'images de l'ancien hébergeur (14 châteaux, 2 histoire de l'église), dont 10 visualisées via l'outil web. URLs exactes et noms originaux dans [pilot/inventaire-images-ancien-site.json](pilot/inventaire-images-ancien-site.json). Aucune image copiée : téléchargement binaire depuis le conteneur indisponible (DNS et téléchargement direct échoués). Les galeries de paysages, cartes postales, croix et grands-couverts n'ont pas pu être ouvertes directement ; leurs références de pages sont conservées pour une reprise ultérieure. Les deux photos déjà intégrées et créditées restent inchangées.
- Reste : obtenir les fichiers sources, dédupliquer, conserver crédits et texte alternatif, importer et vérifier les galeries. Ne pas confondre images recensées et images effectivement migrées. Vérifier également le rendu des quatre notices, puis recette générale du pilote.

## V3.10 — transfert assisté des illustrations anciennes (2 décembre 2026)

- Les quatre anciennes galeries retestées restent inaccessibles via l'outil web ; le conteneur ne permettait pas le téléchargement binaire lors de E3. Nouvelle voie : import serveur depuis l'administration, réservé au secrétariat, dans les pages Église (2 références) et Châteaux (14). Les 16 adresses précises du fichier inventaire-images-ancien-site.json constituent une liste fermée dans le Worker et l'interface. L'API n'accepte ni URL arbitraire, ni redirection, ni page différente de celle enregistrée. Délai de 15 s, limite de 5 Mio, validation MIME et signature de fichier, déduplication SHA-256 par propriétaire via la médiathèque existante, quota global 256 Mio inchangé. Confirmation des droits, crédit provisoire à vérifier et texte alternatif à renseigner ; le fichier est joint au brouillon sans publication automatique. Aucun transfert de PDF.
- Limite des pièces jointes : 60 sur les pages permanentes, six sur les autres types de contenus. Décision de conception pour les albums de 49 paysages et 40 cartes postales. Validation des références par requêtes D1 groupées (une requête médias, au plus une pour les copies PDF), contrôle propriétaire et métadonnées conservé. Plafond de 100 ko des requêtes JSON inchangé : descriptions excessivement longues peuvent réduire la capacité effective. Le tutoriel d'import ne dit plus que la compression reste à ajouter ; refonte complète du tutoriel et de la visite guidée toujours à faire.
- 18 contrôles logiques simulés réussis (12 import et 6 pièces jointes) : références autorisées, refus URL arbitraire, mauvaise page, HTML, MIME incohérent, taille excessive et erreur hébergeur ; 60 images, refus 61, limite 6 maintenue, droits, crédits, doublons et copies PDF. Syntaxe JS vérifiée. Recette : node pilot/test-legacy-images.mjs.
- Déploiement à 100 % vérifié : version Cloudflare 85493be0-eba3-4cec-ab91-15ba7df6e3b5. Empreintes admin et Worker identiques à GitHub, backup-runtime régénéré et Worker embarqué identique. D1/R2/secret conservés ; quatre autres modules inchangés. Aucun changement de contenu ni suppression. Aucun fichier image réellement importé lors de cette session : tester l'accès de Cloudflare à l'ancien CDN depuis le secrétariat, comparer et valider les fichiers ; compléter le catalogue d'autres albums une fois accessibles. Ne pas annoncer la migration photographique terminée. PDF manquants toujours en attente utilisateur.

## V3.10.1 — lisibilité du blason (2 décembre 2026)

- Agrandissement du SVG existant, dessin et crédit Wikimedia inchangés : 70 × 77 px sur ordinateur, 60 × 66 px jusqu'à 980 px, 48 × 53 px sur mobile jusqu'à 680 px. En-tête adapté (92 px minimum, 72 px sur mobile), texte autorisé à revenir à la ligne sur petit écran. Aucun blason généré par IA utilisé.
- Correctif intégré à pilot/build-public.mjs et au module site.html déployé ; autres modules, données et bindings inchangés. Syntaxe du builder vérifiée, déploiement confirmé et présence du CSS et du SVG contrôlée. Pas de recette visuelle authentifiée dans un navigateur ; vérifier notamment le menu sur mobile.

## V3.10.2 — blason simplifié pour le web (2 décembre 2026)

- À la demande de l'utilisateur, adaptation vectorielle pour les petits formats : contours renforcés, suppression des détails fins, gerbe de blé à gauche, cep de vigne à droite, tour noire ajourée sur motte verte au centre, champ blanc et vert. Blasonnement de la commune et du Département de la Loire respecté. SVG source dans pilot/blason-simplifie.svg, crédit Celbusro/Wikimedia et licence CC BY-SA 3.0 conservés, adaptation explicitement indiquée.
- Rendu isolé contrôlé à 48, 70 et 110 px ; test de substitution du SVG et syntaxe du builder validés. Déploiement du module public effectué, autres modules et données inchangés. Validation visuelle de l'en-tête complet sur le pilote par l'utilisateur encore nécessaire.

## V3.10.3 — dimensions initiales du blason simplifié (2 décembre 2026)

- À la demande de l'utilisateur, retour aux dimensions d'origine (50 × 55 px sur ordinateur, 38 × 42 px sur mobile) et à l'en-tête initial, tout en conservant le SVG simplifié de V3.10.2. Suppression du CSS d'agrandissement dans le builder et le module public. Déploiement et présence des styles contrôlés ; pas de recette visuelle authentifiée. Autres modules et données inchangés.

## V3.11 — import multiple et choix du bandeau (2 décembre 2026)

- Sélection simultanée de plusieurs fichiers dans l'éditeur de pages, actualités, événements, documents et fiches d'annuaire. File d'attente en mémoire, confirmation commune des droits, import séquentiel avec progression, conservation des fichiers déjà joints si l'un échoue, nouvelle tentative sur les échecs ou vidage de la sélection. Limites inchangées : 60 pièces sur une page, six ailleurs, 5 Mio par fichier. Les brouillons locaux conservent les pièces importées, pas les fichiers encore en attente après fermeture du navigateur. Les analyses automatiques PDF/OCR restent inchangées pour un import individuel ; en lot, lancer les analyses nécessaires depuis chaque fichier pour éviter des traitements longs et des préremplissages contradictoires.
- Choix explicite « Utiliser comme bandeau » : l'image sélectionnée devient la première image de la liste sans perdre les crédits ni métadonnées. Compatible avec les couvertures et cadrages existants ; le bandeau des pages permanentes apparaît avant le texte, en image entière, sans doublon dans la galerie. La première image reste choisie par défaut. Retirer le bandeau sélectionne implicitement la première image restante. Le contrôle de validation identifie le bandeau. Aucun changement de schéma ni Worker ; la sauvegarde embarque les modules site et administration mis à jour.
- Sept tests logiques réussis (ordre, succès partiel, choix d'image et préservation métadonnées), test de substitution du rendu de page et syntaxe JS vérifiés. Script pilot/test-batch-media.mjs. Déploiement vérifié, aucun changement de données, autres modules et bindings préservés. Recette authentifiée de plusieurs fichiers, erreurs partielles et bandeau à effectuer. Ajouter ces parcours au tutoriel et à la visite guidée.

## E4 — galerie Châteaux, transfert utilisateur (2 décembre 2026)

- L'utilisateur a importé les 12 fichiers accessibles dans le brouillon de la page Châteaux. Correspondance exacte des noms de fichiers avec les références de l'ancien CDN ; 353 553 octets au total. Les deux références manquantes pat-011 (La Brosse) et pat-014 (ancien dessin de Senouche) sont signalées comme liens morts par l'utilisateur. Inventaire JSON mis à jour.
- À sa demande, choix autonome du bandeau (pat-003, Château de la Motte), tri des 12 illustrations par lieu et ordre des notices, ajout des 36 métadonnées manquantes (texte alternatif, légende, source ancienne commune ; auteur non identifié). Les légendes sont dérivées des noms sources, sans inspection visuelle des fichiers réellement déposés. Brouillon vérifié, conservé en statut draft ; page publiée toujours en révision 2. Aucune publication forcée ni récupération de PDF. Il reste à contrôler visuellement et valider le brouillon dans le parcours normal du secrétariat.

## E4 — publication de la galerie Châteaux (2 décembre 2026)

- Validation et publication explicitement demandées par l'utilisateur. Brouillon révision 2, auteur administrateur actif ; contrôle des 12 références D1 et de la présence, taille et MIME des 12 objets R2, textes alternatifs et crédits renseignés. Transition draft → pending → published via déclencheur SQL de publication et journal `review:published:assisted`, contrôle de conflit et nouvelle révision 3 confirmée. 353 553 octets, bandeau Château de la Motte. Inventaire actualisé. Contrôle visuel authentifié toujours non réalisé ; deux liens morts laissés de côté.

## Récupérateur local des logos — 2 décembre 2026

- Demande utilisateur : retrouver les logos de toutes les associations et entreprises de l'annuaire, sur toute source publique pertinente, uniquement si un élément concordant permet d'identifier la bonne structure (nom et commune, adresse, affiliation ou autre preuve). Vérification D1 : 67 fiches individuelles (23 associations, 44 professionnels), aucune pièce jointe ni image historique ; fiche générique de renvoi exclue.
- Livrable local recuperateur_logos_SRM.zip : Python 3.9+, sans dépendance, lancement Windows, catalogue et liens de recherche pour les 67 fiches. Quinze fiches avec sources identifiées pour tentative automatique, dont huit URL directes de fichiers logos relevées ; autres fiches : recherche de la fiche individuelle municipale et extraction conservatrice des logos explicitement identifiés. Rapport HTML/CSV/JSON avec preuves, sources, empreintes et échecs. Recherche externe complémentaire manuelle pour les structures non résolues. Le ZIP n'est pas déployé sur Cloudflare et ne modifie aucune donnée.
- 13 contrôles logiques locaux réussis et intégrité du ZIP vérifiée. Le téléchargement réel et le contrôle visuel des logos restent à réaliser sur le PC utilisateur. Les fichiers récupérés sont des candidats, pas des logos publiés. Pas d'images génériques, de sponsors, de logos nationaux substitués à des associations locales ni d'homonymes.
- Points de vigilance : JU PAYSAGES signalé renommé PASSIONS & PAYSAGES ; PETROL AND CO signalé renommé PETROL N7 ; adresses/activité IETS et Vision Motoculture à confirmer ; dissolution signalée de la section locale des Saint-Romain de France. Ne pas modifier automatiquement les fiches à partir de ces seuls indices. Confirmer les droits d'usage des logos avant diffusion. PDF manquants toujours en attente de l'utilisateur.

## E5 — audit du ZIP photographique (2 décembre 2026, intégration non effectuée)

- Source reçue et ouverte : `Images_SR_migration.zip`, 348 822 670 octets compressés ; rapport de correspondances de l’ancien site (`rapport.csv`), 49 pages et 434 références d’images. L’archive contient 289 fichiers image, soit 354 263 406 octets décompressés ; 279 empreintes SHA-256 distinctes et dix copies identiques dans l’archive.
- Inspection visuelle par planches des 289 images : paysages, cartes postales, église, croix, patrimoine, bâtiments et activités ; des captures de documents, logos génériques et photographies de personnes nécessitent un tri avant publication. Le WebP qualité 95, conservé uniquement lorsqu’il réduit la taille, représente environ 106 161 728 octets avant exclusion et déduplication ; mesure locale en mémoire, aucun fichier optimisé conservé ni téléversé. Pour les cartes et documents illustrés, conserver le sans-perte ou l’original.
- État réel vérifié : dépôt `main` à `dcf99c3` au départ ; Worker `saint-romain-la-motte-pilote` en V3.11 (`d264c6ab-e4c8-4911-8a07-6872b60826f8`, 100 %), D1 : 559 documents, 16 médias totalisant 2 111 995 octets. Le Worker `saint-romain-la-motte-demo`, dont l’URL a été fournie, est distinct et reste en V1.8 (`c60909b8-d288-48b5-bebe-1ae190a7e80d`). La galerie Châteaux E4 demeure publiée sur le pilote. Plafond applicatif des médias : 256 Mio.
- Blocage technique constaté : accès binaire au CDN ancien et au fichier signé depuis l’exécuteur Cloudflare refusé (HTTP 403) ; le checkout local n’a pas d’identifiants GitHub pour pousser ni de session Cloudflare CLI. Aucune image importée, aucune donnée D1/R2 ou version Worker modifiée, aucune recette visuelle du site après changement revendiquée. Reprendre par un canal binaire autorisé vers R2, puis associer les médias à D1 avec révisions, vérifier et déployer.

## V3.12 — unification du site public et du pilote (2 décembre 2026)

- Décision utilisateur : un seul site actif, le pilote sert également de démonstration. Adresse canonique : https://saint-romain-la-motte-pilote.contact-gccalcul.workers.dev/ ; espace privé /gestion. L'ancien Worker saint-romain-la-motte-demo a été supprimé sans force après vérification de l'absence de liaison de données ou de dépendance du pilote. Le modèle V1.8 reste dans le dépôt GitHub pour l'historique et la génération du site public ; ne jamais redéployer ce modèle comme Worker séparé.
- Contrôle d'accès : seules les lectures de /, /site, /api/public et /media/ sont accessibles sans mot de passe général. Pour les médias, seuls les fichiers rattachés aux contenus publiés sont accessibles anonymement ; les privilèges sur les médias privés nécessitent le mot de passe général ET une session individuelle valide. Toutes les autres routes conservent le contrôle général et les droits individuels existants. noindex et absence de cache conservés (projet non officiel).
- Déploiement Cloudflare confirmé à 100 % : version 84abd0ce-d8a8-49af-8a60-d7f693660aa1. Les sept modules correspondent aux fichiers attendus ; seuls worker.mjs et backup-runtime.txt ont été modifiés, le Worker embarqué dans la sauvegarde correspond au Worker déployé. Les trois bindings DB, MEDIA et PILOT_PASSWORD sont conservés. Les 559 contenus D1 sont toujours présents après suppression de la démonstration. Aucun média, contenu, compte ou révision supprimé ; aucune intervention sur GC Calcul. Les secrets propres à l'ancien Worker ne sont plus nécessaires.
- Recette HTTP réelle par navigateur Cloudflare sans authentification : /, /site et /api/public répondent 200, 51 pages recensées, HEAD d'une image publiée 200 ; /gestion, /api/status, /api/workspace, /api/export, /api/backup.zip, /api/catalog, /api/media et ressource OCR répondent 401 ; UUID média inexistant 404. La liste Cloudflare ne contient plus que le Worker pilote. Pas de recette individuelle authentifiée complète ni de contrôle visuel exhaustif ; les droits des médias et la validation municipale restent à vérifier avant ouverture officielle. La migration photographique E5 n'est pas réalisée par cette intervention.



## E5 — imports et optimisation en brouillon (3 décembre 2026)

- Reprise de l’audit E5 et de `rapport.csv`. Seize rubriques sont proposées en brouillon avec 185 pièces jointes : les huit lots initiaux, puis Seniors, Médiathèque, Souvenirs, Fête des classes, Enfance, Horaires, Coutumes et Poste. Aucun contenu E5 n’a été publié.
- Le lot comprend 102 WebP q95, quatre PNG et 79 fichiers conservés dans leur format d’origine. Le gain WebP importé mesuré est de 124 611 027 octets. Les cartes, la brochure de la résidence, les archives illustrées, le logo et les fichiers sans gain restent dans leur format source.
- Pour les rubriques ajoutées, la comparaison q95 locale a trouvé des gains supplémentaires sur plusieurs photographies. Ces versions n’ont pas toutes pu être jointes : le quota du pilote de 256 Mio a été atteint pendant l’import de Poste. La page Poste est en brouillon avec trois de ses quatre médias ; le dernier fichier n’a pas pu être importé.
- Après confirmation, 49 originaux PNG de Paysages déjà remplacés par leurs WebP ont été retirés du stockage du pilote (100 814 092 octets libérés). Les sources locales restent intactes ; le catalogue et les références historiques ont été contrôlés avant retrait. Le retrait a rouvert de la capacité pour terminer les imports E5.
- Crédits et descriptions restent non nominatifs, à l’exception des crédits explicitement fournis par les sources. Les photos de personnes sont décrites sans identification individuelle. La réutilisation des éléments de l’ancien site suit l’instruction de l’utilisateur. Les sources locales n’ont pas été modifiées.
- Contrôle : les seize rubriques E5 figurent à l’état « Brouillon » dans l’administration avec leurs médias enregistrés. Le rendu de chaque brouillon et la recette mobile restent à faire ; aucune validation ni publication n’a été lancée.
- Déduplication : copies exactes internes repérées ; aucun des 14 SHA-256 d’image R2 ne correspond aux 289 fichiers E5. Les similitudes visuelles ne sont pas couvertes. Le corpus initial distinct de 235 images reste introuvable dans les emplacements accessibles ; la comparaison à cette référence demeure en attente. E4 Châteaux reste publié et inchangé.
- Suite : résoudre le plafond d’import pour le quatrième fichier de Poste et les autres rubriques pertinentes, comparer au corpus initial de 235 dès qu’il sera fourni et vérifier les aperçus sans publier.
## E5 — compléments d’import WebP (3 décembre 2026)

- Six WebP q95 ajoutés aux brouillons Médiathèque, Horaires et Poste : cinq remplacent les JPG d’origine dans les pages, et un complète la galerie Poste. Les crédits, légendes et textes alternatifs ont été conservés ou renseignés. Les cartes postales, documents illustrés et logo restent dans leur format source. Les 16 pages E5 demeurent en brouillon ; aucune publication n’a été lancée.
- Le lot comporte désormais 186 pièces jointes (108 WebP, 4 PNG et 74 fichiers conservés dans leur format source). Les cinq remplacements mesurent un gain cumulé de 986 066 octets par rapport aux JPG. Le purge des cinq anciens objets détachés du stockage du pilote reste à effectuer après confirmation au moment de cette suppression permanente ; les originaux locaux n’ont pas été modifiés.
- La déduplication au corpus initial de 235 images et le contrôle visuel des rendus de brouillon restent à faire. E4 Châteaux n’a pas été modifié.

## E5 — purge des JPG détachés (3 décembre 2026)

- Après accord explicite de l’utilisateur, les cinq JPG remplacés et détachés ont été supprimés du stockage R2 et de leurs cinq lignes D1 correspondantes, après contrôle de zéro référence dans les documents, révisions, propositions et copies. 8 245 766 octets libérés. Les originaux locaux restent intacts.
- Vérification après purge : les cinq lignes D1 et les cinq clés R2 sont absentes. Le brouillon conserve les copies WebP. Aucun contenu n’a été publié.

## E5 — galerie Moulins et remplacement WebP (3 décembre 2026)

- Quatre photographies de la page Moulins ont été optimisées en WebP q95, avec conservation du bandeau, crédits, légendes et textes alternatifs. Le brouillon contient les quatre WebP (607 664 octets) à la place des quatre JPG (1 233 701 octets), soit 626 037 octets de gain. Les originaux locaux n’ont pas été modifiés.
- Après accord de l’utilisateur, les quatre JPG distants détachés et sans référence D1/R2 ont été purgés (1 233 701 octets libérés). L’absence de lignes D1 et de clés R2 a été vérifiée. La page reste en brouillon.
- Total E5 déclaré après cette étape : 17 pages en brouillon, 190 pièces jointes (112 WebP, 4 PNG et 74 fichiers conservés dans leur format source). Aucun E5 publié.

## E5 — compléments patrimoniaux en brouillon (3 décembre 2026)

- Quatre pages permanentes supplémentaires enregistrées en brouillon : Four (4 médias), Grands Couverts (3), Cimetières (1) et RN7 (2). Total E5 contrôlé dans l’administration : 21 pages en brouillon et 200 pièces jointes (114 WebP, 6 PNG et 80 fichiers conservés dans leur format source). Aucun contenu E5 n’a été publié.
- Pour Four, deux photographies ont été remplacées dès l’import par leurs copies WebP q95, avec un gain mesuré de 984 473 octets. Les schémas, la carte illustrée et les photographies sans gain restent dans leurs formats d’origine. Les originaux locaux n’ont pas été modifiés.
- Textes alternatifs, légendes et crédits renseignés à partir des sources, sans identification des personnes visibles. Les droits de réutilisation sont présumés suivant l’instruction de l’utilisateur sur l’ancien site.
- Contrôle D1 au 3 décembre : 218 médias, 169 040 843 octets. Le plafond applicatif de 256 Mio laisse environ 99 394 613 octets. La comparaison SHA-256 locale montre des médias E5 déjà présents dans le pilote ; ils ont été conservés/réutilisés, sans nouvelle copie de stockage. Aucun doublon SHA-256 interne aux médias interrogés.
- Les aperçus d’administration et l’enregistrement serveur ont été vérifiés pour ces quatre brouillons ; le rendu public/mobile des brouillons n’a pas été vérifié. La comparaison visuelle et au corpus initial distinct de 235 images reste à faire.
- Suite : continuer les rubriques admissibles de `rapport.csv` en utilisant les médias existants lorsqu’ils sont identiques, puis contrôler les aperçus et actualiser les totaux.

## V3.13 — première variante esthétique « vitrine village » (3 décembre 2026)

- Retour utilisateur : présentation trop scolaire / portail administratif, souhait de couleurs joyeuses et d'un design plus moderne. Comparaison éditoriale des accueils de Villerest (https://www.villerest.fr/ : identité locale, accès en un clic et actualités illustrées), Renaison (https://www.renaison.fr/ : cadre de vie) et Saint-Haon-le-Châtel (https://www.sainthaonlechatel.fr/fr/ : village de caractère). Consultation textuelle des pages, pas de capture visuelle des sites voisins ; palette et composition originales, sans copie de leur graphisme.
- Première variante réversible via villageTheme() dans pilot/build-public.mjs : accueil photographique en grand bloc asymétrique vert profond, accents miel et corail, fond crème, accès « Découvrir notre village », pictogrammes existants recolorés par rubrique, cartes et boutons arrondis, adaptation mobile et mouvement réduit. Navigation, recherche, présentation des actualités (image à droite), blason simplifié, administration et contenu inchangés.
- Déploiement confirmé à 100 %, empreinte site.html f16d2e26159883065e4ce084ed33893c523a38a6 ; six autres modules et D1/R2/secret conservés. Syntaxe du builder, substitution, trois palettes, accueil, blason et bandeau contrôlés. Aucun changement de brouillons E5, aucune publication ni suppression. Recette visuelle réelle et retour utilisateur nécessaires ; variante esthétique non définitive.

## V3.13.1 — bandeau panoramique compact (3 décembre 2026)

- Retour utilisateur : éviter les grandes zones vides, photo pleine largeur, titre dans le quart supérieur gauche avec fond légèrement transparent. Bandeau pleine largeur de 340 à 440 px, cartouche crème translucide de 26 % (255–355 px) et adaptation mobile 260–350 px. Recherche déplacée sous le bandeau, espacements verticaux et hauteurs des tuiles réduits. Textes éditoriaux, photo et crédit conservés ; aucune nouvelle image ni modification des données. Patch réversible panoramicHome() dans le builder.
- Premier test de positionnement corrigé : la recherche de marqueur incluait le CSS avant le HTML. Quatre contrôles de substitution réussis sur fixture et vérification sur module réel ; syntaxe du builder validée. Déploiement à 100 % vérifié, six autres modules et bindings préservés. Recette visuelle desktop/mobile à effectuer, notamment recadrage de la photo et cartouche sur écran étroit.

## V3.13.2 — pied de page compact (3 décembre 2026)

- À la demande utilisateur : marges verticales réduites (37/18 à 18/10 px), liens d'information en deux colonnes, crédits et mentions conservés, disposition mobile compacte. CSS réversible compactFooter(), HTML du footer strictement inchangé. Déploiement 100 % vérifié, six autres modules inchangés. Contrôle visuel sur navigateur restant à faire.

## V3.13.3 — pictogrammes ajourés (3 décembre 2026)

- À la demande utilisateur : chapeau d’étudiant et poubelle redessinés en contours SVG, sans aplat intérieur ; silhouettes simplifiées, terminaisons arrondies. Épaisseur commune des pictogrammes de rubriques affinée de 3,5 à 3,1 unités SVG. Décors et palette conservés. Correctif réversible outlineServiceIcons(). Contrôle de syntaxe et des deux tracés réussi ; déploiement à 100 % vérifié, six autres modules inchangés. Validation visuelle réelle restant à effectuer.

## V3.13.4 — composition éditoriale des rubriques (3 décembre 2026)

- Choix utilisateur : proposition 4, composition éditoriale sans grandes cartes arrondies. Accès rapides et tuiles des sous-rubriques en lignes ouvertes, pictogramme carré de 72 px avec un seul angle arrondi, fond coloré par catégorie, titre et flèche à droite, filet de séparation. Trois colonnes desktop, deux tablette, une mobile (pictogramme 54 px). Les illustrations des actualités, bandeau panoramique et pied de page sont conservés. Correctif réversible editorialTiles().
- Syntaxe et restitution de la couleur contrôlées ; déploiement à 100 % vérifié, six autres modules inchangés. Aucun contenu modifié. Contrôle visuel desktop/mobile restant à effectuer.

## V3.13.5 — titres des rubriques agrandis, sans flèches (3 décembre 2026)

- À la demande utilisateur : suppression des flèches décoratives, titre porté de 1,04 à 1,16 rem sur ordinateur et de 0,98 à 1,08 rem sur mobile. Soulignement au survol et au focus clavier. Pictogrammes, composition et liens inchangés. Correctif CSS réversible refineEditorialLabels(). Syntaxe et marqueurs contrôlés, déploiement à 100 % vérifié, six autres modules inchangés. Rendu visuel à confirmer, en particulier les intitulés longs.

## V3.13.6 — illustrations éditoriales des actualités (3 décembre 2026)

- Demande utilisateur : compléter les dix premières actualités dépourvues d’image. Ordre public vérifié : date de publication décroissante, puis date de mise à jour et ordre des identifiants en cas d’égalité. L’article TEST comporte déjà une image et reste inchangé. Neuf illustrations vectorielles originales et distinctes, intégrées à la présentation publique (sécheresse, deux archives de coupures électriques, dégrèvement, horaires mairie, exposition MARPA, moustiques, BAFA, recensement). Légende Illustration graphique et texte alternatif ; aucune photographie fictive ni source tierce. Images affichées en liste et en détail, priorité absolue aux véritables pièces jointes. Choix technique : ressources intégrées au site, non ajoutées à la médiathèque ; aucun changement D1/R2 ou de contenu. Correctif réversible articleIllustrations().
- Sept contrôles sur fixture et neuf contrôles de génération des SVG/HTML sur le module déployé, priorité de l’image existante confirmée. Déploiement à 100 % vérifié, six autres modules inchangés. Contrôle visuel des illustrations et du recadrage des vignettes dans un navigateur restant à faire.

## V3.14 — visite guidée, tutoriel et avis (3 décembre 2026)

- Rétablissement demandé par l’utilisateur des liens Visite guidée et Tuto en haut du site public et dans la gestion, plus accès au questionnaire (également en pied de page public). 34 étapes : 10 publiques avec navigation et mise en évidence des rubriques, 10 secrétariat, 7 équipe communale, 7 associations. Parcours de gestion explicatifs sans modification de données ; rôle sélectionnable pour présentation, aucun droit supplémentaire. Aide sur import multiple, bandeau, OCR affiches et PDF, consigne IA, métadonnées et indexation, pause/reprise, compression/rétention simulée, validation, historique et sauvegarde ZIP. Aides contextuelles existantes conservées.
- Suite au rappel explicite de l’utilisateur, huit critères de notation historiques (1–5 ou non évalué), commentaire facultatif 2 000 caractères, consentement et avertissement de ne pas saisir de données personnelles. POST de même origine accessible depuis le site public, stockage privé dans metadata (clé feedback:UUID), déduplication par UUID, plafond 100 avis/jour et 500 au total. GET réservé au secrétariat authentifié, notes moyennes et commentaires affichés via textContent dans Tuto → Consulter les avis reçus. Pas de publication GitHub, pas de collecte nominative ni d’adresse IP dans ces enregistrements. Les avis entrent dans la sauvegarde ZIP via metadata. Ancien historique GitHub non importé. Pas de CAPTCHA, limites globales susceptibles d’être atteintes en cas d’abus ; à revoir avant ouverture officielle.
- Sept tests de validation des avis, syntaxe des scripts public/admin, présence des accès et routes, concordance des scripts déployés et du Worker sauvegardé, déploiement à 100 % vérifiés. Aucun avis fictif enregistré, aucun contenu ou brouillon modifié. Recette réelle navigateur (navigation, clavier, mobile, formulaire et consultation authentifiée) à effectuer.

## V3.14.1 — suppression réversible des contenus (3 décembre 2026)

- Demande utilisateur : bouton Supprimer dans Espace mairie → Contenus, Modifier et Historique conservés. Réservé au secrétariat pour actualités, événements, documents et annuaire. Confirmation nominative, retrait du site par published=false, marqueur deleted=true, nouvelle révision, journal d'audit et corbeille par rubrique. Historique permet de restaurer une version antérieure non supprimée. Les originaux restent conservés ; pages permanentes, identité et alerte protégées pour éviter de casser la navigation. Les propositions visant un contenu supprimé sont bloquées et les propositions déjà en attente deviennent obsolètes par conflit de révision.
- Huit tests logiques réussis (retrait, révision, conservation des fichiers, audit, droits, protection des pages et conflit), syntaxe admin/Worker et déploiement 100 % vérifiés, runtime ZIP synchronisé. Aucun contenu réellement supprimé pendant les tests. Recette authentifiée de suppression/restauration restant à faire.

## V3.14.2 — photo de l’église en accueil (3 décembre 2026)

- Photo WebP 576 × 768 fournie par l’utilisateur, 117 368 octets, empreinte SHA-256 vérifiée avant déploiement. Cadrage portrait conservé sur ordinateur, déport à droite, fond flouté issu de la même photo ; sur mobile recadrage haut et cartouche en bas. Aucune retouche du monument. Crédit à confirmer avant ouverture officielle. Photo intégrée au builder et au module public, ancien visuel conservé dans les sources. Déploiement 100 % vérifié, six autres modules inchangés. Contrôle visuel réel à effectuer.

## V3.15 — restauration de la visite guidée interactive (3 décembre 2026)

- Demande utilisateur : rétablir les demandes historiques V1.6/V1.8 et les appliquer au pilote collaboratif. 59 étapes (32 publiques issues de l’ancien parcours, 27 de gestion actualisées) et 22 étapes express. Bienvenue au premier accès à l’accueil dans la session, choix complète/express/libre ou parcours par rôle ; chapitres et sélecteur d’étape permanents ; titre réel de page, exemples, progression et reprise après rechargement via sessionStorage. Sur le site public, cadrage haut de page par défaut, spotlight avec titre et onglet actif, barre de recherche mise en évidence ; bouton Voir la zone pour défiler volontairement. Navigation publique réelle, onglets actifs existants conservés.
- Gestion : 27 instantanés HTML générés à partir du véritable moteur de rendu de gestion, sur données fictives, dans un Shadow DOM distinct du véritable espace de gestion ; champs modifiables, navigation et quelques actions simulées (brouillon, validation, corbeille, bandeau, métadonnées, etc.). Liens, fichiers et opérations serveur neutralisés ; aucun compte ni droit réel modifié. OCR, compression, sauvegarde et certaines commandes sont présentés/simulés, pas exécutés. Exemples et textes couvrent import multiple, salles, OCR affiche/PDF, indexation, compression, rétention, validation, corbeille, sauvegarde. Données de génération dans pilot/guide-v315-data.mjs, intégrées aux deux interfaces ; guideV315() dans builder et guide admin mis à jour. Régénérer les instantanés si le moteur d’administration évolue.
- Questionnaire historique à huit critères conservé, accessible pendant la visite et en fin de parcours, retour au parcours possible ; stockage privé et lecture secrétariat inchangés. Aucun avis ni contenu fictif enregistré. 11 contrôles statiques, syntaxe JavaScript des deux interfaces et déploiement à 100 % vérifiés. Cinq autres modules inchangés, photo et bindings conservés. Recette réelle navigateur (desktop/mobile, focus clavier, spotlight, actions simulées et avis) encore nécessaire. Pas de test authentifié sur données réelles.

## V3.15.1 — calendrier de gestion tous profils (3 décembre 2026)

- Demande utilisateur : calendrier mensuel dans l’espace mairie pour secrétariat, équipe communale et associations. Navigation mois précédent/suivant, aujourd’hui et actualisation ; date et + ouvrent le formulaire Agenda existant avec date de début renseignée et journée entière par défaut (horaires modifiables). Événements publiés et actualités effectivement inscrites à l’agenda via /api/public ; propositions draft/pending disponibles via /api/workspace, selon droits existants. Secrétariat voit les propositions disponibles dans son tableau de bord (limite 200), les autres leurs propres propositions uniquement. Événements multi-jours et horaires pris en compte ; liens vers les fiches publiques, brouillons propres modifiables. Codes couleur et libellés de statut, navigation clavier et défilement horizontal mobile. Aucun nouveau droit de publication, serveur et base inchangés.
- Tutoriel actualisé : 62 étapes complètes et 25 express, un calendrier fictif par rôle, sélection d’une date et préremplissage dans la simulation. Ancienne progression réinitialisée du fait des nouveaux indices, choix de bienvenue conservé. Instantanés et données du guide synchronisés.
- Onze tests calendrier et six tests tutoriel réussis, syntaxe JavaScript vérifiée et déploiement à 100 % confirmé. Cinq autres modules inchangés, photo et avis préservés. Aucun événement réel créé pendant les tests. Recette authentifiée sur les trois profils, mobile et formulaire réel à effectuer.
- Proposition esthétique (non appliquée en attente de choix utilisateur) : menu latéral, charte verte publique adaptée à l’administration, tableau de bord orienté actions, sections ouvertes, séparation liste/édition, aides et options techniques repliables, actions d’enregistrement persistantes.

## V3.16 — refonte de l’espace mairie et calendrier des lieux (3 décembre 2026)

- Accord utilisateur sur la refonte : charte verte assortie au site public, menu latéral avec rubriques de travail et administration distinctes (navigation horizontale sur petits écrans), titres et filets sobres, bandeau compact. Tableau de bord avec raccourcis de création autorisés par rôle et quatre prochains événements publiés. Avis reçus accessible au secrétariat dans le menu. Liste des contenus séparée de l’éditeur, barre d’actions collante, coordonnées complémentaires, cadrage et compression PDF repliables ; import et OCR restent accessibles, contrôles et droits inchangés.
- Rédaction : Enregistrer le brouillon (serveur, ferme), Soumettre à validation, Annuler avec confirmation. Annulation abandonne les changements locaux et la sélection non importée ; ne touche pas aux versions serveur ni aux fichiers déjà importés. En cas d’échec de retrait du brouillon local, formulaire conservé. Sauvegarde de secours automatique et silencieuse en cas de succès, avertissement en cas d’échec, saisies récupérables repliées sur le tableau de bord et contributions.
- Calendrier : carré corail pour salle municipale / salle des fêtes, bleu pour salle E.R.A. / gymnase, violet pour salle paroissiale, gris pour autre lieu ; aucun marqueur pour lieu vide. Libellé et adresse disponibles, reconnaissance des alias courants et adresses préremplies, couleurs de statut maintenues. Repère de lieu déclaré seulement : aucune réservation de salle ni détection de conflits implémentée.
- Tutoriel : 62 étapes (25 express) conservées ; 30 instantanés de gestion adaptés à la navigation et à la rédaction, tableaux de bord et calendriers régénérés, actions rapides et annulation simulées. Certains anciens instantanés détaillés conservent leurs options techniques dépliées ; les formulaires réels sont repliables. Sept tests d’annulation et 17 tests de classification/rendu réussis ; syntaxe des scripts et déploiement à 100 % vérifiés. Cinq autres modules inchangés, photo, avis, droits et base préservés. Aucun contenu modifié. Recette réelle desktop/mobile et authentifiée à effectuer, notamment barre d’actions, cadrage, récupération locale et parcours du tutoriel.

## V3.16.1 — contributions à examiner et historique (3 décembre 2026)

- Demande utilisateur : réduire les contributions déjà validées. Le secrétariat voit par défaut uniquement les contributions en attente et leur compteur ; les brouillons sont dans un panneau replié séparé, les contributions publiées et refusées dans « Historique des contributions » replié, avec compteurs et lignes synthétiques (titre, rubrique, date, statut), détails et actions existantes accessibles à l’ouverture. Aucun changement de droits, de données ni du circuit de validation. Les vues des autres profils restent inchangées.
- Tutoriel synchronisé avec un exemple fictif d’historique ; 15 tests de classement/rendu/actions réussis, syntaxe JavaScript et déploiement à 100 % vérifiés. Cinq autres modules inchangés. Recette authentifiée visuelle restant à effectuer. Le plafond de 200 contributions renvoyées par le serveur reste inchangé.

## V3.16.2 — synthèse des avis reçus (3 décembre 2026)

- Demande utilisateur : synthèse des avis dans l'espace mairie. Tableau de bord élargi, compteur des avis et commentaires, moyenne de l'appréciation générale, barres par critère avec effectif de notes, critères les mieux et moins bien notés (ex æquo conservés), répartition de la note générale. Commentaires et détail individuel repliés. Critères non évalués exclus des moyennes ; avertissement si moins de cinq avis. Actualisation manuelle.
- Calcul statistique local, sans IA ni envoi externe. Aucun commentaire ni avis modifié. Accès réservé au secrétariat inchangé ; données et cinq autres modules inchangés. Treize tests de calcul et contrôle du code réussis, syntaxe JavaScript et déploiement à 100 % vérifiés. Contrôle visuel authentifié restant à effectuer.

## V3.16.3 — avis reçus en page intégrée (3 décembre 2026)

- Demande utilisateur : supprimer la popup des avis. Rubrique native du menu latéral, onglet actif, page dans la zone de travail, synthèse et graphiques en deux colonnes sur ordinateur et une sur mobile. Indicateurs, commentaires et détails repliés, actualisation conservés. Accès secrétariat uniquement ; cache effacé à la déconnexion. Accès depuis le tutoriel réel redirigé vers la rubrique, démonstration fictive distincte accessible dans la navigation simulée.
- Onze contrôles de rendu, états vide/chargement/erreur, échappement des commentaires et séparation des rôles réussis. Syntaxe JS et déploiement à 100 % vérifiés, cinq autres modules inchangés. Aucune modification des avis ni des droits. Contrôle visuel authentifié à effectuer.

## V3.16.4 — tutoriel compact sur mobile (3 décembre 2026)

- Variante uniquement à 600 px ou moins, sans changement de parcours ni de contenu : panneau public limité à 42 dVH, texte compact et défilable, exemples, chapitre, étape et options secondaires repliés sous un détail natif ; commandes de navigation principales conservées. Simulation de gestion maintenue dans une fenêtre adaptée (94 dVH au maximum), priorité donnée à la surface simulée. Restauration des éléments d'origine lors du retour au format ordinateur. Correctif partagé pilot/mobile-guide.mjs, appliqué dans build-public.mjs et gestion.html.
- Contrôles effectués : syntaxe JavaScript du guide de gestion et du builder, marqueurs et idempotence du patch, égalité de l'empreinte du module admin avec GitHub, déploiement Cloudflare à 100 % vérifié (757706eb-6ee0-44ef-9c80-3f75c5cd24f9). Seuls site.html et admin.html ont changé ; cinq autres modules inchangés, DB/MEDIA/PILOT_PASSWORD conservés. Aucun contenu, document ni GC Calcul modifié. Recette visuelle réelle et comportement au redimensionnement à vérifier sur téléphone et ordinateur, notamment les écrans très courts et les simulations. Le site public déployé a été patché directement à partir de la version précédente, sans reconstruction complète du builder.

## V3.16.5 — déblocage de la migration documentaire (4 décembre 2026)

- Rapport Codex transmis par l'utilisateur : 613 fichiers uniques ; 269 brouillons et pièces jointes confirmés (79,15 Mo), 325 bloqués par le quota global, 17 P'tits Curieux bloqués par la taille unitaire, un média sans brouillon et un refus distinct. 72 dossiers de contrôle hors import. 8 analyses PDF à relire/compléter ; texte local non injecté dans les 269 notices. Journal local de reprise journal-depots-pilote.csv. Aucune reprise d'import réalisée dans cette session.
- Quota global applicatif relevé de 256 Mio à 1 Gio (originaux et copies compris) ; limite PDF de 5 à 30 Mio, images JPEG/PNG/WebP conservées à 5 Mio. Lecture bornée selon MIME déclaré et vérification de signature toujours exigée, import d'anciennes images toujours borné à 5 Mio. Copies optimisées PDF et validation des fichiers lors de l'export ZIP adaptées ; réponse GET /api/media expose pdfLimit séparément. Formulaire et textes des simulations synchronisés. Pas de changement de schéma, droits, politique de compression ou de rétention. Pas de changement de l'éditeur de pages : V3.17 attend la fin de la migration.
- Syntaxe Worker, scripts admin et builder contrôlée ; quatre tests simulés de taille (PDF 30 Mio accepté, 30 Mio + 1 octet refusé ; image 5 Mio acceptée, 5 Mio + 1 octet refusée) et constante du quota vérifiés. Version Cloudflare 8ffd8711-10b1-4a4d-938b-0d3982ae95d9 déployée à 100 %. Empreintes Worker et admin conformes au dépôt ; runtime de sauvegarde synchronisé ; seuls site.html, admin.html, worker.mjs et backup-runtime.txt changés. DB, MEDIA et PILOT_PASSWORD conservés. Le site public a été patché depuis les modules actifs, sans reconstruction intégrale.
- Comptages D1 réels identiques avant/après : 559 documents, 316 propositions dont 305 draft, 539 médias pour 267 166 312 octets, zéro copie optimisée. Aucun contenu, brouillon, fichier ou compte modifié, aucun changement GC Calcul. Aucune requête de dépôt réelle de 30 Mio ni sauvegarde complète exécutée ; tester avec un fichier du corpus avant reprise massive. OCR/compression continuent côté navigateur avec limites existantes (analyse progressive et compression scans simples jusqu'à 40 pages). Quota d'affichage existant de 200 contributions et 200 médias par liste API à traiter séparément pour une recette exhaustive ; ne pas confondre absence en liste et absence en base.
- Suite : reprendre uniquement les lignes non confirmées du journal Codex, vérifier SHA-256 et rattachement, résoudre le média orphelin sans duplication, contrôler les OCR incomplets et exploiter les extraits locaux après rapprochement. Aucune publication automatique.

## À faire — ordre de reprise proposé

- [ ] Valider la direction esthétique V3.13 sur ordinateur et mobile ; ajuster l'accueil après retour utilisateur.

- [ ] Recette de l'import multiple et du choix du bandeau sur ordinateur et mobile (V3.11).

- [x] V3.14 : tutoriel actualisé, visite publique et parcours explicatifs par rôle, questionnaire privé rétabli.
- [ ] Recette complète des 62 étapes (25 express) V3.16 sur ordinateur/mobile, soumission d’un avis réel et lecture authentifiée par le secrétariat ; contrôler les simulations de gestion et la protection anti-abus.

- [x] Enrichissement patrimonial E3 et premier inventaire des URLs d'images.
- [x] Développer une voie d'import serveur des 16 illustrations recensées et élargir les galeries permanentes (V3.10).
- [ ] Tester le téléchargement réel depuis le secrétariat, importer les fichiers, conserver les crédits, compléter les albums et confirmer les droits de tiers avant ouverture.

- [x] Première comparaison détaillée des annuaires : 50/67 fiches individuelles retrouvées, 8 corrections E2.
- [ ] Confirmer les 17 fiches restantes, les coordonnées divergentes et les changements récents auprès des responsables ou de sources à jour.

- [x] Inventaire structurel des rubriques et première révision éditoriale E1 (neuf pages).
- [ ] PDF manquants : attendre l'envoi utilisateur, sans récupération autonome.

- [x] Export ZIP autonome et restauration locale sur fixture (V3.9).
- [ ] Télécharger une sauvegarde réelle depuis le secrétariat, vérifier la restauration et la navigation complète dans une instance isolée.
- [ ] Prévoir sauvegardes périodiques sécurisées et procédure de reprise externe.

- [x] Développer la compression des scans simples, distinction original/copie, URL stables et simulation de rétention (V3.7).
- [ ] Recette réelle : mesurer le gain du PDF témoin, vérifier lisibilité, validation par le secrétariat, URL publique et accès à l'original.
- [x] Ajouter le tableau de suivi de rétention et le retour non destructif à l'original (V3.8).
- [ ] Étendre l'optimisation sans perte aux PDF textuels/mixtes si utile ; prévoir rejet/remplacement des copies.
- [ ] Recette authentifiée de la validation, du retour à l'original et du tableau de stockage.
- [ ] Activer la purge à deux ans ou anticipée (>3 Mo et gain ≥60 %) uniquement après contrôle archivistique et validation du processus.

- [x] Retester la même affiche après V3.5.1 : amélioration signalée par l'utilisateur, mais insuffisante pour une reprise sans correction.
- [x] Ajouter une aide pour obtenir directement le texte auprès de l'IA ayant créé l'affiche. 

- [x] Développer l’analyse des affiches et le préremplissage des événements avant l’extension OCR des PDF longs.
- [x] Proposer une page PDF comme image de publication sans altérer l'original.
- [ ] Tester réellement une affiche associative générée par IA (PNG puis PDF), corriger les champs et vérifier le rendu public de sa couverture.

- [ ] Confirmer l'extraction OCR du PDF témoin et contrôler le texte obtenu.
- [ ] Tester PDF textuel, mixte, scan dégradé, tableaux et document de plus de huit pages ; vérifier le comportement à la limite.
- [ ] Vérifier publication, indexation plein texte et téléchargement de l'original intact.
- [x] Ajouter les salles prédéfinies et l’adresse personnalisée aux événements.
- [x] Mettre en œuvre le traitement progressif des longs PDF, avec progression, interruption et reprise (V3.6).
- [ ] Tester dans le navigateur la pause, la reprise, la récupération après rechargement et la reprise après enregistrement serveur sur un PDF scanné de plus de huit pages.
- [ ] Valider les imports réels d'images et de pièces jointes ainsi que les parcours collaboratifs (aperçu, modification, validation, publication).
- [x] Vérifier la concordance des modules administration/Worker avec le pilote déployé (V3.4.1).
- [x] Ajouter une recette logique reproductible et corriger la détection des dates PDF avec underscores.
- [ ] Poursuivre la comparaison détaillée des notices, annuaires et archives non PDF ; vérifier les sources, les photos et leurs droits. Ne pas récupérer les PDF avant envoi utilisateur.
- [ ] Recette générale : mobile, accessibilité, liens, recherche, exports et administration.

## Exigences à conserver

- Administration collaborative pour les actualités, événements et contributions : import navigateur d'images et documents, pièces jointes multiples, aperçu, suppression/remplacement, légende, crédit et texte alternatif.
- À chaque nouveau PDF, et pas seulement pendant la migration : validation du fichier, extraction texte/métadonnées, détection scan/OCR, proposition titre/catégorie/date, indexation et proposition HTML lorsque pertinente.
- Prévoir aide contextuelle « Tuto », états de traitement et correction/reprise manuelle ; validation humaine avant publication.
- Ne jamais altérer les originaux officiels ; distinguer les copies optimisées et les PDF générés. Appliquer la politique de rétention des originaux du site décrite ci-dessus, sous réserve de la conservation des archives légales.
- Actualités : conserver les sources et la présentation V2.4.
- Priorité : contenu plus complet que l'ancien site, simplicité d'usage et coûts récurrents faibles.
- Isoler le site communal de GC Calcul ; préserver les environnements et secrets existants. Ne jamais inscrire de secrets, données internes ou documents non publics dans ce dépôt public.

## Règle de maintenance

À chaque reprise, lire ce fichier puis vérifier l'état réel du dépôt et du déploiement. À chaque étape significative, mettre à jour la version, les modifications, les tests réellement effectués, les anomalies, les décisions et la prochaine action. Distinguer « développé », « déployé » et « testé ». Ne pas annoncer une validation sans preuve. Conserver un historique concis des jalons, et committer le journal avec les modifications correspondantes lorsque possible.
