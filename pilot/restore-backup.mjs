// Restauration d'une sauvegarde SRM de confiance, extraite dans un dossier privé.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,renameSync,rmSync,lstatSync,realpathSync,copyFileSync,chmodSync,constants} from 'node:fs';
import {resolve,dirname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {validateRestoreRegistry,restoreRegistryFromTables,reconcileRestoreSnapshot} from './worker.mjs';
// Le script courant peut contrôler un ZIP ancien depuis un autre répertoire,
// sans remplacer les fichiers du ZIP ni invalider son manifeste.
const args=process.argv.slice(2),target=resolve(args[0]||'instance');
let backupDir=dirname(fileURLToPath(import.meta.url)),registryPath=process.env.SRM_CURRENT_REGISTRY||'',requireRegistry=process.env.SRM_REQUIRE_CURRENT_REGISTRY==='1';
for(let i=1;i<args.length;i++){
 const option=args[i];
 if(option==='--require-registry'){requireRegistry=true;continue;}
 if(!['--backup-dir','--registry'].includes(option)||!args[i+1]||args[i+1].startsWith('--'))throw Error('Usage : node restore.mjs instance [--backup-dir dossier] [--registry fichier] [--require-registry]');
 const value=args[++i];if(option==='--backup-dir')backupDir=resolve(value);else registryPath=resolve(value);
}
if(requireRegistry&&!registryPath)throw Error('Registre RGPD actuel indépendant obligatoire. Restauration bloquée.');
const root=realpathSync(backupDir);
const sha=b=>createHash('sha256').update(b).digest('hex');
const safePath=p=>typeof p==='string'&&p.length<=180&&/^[a-zA-Z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
function file(p){if(!safePath(p))throw Error('Chemin interdit');const full=join(root,p),stat=lstatSync(full);if(!stat.isFile()||stat.isSymbolicLink()||!realpathSync(full).startsWith(root+sep))throw Error('Fichier invalide : '+p);return full}
const manifest=JSON.parse(readFileSync(file('manifest.json'),'utf8'));
if(manifest.format!=='srm-backup-v1'||!Array.isArray(manifest.files)||manifest.files.length>65534)throw Error('Manifeste incompatible');
const known=new Map();
for(const e of manifest.files){if(!safePath(e.path)||e.path==='manifest.json'||known.has(e.path)||!Number.isSafeInteger(e.size)||e.size<0||!/^[a-f0-9]{64}$/.test(e.sha256))throw Error('Entrée du manifeste invalide');const p=file(e.path);if(lstatSync(p).size!==e.size||sha(readFileSync(p))!==e.sha256)throw Error('Intégrité non vérifiée : '+e.path);known.set(e.path,e)}
const required=['backup.json','schema.sql','worker.mjs','server.mjs','restore.mjs','LISEZ-MOI.txt','site.html','gestion.html','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','vendor/ocr/tesseract.min.js','vendor/ocr/worker.min.js','vendor/ocr/tesseract-core-lstm.wasm.js','vendor/ocr/fra.traineddata.gz','vendor/ocr/manifest.json'];
if(required.some(p=>!known.has(p)))throw Error('Archive logicielle incomplète');
const snapshot=JSON.parse(readFileSync(file('backup.json'),'utf8'));let tables=snapshot.tables;
const columns={accounts:['id','username','display_name','role','association_id','status','salt','password_hash','iterations','created_at'],documents:['kind','item_id','revision','payload','modified_at','actor'],revisions:['kind','item_id','revision','payload','modified_at','actor'],proposals:['id','author_id','kind','item_id','base_revision','payload','status','created_at','modified_at','reviewer_id','reason'],audit:['id','actor','action','target','created_at'],metadata:['key','value'],media:['id','owner_id','object_key','name','mime','size','sha256','created_at','processing'],media_copies:['media_id','object_key','size','sha256','status','created_at','approved_at','approved_by']};
if(snapshot.format!=='srm-backup-v1'||!tables||Object.keys(columns).some(k=>!Array.isArray(tables[k])))throw Error('Instantané incompatible');
// Vérification avant création du dossier cible, avec le registre actuel issu
// d'une source indépendante du ZIP. Un registre inclus dans un ancien ZIP
// ne peut pas prouver l'absence de retraits plus récents.
const embeddedRegistry=restoreRegistryFromTables(tables,new Date().toISOString());
validateRestoreRegistry(embeddedRegistry);
let registry=embeddedRegistry;
if(registryPath){
 const rp=realpathSync(resolve(registryPath));
 if(rp===root||rp.startsWith(root+sep))throw Error('Le registre courant doit être conservé en dehors du dossier de sauvegarde.');
 const st=lstatSync(rp);if(!st.isFile()||st.size>20000000)throw Error('Registre RGPD invalide.');
 registry=JSON.parse(readFileSync(rp,'utf8'));validateRestoreRegistry(registry);
 console.log('Registre RGPD indépendant contrôlé. Rapprochement sélectif après vérification de l’intégrité du ZIP.');
}else console.warn('Restauration locale de test uniquement : aucun registre RGPD actuel fourni. Ne pas remettre cette instance en ligne.');
const keys=new Set();
for(const m of [...tables.media,...tables.media_copies]){const p='media/'+m.object_key,e=known.get(p);if(!/^(?:originals|optimized)\/[0-9a-f-]{36}$/.test(m.object_key)||keys.has(p)||!e||e.size!==m.size||e.sha256!==m.sha256||m.status==='uploading')throw Error('Média non restaurable : '+p);keys.add(p)}
const pdfIds=new Set(tables.media.filter(m=>m.mime==='application/pdf').map(m=>m.id));
if(snapshot.covers!==undefined&&!Array.isArray(snapshot.covers))throw Error('Inventaire des couvertures invalide');
for(const c of snapshot.covers||[]){const key=c?.key,p='media/'+key,e=known.get(p);if(!/^bulletin-cover-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.jpg$/.test(key)||!pdfIds.has(key.slice(15,-4))||keys.has(p)||!e||e.size!==c.size||!Number.isSafeInteger(c.size)||c.size<1||c.size>5*1024*1024)throw Error('Couverture non restaurable : '+p);keys.add(p)}
for(const p of known.keys())if(p.startsWith('media/')&&!keys.has(p))throw Error('Média non référencé : '+p);
// All source files, including excluded ones, have already passed the
// manifest and structural checks. Never copy excluded bytes into instance.
const coverHashes=Object.fromEntries((snapshot.covers||[]).map(c=>[c.key,known.get('media/'+c.key).sha256]));
const reconciliation=reconcileRestoreSnapshot(tables,registry,snapshot.covers||[],coverHashes);
tables=reconciliation.tables;
for(const item of reconciliation.report.excluded)keys.delete('media/'+item.key);
const report={...reconciliation.report,restoredAt:new Date().toISOString(),externalRegistry:!!registryPath,sourceUnchanged:true};
if(existsSync(target))throw Error('Le dossier cible existe déjà. Choisissez un nouveau dossier.');
const tmp=mkdtempSync(join(dirname(target),'.srm-restauration-'));let db;
try{
 mkdirSync(join(tmp,'media'),{mode:0o700});
 for(const p of keys){const dest=join(tmp,p);mkdirSync(dirname(dest),{recursive:true,mode:0o700});copyFileSync(file(p),dest,constants.COPYFILE_EXCL);chmodSync(dest,0o600)}
 const dbPath=join(tmp,'data.sqlite');db=new DatabaseSync(dbPath);chmodSync(dbPath,0o600);db.exec(readFileSync(file('schema.sql'),'utf8'));db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; DROP TRIGGER IF EXISTS history_insert; DROP TRIGGER IF EXISTS history_update;');
 for(const [table,cols] of Object.entries(columns)){const q=db.prepare('INSERT INTO '+table+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')');for(const row of tables[table]){if(!row||cols.some(k=>!Object.hasOwn(row,k)))throw Error('Ligne incomplète : '+table);q.run(...cols.map(k=>row[k]))}}
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Références invalides');
 for(const k of Object.keys(columns))if(db.prepare('SELECT count(*) AS n FROM '+k).get().n!==tables[k].length)throw Error('Comptage différent : '+k);
 db.exec('COMMIT;');db.exec(readFileSync(file('schema.sql'),'utf8'));if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Base SQLite invalide');db.close();db=null;
 writeFileSync(join(tmp,'rapport-restauration-rgpd.json'),JSON.stringify(report,null,2),{flag:'wx',mode:0o600});
 if(existsSync(target))throw Error('Le dossier cible existe déjà.');renameSync(tmp,target);
 console.log('Restauration vérifiée : '+target+'\n'+report.excluded.length+' objet(s) exclu(s), '+report.neutralized.length+' version(s) de contenu neutralisée(s). Voir rapport-restauration-rgpd.json.\nDémarrer en local avec le serveur à jour ; ne jamais republier directement le logiciel d’un ancien ZIP.');
}catch(e){try{db?.close()}catch{}rmSync(tmp,{recursive:true,force:true});throw e}
