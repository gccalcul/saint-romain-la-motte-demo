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


PROTECTION RGPD DES RESTAURATIONS (version candidate)
Depuis Conservation documentaire ou Sauvegarde, télécharger le registre RGPD
courant (.json). Le conserver séparément des ZIP, sur un support privé et
chiffré. Le renouveler après tout retrait de diffusion ou élimination.
Le registre ne contient que les identifiants et empreintes nécessaires ; il
reste confidentiel. Ne pas utiliser le registre d'un ancien ZIP comme registre
courant, et ne pas supposer que sa date prouve son authenticité ou son actualité.

Pour contrôler une restauration destinée à une future remise en service,
utiliser le script restore.mjs ET worker.mjs de la dernière version de
confiance, dans leur dossier logiciel distinct du ZIP extrait :
 node restore.mjs instance --backup-dir "chemin-du-zip-extrait" --registry "chemin-du-registre-courant.json" --require-registry
Dans le dépôt source, utiliser pilot/restore-backup.mjs à la place de restore.mjs.
Le contrôle rapproche automatiquement les restrictions du ZIP et du registre
courant. Les fichiers définitivement retirés sont exclus de la restauration ;
les fichiers confidentiels ou incertains et leurs dérivés restent isolés dans
la sauvegarde source privée, sans copie dans l'instance restaurée. Les contenus
et versions qui les référencent sont neutralisés pour éviter la réapparition
d'un texte OCR ou éditorial confidentiel. Le reste du site est restauré.
Consulter instance/rapport-restauration-rgpd.json : identifiants, fichiers
exclus et contenus à réexaminer. Ne récupérer un original confidentiel que
si sa conservation est juridiquement nécessaire et après contrôle du contenu.
Aucun octet n'est détruit dans le ZIP source. Le registre invalide, les défauts
d'intégrité ou une impossibilité de réconciliation restent bloquants.
Utiliser uniquement le logiciel courant pour une remise en ligne ; contrôler
les éventuelles données recopiées hors des références identifiées avant publication.

Sans registre externe, la restauration autonome reste possible pour une
recette locale isolée, avec avertissement. L'option --require-registry ou
SRM_REQUIRE_CURRENT_REGISTRY=1 rend l'absence de registre bloquante ;
SRM_CURRENT_REGISTRY peut définir son chemin. Les anciens ZIP peuvent
embarquer un logiciel qui ignore ces contrôles : ne jamais les remettre en
ligne directement. Cette procédure ne met pas à jour les anciennes copies
déjà distribuées. La rotation des sauvegardes et la tenue automatique d'un
registre indépendant restent à mettre en place avant activation des purges.


SYNCHRONISATION INDÉPENDANTE (préparation de l'hébergement définitif)
Le logiciel candidat accepte une liaison de stockage privée RGPD_REGISTRY
distincte de MEDIA et de la base D1. Avec Cloudflare, prévoir un bucket R2
privé dédié, sans URL publique et hors du périmètre de restauration de la
base. Aucun secret à placer dans les sources. Raccorder le bucket à la
liaison RGPD_REGISTRY et configurer un déclencheur Cron régulier (proposition :
quotidien). Le Worker écrit une photographie minimale du registre après
chaque restriction et à chaque déclenchement si nécessaire. Les états
identiques partagent la même clé SHA-256 ; une base plus ancienne n'écrase
pas les états précédents. L'export du registre consolide les états conservés.
Vérifier l'état dans Conservation documentaire et traiter les échecs de
synchronisation ou les restrictions historiques manquantes avant remise
en ligne. Le retrait public reste effectif même si la synchronisation échoue.
Le registre ne doit pas être restauré avec la base, ni supprimé avec les
sauvegardes ordinaires. Prévoir une copie indépendante hors de ce compte
d'hébergement, la vérification d'authenticité et une politique de rétention.
Le SHA-256 contrôle l'intégrité, pas l'identité de l'émetteur ni l'exhaustivité
d'un bucket. Les droits de modification/suppression du stockage doivent
être limités. Aucun bucket ni Cron n'est créé par cette version ; aucun
effacement physique n'est activé. Tester le raccordement, les interruptions,
la rotation et la restauration sélective avant toute purge.


REPRISE D'UNE SAUVEGARDE ANTERIEURE A UNE PROMOTION (version candidate)
Le registre indépendant peut contenir des correspondances minimales entre
l'identifiant du PDF, les SHA-256 et tailles de l'original retiré et du PDF
final. Avec le logiciel courant et le registre courant authentifié, une
ancienne sauvegarde contenant la copie approuvée exactement correspondante
peut conserver ce PDF et ses publications, sans réintroduire l'original.
Les octets ont été contrôlés par le manifeste avant rapprochement ; aucun
nouveau fichier n'est inventé. La clé optimized/ de la copie devient la clé
canonique dans l'instance restaurée. L'identifiant et les liens sont stables.
Le rapport JSON comporte recovered, pour les copies ainsi récupérées.
Sans preuve, en cas de correspondances contradictoires, de copie absente,
non approuvée ou différente, de retrait de la copie ou de confidentialité,
le document concerné reste écarté ; les autres contenus restent disponibles.
Les anciens ZIP et registres sans correspondance restent lisibles avec
cette règle prudente. Cette récupération ne détruit pas le ZIP source.
Le SHA-256 ne remplace pas l'authentification du registre indépendant.
Tester le parcours ZIP complet, les sauvegardes suivantes et les accès
avant toute activation de la purge physique.
