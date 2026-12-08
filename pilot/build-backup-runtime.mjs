// Génère le module texte backup-runtime.txt depuis les sources du pilote.
import {readFileSync,writeFileSync} from 'node:fs';
const files=[['worker.mjs','worker.mjs'],['schema.sql','schema.sql'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json'],['PROMPTS-TRANSFERT.txt','PROMPTS-TRANSFERT.txt'],['OUVRIR-LE-SITE.cmd','OUVRIR-LE-SITE.cmd'],['setup-windows.ps1','setup-windows.ps1']];
const runtime=Object.fromEntries(files.map(([k,p])=>[k,readFileSync(new URL('./'+p,import.meta.url),'utf8')]));
if(!process.argv[2])throw Error('Indiquer le chemin de sortie de backup-runtime.txt');
writeFileSync(process.argv[2],JSON.stringify(runtime));
