# Suivi du développement — Saint-Romain-la-Motte

Dernière mise à jour : 2 décembre 2026  
Version de référence du pilote : **V3.4**.

Ce fichier est le point de reprise entre les conversations et les sessions de développement. Projet de démonstration non officiel, indépendant de GC Calcul.

## État actuel

| Jalon | Acquis rapportés lors des sessions précédentes |
| --- | --- |
| V1.4–V1.6 | Démonstration Cloudflare, visite guidée, navigation et recherche améliorées, agenda avec exports ICS/CSV, annuaire avec export VCF, enrichissement patrimonial. |
| V1.8 | Version antérieure conservée. |
| V2.3 | Administration raccordée à D1 et R2 ; publication d'un article test. Actualités sous forme d'articles individuels avec source. |
| V2.4 | Actualités : texte à gauche, image à droite (28 %), fond vectoriel thématique par catégorie en l'absence d'image, adaptation mobile. |
| V3.4 | Import PDF avec extraction directe par PDF.js et OCR Tesseract en français pour les pages scannées ; prise en charge annoncée des PDF mixtes. |

Les jalons ci-dessus sont issus des comptes rendus de développement, non d'un nouvel audit du code. Les versions intermédiaires non documentées ne sont pas reconstituées artificiellement.

## Dernière session — OCR (V3.4)

- Moteur OCR exécuté dans le navigateur, ressources hébergées sur l'infrastructure du projet, sans abonnement ni envoi des PDF à un prestataire OCR.
- Conservation du texte natif du PDF et reconnaissance des pages images.
- Signalement des résultats peu fiables, relecture humaine avant publication, conservation des originaux.
- Limite actuelle annoncée : 8 pages scannées par document.
- PDF témoin : délibération de deux pages converties en images, sans couche textuelle.
- Déploiement et intégrité des ressources annoncés vérifiés ; premier essai utilisateur apparemment réussi le 2 décembre. Recette complète non effectuée.

## À faire — ordre de reprise proposé

- [ ] Confirmer l'extraction OCR du PDF témoin et contrôler le texte obtenu.
- [ ] Tester PDF textuel, mixte, scan dégradé, tableaux et document de plus de huit pages ; vérifier le comportement à la limite.
- [ ] Vérifier publication, indexation plein texte et téléchargement de l'original intact.
- [ ] Envisager le traitement progressif des longs PDF, avec progression, interruption et reprise.
- [ ] Valider les imports réels d'images et de pièces jointes ainsi que les parcours collaboratifs (aperçu, modification, validation, publication).
- [ ] Vérifier la concordance du code versionné avec le pilote déployé avant toute nouvelle modification.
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
