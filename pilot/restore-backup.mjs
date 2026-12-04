// Restauration d'une sauvegarde SRM de confiance, extraite dans un dossier privé.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync,existsSync,mkdirSync,mkdtempSync,renameSync,rmSync,lstatSync,realpathSync,copyFileSync,chmodSync,constants} from 'node:fs';
import {resolve,dirname,join,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=realpathSync(dirname(fileURLToPath(import.meta.url))),target=resolve(process.argv[2]||'instance');
const sha=b=>createHash('sha256').update(b).digest('hex');
const safePath=p=>typeof p==='string'&&p.length<=180&&/^[a-zA-Z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
function file(p){if(!safePath(p))throw Error('Chemin interdit');const full=join(root,p),stat=lstatSync(full);if(!stat.isFile()||stat.isSymbolicLink()||!realpathSync(full).startsWith(root+sep))throw Error('Fichier invalide : '+p);return full}
const manifest=JSON.parse(readFileSync(file('manifest.json'),'utf8'));
if(manifest.format!=='srm-backup-v1'||!Array.isArray(manifest.files)||manifest.files.length>65534)throw Error('Manifeste incompatible');
const known=new Map();
for(const e of manifest.files){if(!safePath(e.path)||e.path==='manifest.json'||known.has(e.path)||!Number.isSafeInteger(e.size)||e.size<0||!/^[a-f0-9]{64}$/.test(e.sha256))throw Error('Entrée du manifeste invalide');const p=file(e.path);if(lstatSync(p).size!==e.size||sha(readFileSync(p))!==e.sha256)throw Error('Intégrité non vérifiée : '+e.path);known.set(e.path,e)}
const required=['backup.json','schema.sql','worker.mjs','server.mjs','restore.mjs','LISEZ-MOI.txt','site.html','gestion.html','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','vendor/ocr/tesseract.min.js','vendor/ocr/worker.min.js','vendor/ocr/tesseract-core-lstm.wasm.js','vendor/ocr/fra.traineddata.gz','vendor/ocr/manifest.json'];
if(required.some(p=>!known.has(p)))throw Error('Archive logicielle incomplète');
const snapshot=JSON.parse(readFileSync(file('backup.json'),'utf8')),tables=snapshot.tables;
const columns={accounts:['id','username','display_name','role','association_id','status','salt','password_hash','iterations','created_at'],documents:['kind','item_id','revision','payload','modified_at','actor'],revisions:['kind','item_id','revision','payload','modified_at','actor'],proposals:['id','author_id','kind','item_id','base_revision','payload','status','created_at','modified_at','reviewer_id','reason'],audit:['id','actor','action','target','created_at'],metadata:['key','value'],media:['id','owner_id','object_key','name','mime','size','sha256','created_at','processing'],media_copies:['media_id','object_key','size','sha256','status','created_at','approved_at','approved_by']};
if(snapshot.format!=='srm-backup-v1'||!tables||Object.keys(columns).some(k=>!Array.isArray(tables[k])))throw Error('Instantané incompatible');
if(tables.pdf_fulltext===undefined)tables.pdf_fulltext=[];if(!Array.isArray(tables.pdf_fulltext))throw Error('Index documentaire invalide');columns.pdf_fulltext=['id','media_id','sha256','author_id','text','text_sha256','pages','processed','bytes','created_at'];
const indexPaths=new Set();for(const x of tables.pdf_fulltext){const p='pdf-index/'+x.id+'.txt',e=known.get(p),m=tables.media.find(m=>m.id===x.media_id);if(!/^[a-f0-9-]{36}$/.test(x.id)||indexPaths.has(p)||!e||e.size!==x.bytes||e.sha256!==x.text_sha256||!m||m.sha256!==x.sha256||m.mime!=='application/pdf')throw Error('Index documentaire non restaurable : '+p);indexPaths.add(p)}for(const p of known.keys())if(p.startsWith('pdf-index/')&&!indexPaths.has(p))throw Error('Index non référencé : '+p);
const keys=new Set();
for(const m of [...tables.media,...tables.media_copies]){const p='media/'+m.object_key,e=known.get(p);if(!/^(?:originals|optimized)\/[0-9a-f-]{36}$/.test(m.object_key)||keys.has(p)||!e||e.size!==m.size||e.sha256!==m.sha256||m.status==='uploading')throw Error('Média non restaurable : '+p);keys.add(p)}
for(const p of known.keys())if(p.startsWith('media/')&&!keys.has(p))throw Error('Média non référencé : '+p);
if(existsSync(target))throw Error('Le dossier cible existe déjà. Choisissez un nouveau dossier.');
const tmp=mkdtempSync(join(dirname(target),'.srm-restauration-'));let db;
try{
 mkdirSync(join(tmp,'media'),{mode:0o700});
 for(const p of keys){const dest=join(tmp,p);mkdirSync(dirname(dest),{recursive:true,mode:0o700});copyFileSync(file(p),dest,constants.COPYFILE_EXCL);chmodSync(dest,0o600)}
 const dbPath=join(tmp,'data.sqlite');db=new DatabaseSync(dbPath);chmodSync(dbPath,0o600);db.exec(readFileSync(file('schema.sql'),'utf8'));db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE; DROP TRIGGER IF EXISTS history_insert; DROP TRIGGER IF EXISTS history_update;');
 for(const [table,cols] of Object.entries(columns)){const q=db.prepare('INSERT INTO '+table+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')');for(let row of tables[table]){if(table==='pdf_fulltext')row={...row,text:readFileSync(file('pdf-index/'+row.id+'.txt'),'utf8')};if(!row||cols.some(k=>!Object.hasOwn(row,k)))throw Error('Ligne incomplète : '+table);q.run(...cols.map(k=>row[k]))}}
 if(db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Références invalides');
 for(const k of Object.keys(columns))if(db.prepare('SELECT count(*) AS n FROM '+k).get().n!==tables[k].length)throw Error('Comptage différent : '+k);
 db.exec('COMMIT;');db.exec(readFileSync(file('schema.sql'),'utf8'));if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Base SQLite invalide');db.close();db=null;
 if(existsSync(target))throw Error('Le dossier cible existe déjà.');renameSync(tmp,target);
 console.log('Restauration vérifiée : '+target+'\nDémarrer : node server.mjs "'+target+'"');
}catch(e){try{db?.close()}catch{}rmSync(tmp,{recursive:true,force:true});throw e}
