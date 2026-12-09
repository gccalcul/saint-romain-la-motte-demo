# Transfert final : socle candidat et raccordements

> Actualisation du 9 décembre 2026 : le socle applicatif RGPD testé est déployé sur le Worker pilote existant. Aucun registre externe, cron, purge, rotation automatique ni service antivirus activé. Les outils de sauvegarde autonome et de récupération administrative locale sont livrés dans le dépôt ; la récupération D1 à distance et la MFA restent à traiter. Les instructions ci-dessous relatives à l'hébergement municipal restent applicables. Le retour à une version antérieure ignorant les restrictions est interdit après de nouveaux retraits, sauf procédure garantissant leur maintien.
9 décembre 2026 — Saint-Romain-la-Motte. **Aucune mise en production autorisée par ce dossier.**
Ce document clôt la préparation portable du lot RGPD ; il ne remplace ni la recette de réception ni le dossier de passation. La version officielle et les données de la mairie ne sont pas modifiées.

## 1. Producteur de sauvegardes portable (F8.1A.14)

Le script `pilot/backup-automation.mjs` fonctionne avec Node.js 22 récent et age (outil standard de chiffrement, libre), sur une machine de confiance distincte du site. Il utilise le catalogue paginé et les ressources de sauvegarde existants, sans ouvrir de session administrateur ni envoyer de donnée à GitHub.

Il assemble le ZIP en flux, vérifie les empreintes des fichiers, relit les tables, le catalogue (y compris les couvertures) et le registre avant clôture. Un changement détecté ou une ressource absente bloque la production. La double lecture n'est pas un verrou transactionnel : prévoir une période calme et le verrou final de sauvegarde/purge/restauration. Les limites actuelles sont 200 000 lignes, 32 Mio pour les tables et 40 Mio par fichier. Le script ne prétend pas produire une archive restaurée/testée à chaque exécution.

Le ZIP passe directement dans age, destinataire X25519 public ; aucun ZIP en clair écrit par le producteur. Le registre est signé Ed25519 par le serveur indépendant puis chiffré séparément. Les sorties finales sont nommées par date/UUID ; les deux doivent être présentes et contrôlées avant entrée dans l'inventaire. En cas d'arrêt brutal, isoler les sorties partielles/orphelines. Les chemins doivent être deux répertoires privés distincts (hors du cycle de restauration et de rotation l'un de l'autre), sur un stockage supportant les liens physiques et l'écriture atomique ; prévoir stockage chiffré au repos et permissions appropriées. Le registre n'est pas une sauvegarde ordinaire et ne doit pas suivre sa rotation. Un stockage de fichiers synchronisé ou un montage distant ne garantit pas à lui seul ces propriétés.

### Configuration lors du raccordement uniquement

1. Créer le secret aléatoire **BACKUP_READ_TOKEN** de 32 octets représentés en hexadécimal (64 caractères). Conserver le secret uniquement dans le gestionnaire de secrets du site et le transmettre au service de sauvegarde via l'environnement protégé `SRM_BACKUP_READ_TOKEN`. Il donne accès à toutes les données d'export : strictement privé, révocable, ne pas réutiliser un secret existant. Désactivé sans configuration. Le bearer est limité aux routes GET catalogue, page, asset, registre sur HTTPS ; il ne donne pas accès à la gestion ni aux écritures. Configurer les logs pour ne jamais enregistrer Authorization.
2. Sur un poste de récupération de confiance, générer une clé age X25519, par exemple `age-keygen -o cle-recuperation.txt`. Conserver la clé privée hors serveur producteur, en lieu sûr et avec une copie de secours ; communiquer uniquement le destinataire public `age1…`. Tester la récupération. Ne rien inscrire dans Git.
3. Sur le serveur de sauvegarde, créer une clé de signature dédiée Ed25519 (par exemple `openssl genpkey -algorithm ED25519 -out signature-privee.pem` et `openssl pkey -in signature-privee.pem -pubout -out signature-publique.pem`). Protéger la clé privée et épingler la clé publique sur le poste de récupération via un canal indépendant. Aucun secret créé par la branche candidate.
4. Installer Node, age, unzip et les dépendances logicielles sur l'hébergeur retenu ; stocker la configuration hors du dépôt. Exemple de fichier JSON (valeurs fictives) :

```json
{
  "origin": "https://site-municipal.example.invalid",
  "backupDir": "/stockage-prive/sauvegardes",
  "registryDir": "/registre-prive/checkpoints",
  "recipient": "age1...A_REMPLACER",
  "signingKeyPath": "/secrets/signature-privee.pem"
}
```

5. Tester en instance de recette, puis programmer la commande `node pilot/backup-automation.mjs /chemin/prive/config.json` sur l'infrastructure retenue. Capturer code de retour et date de succès, alerter sur échec. Pas d'exécution concurrente, secret exposé en argument, archivage de données dans Git ou envoi à un service public. Prévoir une copie indépendante hors compte de l'hébergeur et le coût complet. La mise en service d'un cron n'est pas effectuée par ce code.

### Récupération

Sur un poste privé, avec un espace de travail chiffré et contrôlé, déchiffrer le ZIP et le checkpoint :

    age -d -i cle-recuperation.txt -o sauvegarde.zip sauvegarde.zip.age
    age -d -i cle-recuperation.txt -o checkpoint.json registre.json.age
    node pilot/registry-checkpoint.mjs checkpoint.json signature-publique.pem registre-verifie.json

Le checkpoint signé atteste l'observation par le signataire et sa date ; le contrôle par défaut refuse une observation de plus de 36 h. Il ne prouve pas l'exhaustivité du stockage source, ni qu'une sauvegarde plus ancienne n'a pas été remise à la place du dernier état. Avant restauration de remise en ligne, contrôler le dernier état indépendant, les retraits intervenus depuis, l'union des restrictions historiques et l'authenticité de la provenance. Utiliser uniquement le logiciel courant de confiance. Extraire le ZIP dans un nouveau dossier privé, puis suivre `BACKUP-README.txt` et la procédure `--registry ... --require-registry`. Le producteur ne marque jamais automatiquement restoreVerified=true. Une archive de test réussie n'autorise pas une purge.

## 2. Rotation conditionnelle (F8.1A.15)

`pilot/backup-rotation.mjs` contient le moteur d'exécution portable, non exposé par une route, non planifié et sans adaptateur de suppression réel. L'inventaire authentifié récent, la politique approuvée, le verrou exclusif, les preuves de restauration et la suppression conditionnelle par identifiant/empreinte sont obligatoires. Nouvelle lecture avant chaque action ; interruption si un point est modifié, protégé ou si la décision n'est pas autorisée. Maximum 100 candidats par passage. Le registre indépendant doit être exclu de l'adaptateur. La sélection seule n'est pas une autorisation d'effacer. Raccorder le producteur d'inventaire, les preuves de vérification et l'adaptateur réel uniquement chez l'hébergeur choisi, en recette. Aucune rotation réelle n'est activée.

## 3. Périmètre de la clôture

Le socle portable est préparé pour le transfert : site, RGPD documentaire, retrait des avis, registre, restauration, sauvegarde chiffrée, règles et moteur candidat de rotation. Il ne s'agit pas d'une certification RGPD, d'une release publique ou d'une promesse de compatibilité universelle. Des adaptations et développements d'intégration restent possibles : choix de la MFA (native ou fournisseur d'identité avec garantie effective), connecteur antivirus/quarantaine et verrou global de suppression, inventaire de sauvegardes authentifié, politique définitive de rétention des avis, configuration de l'instance et de l'accès au registre. La MFA applicative réelle et le connecteur antivirus ne sont pas livrés. Les choix d'architecture de sécurité sont réservés à la réception pour éviter d'imposer un service ou de développer deux fois la même intégration.

### Ordre de réception unique (après choix de l'hébergeur)

- [ ] Choisir l'hébergement, la responsabilité contractuelle, les comptes et les mécanismes de sécurité ; configurer domaine, HTTPS, secrets, MFA effective, isolation de l'environnement de recette, réversibilité, logs et surveillance. Préserver les services DNS hors site.
- [ ] Raccorder DB, MEDIA, PDF/OCR et RGPD_REGISTRY ; produire et vérifier des sauvegardes chiffrées hors compte avec le registre courant, inventorier les preuves, test de restauration et de panne. Mettre à jour la passation et les notices avec les décisions réelles.
- [ ] Effectuer une recette navigateur desktop/mobile avec les rôles et données fictives, vrais fichiers PDF/images et ressources OCR ; sécurité, antifuite, RGAA et traceurs. Les fixtures de tests ne remplacent pas cette étape.
- [ ] Scanner le corpus en quarantaine avant import, vérifier les alertes et les fichiers incomplets, valider obligations archivistiques, textes réglementaires et durées avec le DPO/archives. Raccorder antivirus et politique de non-diffusion, décider si le moteur de purge doit être activé. Pas de suppression en l'absence de preuve.
- [ ] Vérifier sauvegarde/rotation réelle sur stockage de recette, verrou global et restauration avec registre authentifié. Valider le lot complet, construire les modules approuvés et un ZIP complet, effectuer la bascule avec retour arrière. Ne pas modifier main, le manifeste de référence ou le site public sans validation.

Les sources des nouveaux outils sont dans Git, pas dans le ZIP actuellement déployé. Les télécharger depuis la version de confiance du dépôt pour le serveur indépendant ; ne pas y transférer de données réelles. Voir PASSATION-WEBMASTER.md, RECETTE-RGPD.md, CONFORMITE-MENTIONS.md, REGISTRE-TRAITEMENTS.md et DEVLOG.md.
