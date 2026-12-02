# Suivi du développement — Saint-Romain-la-Motte

Dernière mise à jour : 2 décembre 2026  
Version de référence du pilote : **V3.4.2**.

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
- Nouvelle priorité fonctionnelle : permettre à une association d’importer son affiche PNG/JPEG/WebP/PDF et proposer automatiquement les champs d’un événement (titre, date, horaires, lieu parmi les salles ou adresse libre, organisateur, description et tarif si explicites). OCR image local puis interprétation prudente, aucune donnée inventée, relecture obligatoire. Pas encore implémenté.

## À faire — ordre de reprise proposé

- [ ] Développer l’analyse des affiches et le préremplissage des événements avant l’extension OCR des PDF longs.

- [ ] Confirmer l'extraction OCR du PDF témoin et contrôler le texte obtenu.
- [ ] Tester PDF textuel, mixte, scan dégradé, tableaux et document de plus de huit pages ; vérifier le comportement à la limite.
- [ ] Vérifier publication, indexation plein texte et téléchargement de l'original intact.
- [x] Ajouter les salles prédéfinies et l’adresse personnalisée aux événements.
- [ ] Envisager le traitement progressif des longs PDF, avec progression, interruption et reprise.
- [ ] Valider les imports réels d'images et de pièces jointes ainsi que les parcours collaboratifs (aperçu, modification, validation, publication).
- [x] Vérifier la concordance des modules administration/Worker avec le pilote déployé (V3.4.1).
- [x] Ajouter une recette logique reproductible et corriger la détection des dates PDF avec underscores.
- [ ] Achever l'inventaire et l'enrichissement des 51 pages éditoriales et des archives ; contrôler l'exhaustivité par rapport à l'ancien site.
- [ ] Recette générale : mobile, accessibilité, liens, recherche, exports et administration.

## Exigences à conserver

- Administration collaborative pour les actualités, événements et contributions : import navigateur d'images et documents, pièces jointes multiples, aperçu, suppression/remplacement, légende, crédit et texte alternatif.
- À chaque nouveau PDF, et pas seulement pendant la migration : validation du fichier, extraction texte/métadonnées, détection scan/OCR, proposition titre/catégorie/date, indexation et proposition HTML lorsque pertinente.
- Prévoir aide contextuelle « Tuto », états de traitement et correction/reprise manuelle ; validation humaine avant publication.
- Ne jamais altérer les originaux officiels ; distinguer les copies optimisées et les PDF générés.
- Actualités : conserver les sources et la présentation V2.4.
- Priorité : contenu plus complet que l'ancien site, simplicité d'usage et coûts récurrents faibles.
- Isoler le site communal de GC Calcul ; préserver les environnements et secrets existants. Ne jamais inscrire de secrets, données internes ou documents non publics dans ce dépôt public.

## Règle de maintenance

À chaque reprise, lire ce fichier puis vérifier l'état réel du dépôt et du déploiement. À chaque étape significative, mettre à jour la version, les modifications, les tests réellement effectués, les anomalies, les décisions et la prochaine action. Distinguer « développé », « déployé » et « testé ». Ne pas annoncer une validation sans preuve. Conserver un historique concis des jalons, et committer le journal avec les modifications correspondantes lorsque possible.
