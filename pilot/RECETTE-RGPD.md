# Recette RGPD — F8.1A.12 (9 décembre 2026)

**État : recette intermédiaire, pas d'autorisation de déploiement.** Branche f8-1-rgpd ; aucune action sur main, sur le pilote déployé ou sur GC Calcul. Données de test exclusivement fictives.

## Contrôles effectivement réalisés

| Famille | Suites / assertions | Environnement et résultat |
|---|---:|---|
| Détection, validation avant publication, rétention, purge, orchestration, restauration, rotation | 11 fichiers / 242 | Sources actuelles chargées depuis GitHub, exécution V8 avec adaptateur d'assertions ; toutes réussies |
| Images, registre indépendant, anonymisation, médias promus, médias restreints | 5 fichiers / 113 | V8 avec équivalents de Buffer, Request, Response et digest simulé selon besoin ; toutes réussies |
| SQL : fermeture par empreintes | 11 | SQLite local 3.46.1 ; requête récursive et garde de publication reprises du code, fixtures synthétiques ; réussies |
| SQL : promotion atomique | 33 | SQLite local ; six instructions générées par le code et schéma pertinent transposés, réussite normale et cinq cas de rollback ; réussies |
| SQL : avis et retrait atomique | 13 | SQLite local ; SQL de la version initiale, absence de réinsertion, échec conditionnel et rollback ; réussies |
| SQL : correctif de quota | 8 | SQLite local ; quota 100, retrait, refus de nouvelle soumission, jour suivant ; réussies |
| Restauration des avis après correctif | 8 | Fonctions actuelles extraites du Worker, date de soumission conservée/retrouvée, absence de résurrection, idempotence, date invalide, simulation ; réussies |
| Syntaxe | Worker et quatre scripts HTML | Compilation ; réussite |

Totaux de cette campagne : **363 assertions JavaScript dans un environnement adapté, 65 assertions SQL sur SQLite réel**. Ce sont des contrôles de natures différentes, non un taux de conformité. Les 16 fichiers de tests compatibles ont été rejoués avant le correctif de quota. Les trois suites initiales nécessitant node:sqlite (hash-closure, promotion-batch, promotion-plan) n'ont pas été exécutées intégralement avec le runner Node natif ; les tests SQL ciblés couvrent notamment les deux premières, pas le prototype complet promotion-plan. Le téléchargement direct du dépôt dans le conteneur n'a pas abouti (réseau/DNS et archive indisponible). Pas de build complet ni de navigateur.

## Correctif apporté pendant la recette

Un retrait libérait le quota des avis du jour. Le marqueur minimal conserve désormais le jour UTC de soumission, lorsque celui-ci est valide ; le quota additionne avis actifs et retirés de ce jour. La restauration préserve le jour connu ou le retrouve dans l'avis à exclure. Si ni le marqueur local ni le contenu source ne le fournissent, il reste inconnu (ancien marqueur ou sauvegarde antérieure à l'avis), sans inventer de date. Le registre indépendant contient toujours seulement les références de retrait. Ce correctif limite un contournement du quota, pas toutes les formes d'abus. Examiner les limites et la croissance des marqueurs/snapshots indépendants avant mise en service.

Commit Worker : 3217d80b22369c7f78ef40c55c3c0b649edfdbdf.
Nouveau fichier `tests/rgpd-feedback.test.mjs` : tests de routes publiques avec Request/Response et crypto natives, transactions SQLite, consentement, retrait, quota et restauration. Compilation vérifiée ; exécution intégrale native encore à réaliser sur le dépôt complet. Commit 9693b645a48895983673fa77dc715bd021e122fc. La branche comporte désormais 20 fichiers de tests RGPD.

## Rejouer sur une copie locale du dépôt complet

Node.js 22 récent ou supérieur avec node:sqlite disponible, sans accès aux secrets ou au stockage de production. Vérifier la branche et le commit avant la recette.

Bash :

    git checkout f8-1-rgpd
    node --test tests/rgpd-*.test.mjs

PowerShell :

    git checkout f8-1-rgpd
    node --test (Get-ChildItem tests/rgpd-*.test.mjs | ForEach-Object FullName)

Consigner le commit, la version de Node, la sortie complète et le nombre d'échecs. Ne pas exécuter un déploiement ou modifier les données réelles pour satisfaire un test.

## Porte de réception — à réaliser avant toute ouverture officielle

| Lot | Critère de réception | État |
|---|---|---|
| A — Build et suite Node | 20 suites sur les sources complètes ; aucun échec ; manifeste et archive candidat reconstruits et vérifiés | À faire |
| B — Navigateur | Public, équipe, associations, secrétariat ; validation, import PDF/images, OCR, masques réellement inscrits dans les pixels, relecture visuelle, absence de texte sensible sous les zones masquées, compteurs, arrêt et retour de l'audit, retrait des avis | À faire |
| C — Instance isolée | D1/R2 ou équivalent local, données fictives ; accès directs, variations HEAD/GET, copies, couvertures, roles, restauration, erreurs et accès concurrents ; contrôle de transactions réelles et anti-réapparition | À faire |
| D — Registre indépendant | Stockage séparé, authentification/exhaustivité/fraîcheur, échec simulé et reprise, union sans retour arrière, contrôle des avis et médias retirés | À raccorder et tester |
| E — Sauvegardes | Chiffrement, inventaire indépendant, restauration intégrale avec registre courant, rotation réelle sous politique approuvée ; test des ZIP antérieurs et absence de réapparition | À raccorder et tester |
| F — Suppression | Verrou exclusif et autorisations, preuve juridique/archivistique, antivirus, copie et restauration vérifiées, reprise sans suppression hors périmètre ; aucune activation prématurée | Candidat inactif |
| G — Données existantes | Revue des signalements prioritaires, compléter PDF/OCR et images, contrôler les objets et archives, antivirus de migration | Diagnostic textuel fait, vérification à compléter |
| H — Gouvernance | Responsable/DPO, durées, finalités, mentions, contrats, procédure d'exercice des droits et rétention des avis | À valider |
| I — Sécurité/accessibilité | MFA, audit sécurité, traceurs et RGAA réels, publication déclaration et canal d'assistance | À faire |

Le registre de restauration courant doit provenir d'une source indépendante, authentifiée et à jour. Ne jamais republier un ZIP brut ou un runtime ancien. Ne pas confondre une restauration locale de test, autorisée sans registre externe à titre de diagnostic, avec une instance autorisée à être remise en ligne. La recette ne justifie aucune purge des documents de production.


## Complément F8.1A.13 — Recette native et build confirmés (9 décembre 2026)

Le blocage du runner local a été levé par GitHub Actions standard, en lecture seule sur le dépôt public, sans accès à Cloudflare ni déploiement. Workflow .github/workflows/rgpd-recette.yml, branche candidate uniquement.

| Exécution | Commit | Résultat |
|---|---|---|
| [Première recette native](https://github.com/gccalcul/saint-romain-la-motte-demo/actions/runs/48302089987) | ebcbce254628e6f78d3e08463a3ce68967a25ee3 | 45/45 tests (20 fichiers), syntaxe OK |
| [Recette corrigée avec CLI et build](https://github.com/gccalcul/saint-romain-la-motte-demo/actions/runs/48302734289) | 624ebef982290708056ed2825c2b5567dbe1a2a6 | 48/48 tests (21 fichiers), Node v22.23.5, 0 fail/skip/cancel ; build et syntaxe OK |

Correction mesurée : test limite du détecteur sur 250 000 caractères, 54 687,918 ms avant et 7,623 ms après (garde de début de séquence pour la regex courriel). Test de régression sept cas : 42,692 ms. Total de la dernière suite native : 993,100 ms.

Le véritable script de restauration est désormais éprouvé sur une archive extraite synthétique et ses fichiers physiques, avec manifeste, SQLite, registre extérieur fictif, récupération d'une copie finale approuvée, exclusion confidentielle et des avis retirés, refus de corruption et d'écrasement de cible. Les ressources OCR binaires sont des placeholders : aucun essai de l'OCR réel ni de génération/extraction d'un ZIP complet.

Le build --candidate a écrit sept modules temporaires ; différences attendues avec le manifeste 0b7803ef-0091-42f7-9feb-e369bd8d1cb1 : worker.mjs, site.html, admin.html, backup-runtime.txt. Manifeste de production inchangé. Pas de publication ni de transfert de données.

**Porte A : suite native et build candidat réussis à ce commit.** Cette validation ne vaut pas réception finale de l'archive de données, ni recette navigateur/instance déployée. Les portes B à I et le raccordement des services indépendants restent à réaliser. Pour reproduire, utiliser le workflow ou les commandes Node précédentes sur le dépôt intégral. Les actions GitHub épinglées ont émis un avertissement de runtime Node 20 déprécié, à actualiser ultérieurement ; les tests eux-mêmes se sont exécutés avec Node 22.


## F8.1A.14–15 — Sauvegarde chiffrée, checkpoint et rotation
Run [48304524186](https://github.com/gccalcul/saint-romain-la-motte-demo/actions/runs/48304524186), commit 430f8f28ee4b8b0d7f9656a8ea5dd7a17cfe74e0 : 54 tests natifs réussis, zéro échec/skip/annulation ; build candidat sept modules réussi, manifeste inchangé. La CI installe age/unzip sur le runner standard public. Chiffrement/déchiffrement age réel sur archive fictive, test ZIP, signature Ed25519 avec clés éphémères, refus d'altération et de péremption, périmètre du bearer, double lecture, rotation avec adaptateur fictif. Pas d'export d'une instance réelle, de stockage indépendant effectivement raccordé ni de suppression effective. Les travaux de réception sont regroupés dans `pilot/TRANSFERT-FINAL.md`.

## F8.2 — Débogage transversal

[Run 48306569716](https://github.com/gccalcul/saint-romain-la-motte-demo/actions/runs/48306569716) : 54/54 tests natifs, 12/12 parcours Chromium. [Run 48307792227](https://github.com/gccalcul/saint-romain-la-motte-demo/actions/runs/48307792227), commit 399c45d5ad747ea8c6302b07f0e49f10e097e1e7 : 54/54 natifs et 16/16 parcours Chromium, aucune exception JS non interceptée, sept modules construits et manifeste de production inchangé. Vrai Worker sur SQLite en mémoire et stockage objet simulé ; corpus et comptes synthétiques. Import et anonymisation effectifs PNG/PDF, pixels et absence de texte extractible vérifiés, OCR français réel avec quatre ressources contrôlées par taille et empreinte, accès par rôle, avis, validation, recherche, agenda et brouillon après panne. Correction de la recherche sur corpus incomplet, du rafraîchissement des comptes, du téléchargement du fichier de langue française et amélioration des messages d'avis. Les anciennes recettes autonomes à fixtures obsolètes ne sont pas déclarées validées. Aucun accès au corpus réel, aucun déploiement. Recette finale chez l'hébergeur, sécurité indépendante, RGAA, autres navigateurs et fonctions non couvertes restent à réaliser.
