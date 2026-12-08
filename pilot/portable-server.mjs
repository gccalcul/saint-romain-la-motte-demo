// Exécution locale indépendante de Cloudflare, Node.js >= 22.13.
// Ne pas exposer directement sur Internet : serveur de reprise / test en boucle locale.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, existsSync, mkdirSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { createWorker } from './worker.mjs';

const schema=readFileSync(new URL('./schema.sql',import.meta.url),'utf8');
const demo=readFileSync(new URL('../public/demo-site.html',import.meta.url),'utf8');
const admin=readFileSync(new URL('./gestion.html',import.meta.url),'utf8');
const site=readFileSync(new URL('./site.html',import.meta.url),'utf8');
const file=process.env.SRM_DB||'srm-pilote.sqlite';
const fresh=!existsSync(file);
if(!process.env.PILOT_PASSWORD||process.env.PILOT_PASSWORD.length<20)throw Error('Configurer PILOT_PASSWORD (20 caractères ou plus).');
const sqlite=new DatabaseSync(file);
sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
sqlite.exec(schema);
if(fresh){
 const a=demo.indexOf('const SEED=')+11,b=demo.indexOf(';\n',a),seed=JSON.parse(demo.slice(a,b));
 const insert=sqlite.prepare('INSERT INTO documents(kind,item_id,revision,payload,modified_at,actor) VALUES(?,?,1,?,?,?)');
 const add=(k,id,p)=>insert.run(k,id,JSON.stringify(p),new Date().toISOString(),'migration-local-v1.8');
 sqlite.exec('BEGIN IMMEDIATE');
 try{for(const [id,p] of Object.entries(seed.pages))add('pages',id,p);for(const k of ['news','events','docs','assos'])for(const x of seed[k])add(k,x.id,x);add('settings','main',seed.settings);add('alert','main',seed.alert);sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}
}
// Minimal implementation of the D1-compatible interface used by the application.
class Statement{
 constructor(sql,params=[]){this.sql=sql;this.params=params}
 bind(...params){return new Statement(this.sql,params)}
 async first(){return sqlite.prepare(this.sql).get(...this.params)||null}
 async all(){return {results:sqlite.prepare(this.sql).all(...this.params)}}
 async run(){const result=sqlite.prepare(this.sql).run(...this.params);return {meta:{changes:Number(result.changes)}}}
}
const DB={prepare(sql){return new Statement(sql)},async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{let result=[];for(const stmt of statements)result.push(/^\s*SELECT\b/i.test(stmt.sql)?await stmt.all():await stmt.run());sqlite.exec('COMMIT');return result}catch(e){sqlite.exec('ROLLBACK');throw e}}};
// R2-compatible filesystem adapter; original objects are never overwritten.
const mediaDir=resolve(process.env.SRM_MEDIA||'srm-pilote-media');mkdirSync(mediaDir,{recursive:true});
function mediaPath(key){if(!/^(?:(?:originals|optimized)\/[0-9a-f-]{36}|bulletin-cover-[0-9a-f-]{36}\.jpg)$/.test(key))throw Error('Clé média invalide');return resolve(mediaDir,key)}
const MEDIA={async list({prefix}){if(prefix!=='bulletin-cover-')throw Error('Préfixe non autorisé');return {objects:existsSync(mediaDir)?readdirSync(mediaDir).filter(k=>/^bulletin-cover-[0-9a-f-]{36}\.jpg$/.test(k)).map(key=>({key,size:statSync(mediaPath(key)).size,etag:'local-'+statSync(mediaPath(key)).mtimeMs})):[],truncated:false}},async put(key,data){mkdirSync(resolve(mediaDir,key.split('/')[0]),{recursive:true});writeFileSync(mediaPath(key),data,{flag:'wx',mode:0o600})},async get(key){const path=mediaPath(key);if(!existsSync(path))return null;return {body:readFileSync(path),size:statSync(path).size,etag:'local-'+statSync(path).mtimeMs}},async head(key){const path=mediaPath(key);return existsSync(path)?{size:statSync(path).size}:null}};
const backupFiles=Object.fromEntries([['worker.mjs','worker.mjs'],['schema.sql','schema.sql'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json'],['PROMPTS-TRANSFERT.txt','PROMPTS-TRANSFERT.txt'],['OUVRIR-LE-SITE.cmd','OUVRIR-LE-SITE.cmd'],['setup-windows.ps1','setup-windows.ps1']].map(([k,p])=>[k,readFileSync(new URL('./'+p,import.meta.url),'utf8')]));
const worker=createWorker({site,admin,backupFiles,pdfVendor:name=>readFileSync(new URL('./vendor/pdfjs/'+name,import.meta.url)),ocrVendor:name=>{const file=new URL('./vendor/ocr/'+name,import.meta.url);return existsSync(file)?readFileSync(file):null}});
const port=Number(process.env.PORT||8787);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT invalide');
const origin='http://localhost:'+port;
const server=createServer(async(req,res)=>{
 try{
 if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host||'')){res.writeHead(400);res.end('Invalid Host');return}
 const requestUrl='http://'+req.headers.host+req.url;
 const request=new Request(requestUrl,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})});
 const result=await worker.fetch(request,{DB,MEDIA,PILOT_PASSWORD:process.env.PILOT_PASSWORD});
 res.writeHead(result.status,Object.fromEntries(result.headers));
 if(req.method==='HEAD'||!result.body)res.end();else Readable.fromWeb(result.body).pipe(res);
 }catch{if(!res.headersSent)res.writeHead(500);res.end('Erreur locale.')}
});
server.listen(port,'127.0.0.1',()=>console.log('Pilote local : '+origin+'/gestion'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{sqlite.close();process.exit(0)}));
