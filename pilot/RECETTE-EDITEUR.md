# Correctif éditorial – V96 déployée

- Gestion des pages et dossiers de séance réservée au secrétariat ; les actes conservent leurs révisions et leur validation individuelle.
- Raccourci public ajouté uniquement après réponse positive de /api/editor-access, sans cache ni données de compte, et pour une cible précisément vérifiée selon ses droits. Les autres onglets sont informés de la déconnexion. Les écritures restent protégées par le contrôle serveur existant.
- Pages dynamiques : titre, introduction, blocs, bandeau, lien. Les listes générées restent intactes. Les dossiers sans actes publiés ne sont pas affichés.
- Date de séance explicite distincte de la date documentaire. Les anciennes règles de regroupement restent le repli.
- V96 déployée le 16/12/2026, 100 % ; manifeste actualisé. Les quatre modules modifiés ont été vérifiés avec les empreintes exactes du build candidat ; D1/R2 et le secret ont été conservés.

## Recette de validation
- Visiteur anonyme, compte équipe et compte association : aucun raccourci pour les pages non autorisées, accès direct refusé. Une association active dispose uniquement du raccourci sur sa propre fiche.
- Secrétariat actif : raccourci visible après vérification ; session expirée/suspendue ou déconnexion : absence de raccourci après retour/focus.
- Éditer une page permanente, la liste des séances et une présentation de séance ; vérifier brouillon, validation, historique et rendu public. Vérifier les pages dynamiques sans données éditoriales et absence de doublons.
- Créer un dossier en ajoutant un document, vérifier la date explicite, l’ancien regroupement, les pièces, les droits et la recherche individuelle. Tester la cohérence de toutes les pages et les contrôles RGPD.

Résultat de la CI isolée : 83/83 tests natifs et 17/17 parcours Chromium (run 49750733958), aucun échec ni exception JS. Les tests authentifiés utilisent une base SQLite fictive et ne modifient pas les données de production. Vérification finale avec le compte réel du secrétariat à effectuer par le propriétaire.
