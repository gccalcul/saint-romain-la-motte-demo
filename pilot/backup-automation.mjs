// Portable backup producer. Node >=22, age CLI (https://age-encryption.org/).
// Only read-only HTTPS export capability; no administrative login, no write API.
// Configure outside Git, on an independent trusted backup host.
import {createHash,randomUUID} from 'node:crypto';
import {createWriteStream,existsSync,mkdirSync,linkSync,unlinkSync,statSync,openSync,fsyncSync,closeSync,readFileSync,realpathSync} from 'node:fs';
import {resolve,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {backupZip,validateRestoreRegistry,mergeRestoreRegistries} from './worker.mjs';
import {signRegistryCheckpoint} from './registry-checkpoint.mjs';

const TABLES=['accounts','documents','revisions','proposals','audit','metadata','media','media_copies'];
const hash=(algorithm,b)=>createHash(algorithm).update(b).digest('hex');
const hashOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const safePath=p=>typeof p==='string'&&p.length<=180&&/^[a-zA-Z0-9._/-]+$/.test(p)&&p.split('/').every(x=>x&&x!=='.'&&x!=='..');
const bytes=v=>Buffer.from(JSON.stringify(v));
const MAX_FILE=40*1024*1024,MAX_TABLE_BYTES=32*1024*1024,MAX_ROWS=200000;
export function createBackupSource(origin,token,fetcher=fetch){
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash||!/^[a-f0-9]{64}$/.test(token||''))throw Error('Source HTTPS et secret de lecture requis.');
 async function read(path,params={},limit=MAX_FILE){
  const u=new URL('/api/backup/'+path,url);for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
  const r=await fetcher(u,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(60000)});
  if(!r.ok||!r.body)throw Error('Lecture sauvegarde refusée : '+path+' ('+r.status+').');
  const chunks=[];let size=0;for await(const chunk of r.body){size+=chunk.byteLength;if(size>limit)throw Error('Ressource de sauvegarde trop volumineuse.');chunks.push(chunk);}
  return Buffer.concat(chunks,size);
 }
 const json=async(path,params,limit)=>JSON.parse((await read(path,params,limit)).toString('utf8'));
 return {catalog:()=>json('catalog',{},4*1024*1024),page:(table,offset)=>json('page',{table,offset}),asset:(path,etag)=>read('asset',{path,...(etag?{etag}:{})}),registry:()=>json('registry',{},20*1024*1024)};
}
function validateCatalog(c){
 if(c?.format!=='srm-backup-v1'||JSON.stringify(c.tables)!==JSON.stringify(TABLES)||!Array.isArray(c.software)||!Array.isArray(c.covers)||c.software.length>100||c.covers.length>10000)throw Error('Catalogue invalide.');
 const seen=new Set();for(const f of c.software){
  if(!safePath(f.path)||f.path.startsWith('media/')||['backup.json','manifest.json'].includes(f.path)||seen.has(f.path)||!(hashOk(f.sha256)||/^[a-f0-9]{40}$/.test(f.git||''))||f.size!==undefined&&(!Number.isSafeInteger(f.size)||f.size<0||f.size>MAX_FILE))throw Error('Inventaire logiciel invalide.');
  seen.add(f.path);
 }
 const required=['schema.sql','worker.mjs','server.mjs','restore.mjs','LISEZ-MOI.txt','site.html','gestion.html','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','vendor/ocr/tesseract.min.js','vendor/ocr/worker.min.js','vendor/ocr/tesseract-core-lstm.wasm.js','vendor/ocr/fra.traineddata.gz','vendor/ocr/manifest.json'];
 if(required.some(p=>!seen.has(p)))throw Error('Logiciel de restauration incomplet.');
 for(const c1 of c.covers)if(!/^bulletin-cover-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$/.test(c1.key)||seen.has(c1.key)||!Number.isSafeInteger(c1.size)||c1.size<1||c1.size>5*1024*1024||typeof c1.etag!=='string'||!c1.etag)throw Error('Couverture invalide.');else seen.add(c1.key);
 return c;
}
async function scanTables(source){
 const tables={};let total=0,size=0;
 for(const table of TABLES){
  const rows=[];for(let offset=0;;offset+=20){const page=await source.page(table,offset);
   if(!Array.isArray(page?.rows)||page.rows.length>20)throw Error('Page de sauvegarde invalide.');
   total+=page.rows.length;size+=bytes(page.rows).length;if(total>MAX_ROWS||size>MAX_TABLE_BYTES)throw Error('Limite d’export dépassée.');
   rows.push(...page.rows);if(page.rows.length<20)break;
  }tables[table]=rows;
 }
 if(tables.media_copies.some(c=>c.status==='uploading'))throw Error('Une copie est en cours de dépôt.');
 return tables;
}
function mediaEntries(tables,covers){
 const files=[],seen=new Set();
 for(const m of [...tables.media,...tables.media_copies]){
  const path='media/'+m.object_key;if(!/^media\/(?:originals|optimized)\/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(path)||seen.has(path)||!Number.isSafeInteger(m.size)||m.size<1||m.size>MAX_FILE||!hashOk(m.sha256))throw Error('Inventaire média invalide.');
  seen.add(path);files.push({path,size:m.size,sha256:m.sha256});
 }
 const pdfIds=new Set(tables.media.filter(m=>m.mime==='application/pdf').map(m=>m.id));
 for(const c of covers){if(!pdfIds.has(c.key.slice(15,-4)))throw Error('Couverture sans PDF référencé.');files.push({path:'media/'+c.key,size:c.size,etag:c.etag});}
 return files;
}
function verifyFile(f,b){
 if(!(b instanceof Uint8Array)||b.length>MAX_FILE||f.size!==undefined&&b.length!==f.size||f.sha256&&hash('sha256',b)!==f.sha256||f.git&&createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')!==f.git)throw Error('Intégrité de ressource non vérifiée : '+f.path);
}
// ZIP streams directly into age; no clear-text file written by the producer.
// Second catalogue/table/registry reads happen before the ZIP is finalized.
export async function* verifiedEntries(source,state){
 const catalog=validateCatalog(await source.catalog()),tables=await scanTables(source),reg=await source.registry();validateRestoreRegistry(reg);
 const snapshot={format:'srm-backup-v1',exportedAt:new Date().toISOString(),tables,covers:catalog.covers};
 const data=bytes(snapshot);if(data.length>MAX_TABLE_BYTES)throw Error('Instantané trop volumineux.');
 const files=[...catalog.software,...mediaEntries(tables,catalog.covers)];
 yield {name:'backup.json',data};
 for(const f of files){const b=await source.asset(f.path,f.etag);verifyFile(f,b);yield {name:f.path,data:b};}
 // A changing source is a failed backup, not a successful stale/partial backup.
 const later=validateCatalog(await source.catalog()),laterTables=await scanTables(source),laterReg=await source.registry();validateRestoreRegistry(laterReg);
 if(JSON.stringify(catalog)!==JSON.stringify(later)||hash('sha256',bytes(tables))!==hash('sha256',bytes(laterTables)))throw Error('Le site a changé pendant la sauvegarde ; recommencer en période calme.');
 const canonical=r=>mergeRestoreRegistries([r],'1970-01-01T00:00:00.000Z');
 if(JSON.stringify(canonical(reg))!==JSON.stringify(canonical(laterReg)))throw Error('Le registre a changé pendant la sauvegarde.');
 state.registry=laterReg;state.files=files.length+1;state.snapshotAt=snapshot.exportedAt;
}
// Use a well-known external encryption implementation, not a custom format.
// Only the public age recipient is needed for writing. Private key stays offline.
export async function encryptStream(iterable,target,recipient,{age='age'}={}){
 if(!/^age1[0-9a-z]{58}$/.test(recipient||''))throw Error('Destinataire age X25519 requis.');
 const tmp=target+'.partial-'+randomUUID();if(existsSync(target))throw Error('Destination déjà existante.');
 const env={...process.env};delete env.SRM_BACKUP_READ_TOKEN;
 const child=spawn(age,['-r',recipient],{stdio:['pipe','pipe','pipe'],env});
 child.stderr.resume();
 const exit=new Promise((res,rej)=>{child.once('error',rej);child.once('close',code=>code===0?res():rej(Error('Chiffrement age échoué (code '+code+').')));});
 const tasks=[pipeline(Readable.from(iterable),child.stdin),pipeline(child.stdout,createWriteStream(tmp,{flags:'wx',mode:0o600})),exit];
 try{
  await Promise.all(tasks);
  if(statSync(tmp).size<32)throw Error('Archive chiffrée vide.');
  const fd=openSync(tmp,'r');try{fsyncSync(fd)}finally{closeSync(fd);}
  linkSync(tmp,target);unlinkSync(tmp);
 }catch(e){child.kill();await Promise.allSettled(tasks);try{unlinkSync(tmp)}catch{}throw e;}
}
export async function runBackup({source,backupDir,registryDir,recipient,signingKey,age='age'}){
 if(!signingKey)throw Error('Clé de signature du registre requise.');
 const out=realpathSync(backupDir),regOut=realpathSync(registryDir);
 if(out===regOut||out.startsWith(regOut+sep)||regOut.startsWith(out+sep))throw Error('Le registre doit être séparé du cycle des sauvegardes.');
 for(const dir of [out,regOut]){if(!statSync(dir).isDirectory())throw Error('Créer et sécuriser les destinations avant exécution.');}
 const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID(),state={};
 const archive=join(out,'srm-'+id+'.zip.age'),registry=join(regOut,'srm-registre-'+id+'.json.age');
 // The source is re-read even when the previous run succeeded.
 await encryptStream(backupZip(verifiedEntries(source,state)),archive,recipient,{age});
 try{await encryptStream([bytes(signRegistryCheckpoint(state.registry,signingKey))],registry,recipient,{age});}
 catch(e){try{unlinkSync(archive)}catch{}throw Error('Registre indépendant non exporté : sauvegarde non validée.');}
 return {ok:true,id,archive,registry,files:state.files,snapshotAt:state.snapshotAt,restoreVerified:false};
}
async function main(){
 const config=process.argv[2];if(!config)throw Error('Usage : node pilot/backup-automation.mjs /chemin/prive/config.json');
 const c=JSON.parse(readFileSync(config,'utf8'));
 const token=process.env.SRM_BACKUP_READ_TOKEN;
 const result=await runBackup({...c,signingKey:readFileSync(c.signingKeyPath),source:createBackupSource(c.origin,token)});
 // No token, content, archive password or document paths in logs.
 console.log(JSON.stringify({ok:true,id:result.id,files:result.files,snapshotAt:result.snapshotAt,restoreVerified:false}));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
