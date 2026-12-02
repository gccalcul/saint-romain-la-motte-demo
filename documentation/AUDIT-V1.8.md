# Audit et correctifs V1.8 — 2 décembre 2026
## Déployé
- Restauration locale : fonction de validation des fichiers disponible au démarrage ; récupération du JSON brut et blocage des écritures si restauration en erreur.
- Migrations idempotentes pour les événements, les actualités et les références documentaires. Les textes modifiés sont conservés.
- Annuaire : champ courriel et vCard ; correction de l'export filtré.
- Agenda : gestion des événements à la journée et export ICS individuel.
- 377 références documentaires ; 13 actualités ; plan du site ; Localiti.
- Filtrage et pagination de l'administration.
- Visite complète de 64 étapes, express de 16 étapes, accès direct au questionnaire.
- Contrôles supplémentaires des autorisations dans le simulateur de profils.
- Worker : CSP, Permissions-Policy, numéro de version des avis, dédoublonnage des envois réessayés.
## Vérifié
- Génération des 68 parcours publics et de 12 variantes d'écrans de gestion dans un environnement DOM simulé ; 19 écrans collaboratifs.
- Migration et restauration d'un texte modifié, d'une pièce jointe et d'un courriel ; détection de sauvegarde invalide ; pas de doublon après seconde restauration.
- 45 VEVENT ICS, 45 lignes de données CSV, 68 vCards, événement multijour.
- 12 contrôles du Worker avec GitHub et primitives réseau simulés, dont validation, auth et réessai.
- Déploiement Cloudflare c60909b8d28848b5bebe1ae190a7e80d ; présence des deux secrets confirmée sans lecture de leurs valeurs.
## Restant
- Tests visuels réels en navigateur authentifié sur mobile et desktop, clavier et lecteur d'écran, et envoi réel d'un avis autorisé.
- Audit RGAA et mentions officielles ; le prototype n'est pas certifié conforme.
- Import des originaux PDF et images avec droits, métadonnées et contrôle de publication. OCR et indexation plein texte non implémentés.
- Raccordement d'une API partagée et des comptes individuels, permissions serveur, D1/R2, sauvegardes centralisées, suivi des actions. Les profils actuels sont uniquement simulés ; les droits ne constituent pas une barrière de sécurité réelle.
- Intégration Localiti à valider avec la commune ; la page actuelle explique l'application existante uniquement.
- Stockage privé des avis recommandé ; actuellement dépôt public avec consentement. Renouvellement du jeton avant expiration au 1er janvier 2027.
- SEO, routes autonomes, sitemap XML, redirections et transfert de propriété avant mise en production.
Aucune ressource de GC Calcul modifiée.
