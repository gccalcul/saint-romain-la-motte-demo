SAINT-ROMAIN-LA-MOTTE — SAUVEGARDE AUTONOME DU PILOTE

CONFIDENTIEL : archive non chiffrée contenant des données administratives et les
empreintes des mots de passe. Conserver sur un support privé et chiffré.
Ne pas transmettre ni publier. N'exécuter qu'une archive de confiance.
Le manifeste vérifie l'intégrité, pas l'authenticité de sa provenance.

SOUS WINDOWS 10/11 (64 bits) : extraire TOUT le ZIP dans un dossier privé,
puis double-cliquer sur OUVRIR-LE-SITE.cmd. Le lanceur vérifie Node.js,
télécharge sa version portable officielle si nécessaire (Internet requis
au premier lancement sans Node), restaure et ouvre le site dans le navigateur.
Il affiche le mot de passe général temporaire ; gardez la fenêtre ouverte.
Pour fermer, terminez vos modifications puis appuyez sur Entrée.
Aucun droit administrateur nécessaire. Ne contournez pas un blocage de la
politique informatique municipale ; demandez au responsable informatique.

MÉTHODE MANUELLE (autres systèmes ou dépannage) :
1. Extraire tout le ZIP dans un nouveau dossier privé, sans écraser un dossier existant.
2. Installer Node.js 22.13 ou supérieur si nécessaire.
3. Ouvrir un terminal dans le dossier extrait.
4. Exécuter : node restore.mjs instance
   Le script vérifie les SHA-256 et restaure une nouvelle base SQLite et les médias.
   Le dossier instance ne doit pas déjà exister. Aucune session n'est restaurée.
5. Définir un nouveau secret PILOT_PASSWORD de 20 caractères minimum.
   PowerShell : $env:PILOT_PASSWORD = 'REMPLACER-PAR-UN-SECRET-UNIQUE'
   Linux/macOS : export PILOT_PASSWORD='REMPLACER-PAR-UN-SECRET-UNIQUE'
6. Exécuter : node server.mjs instance
7. Ouvrir http://localhost:8787/gestion. Accès général : identifiant mairie,
   nouveau secret PILOT_PASSWORD. Puis se connecter avec son compte habituel.
   Les identifiants et mots de passe individuels restent valables.
   Si le navigateur refuse les cookies Secure sur localhost, utiliser le
   propriétaire pour configurer un environnement HTTPS local ; ne pas affaiblir
   les paramètres de sécurité sur un site public.

Les médias importés, les copies compressées, les couvertures de bulletins et les ressources PDF/OCR sont inclus. Les anciennes archives sans inventaire des couvertures restent restaurables, mais peuvent ne pas les contenir.
La sauvegarde en ligne est construite sur disque dans Chrome ou Edge. Elle contrôle deux lectures des données et les empreintes de chaque fichier. Ne modifiez pas les contenus pendant l'export.
Les documents et images distants référencés par URL restent des liens distants.
La restauration Cloudflare, la réinitialisation de comptes et la sauvegarde
automatique ne sont pas incluses. Les brouillons présents uniquement dans un
navigateur ne sont pas exportés : les enregistrer au serveur avant sauvegarde.
Le serveur est réservé à la boucle locale, pas à l'hébergement public.
Conserver le ZIP intact. Utiliser un nouveau dossier instance pour chaque restauration.

TRANSFERT VERS UN HÉBERGEUR : lire PROMPTS-TRANSFERT.txt. Ce fichier permet
à une IA de vous guider pas à pas, de comparer les hébergements puis de
préparer un déploiement sécurisé. Ne lui transmettez jamais le ZIP privé.
