// Serveur de reprise local. Ne pas exposer directement sur Internet.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,existsSync,mkdirSync,writeFileSync,statSync,readdirSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createWorker} from './worker.mjs';
const root=dirname(fileURLToPath(import.meta.url)),instance=resolve(process.argv[2]||'instance'),dbPath=join(instance,'data.sqlite');
if(!existsSync(dbPath))throw Error('Restaurez d’abord la sauvegarde avec restore.mjs.');
if(!process.env.PILOT_PASSWORD||process.env.PILOT_PASSWORD.length<20)throw Error('Définir PILOT_PASSWORD (20 caractères minimum, nouveau secret).');
const sqlite=new DatabaseSync(dbPath);sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
class Statement{constructor(sql,params=[]){this.sql=sql;this.params=params}bind(...params){return new Statement(this.sql,params)}async first(){return sqlite.prepare(this.sql).get(...this.params)||null}async all(){return {results:sqlite.prepare(this.sql).all(...this.params)}}async run(){return {meta:{changes:Number(sqlite.prepare(this.sql).run(...this.params).changes)}}}}
const DB={prepare(sql){return new Statement(sql)},async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{const results=[];for(const stmt of statements)results.push(/^\s*SELECT\b/i.test(stmt.sql)?await stmt.all():await stmt.run());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
const mediaDir=join(instance,'media');
function mediaPath(key){if(!/^(?:(?:originals|optimized)\/[0-9a-f-]{36}|bulletin-cover-[0-9a-f-]{36}\.jpg)$/.test(key))throw Error('Clé média invalide');return join(mediaDir,key)}
const MEDIA={async list({prefix}){if(prefix!=='bulletin-cover-')throw Error('Préfixe non autorisé');return {objects:existsSync(mediaDir)?readdirSync(mediaDir).filter(k=>/^bulletin-cover-[0-9a-f-]{36}\.jpg$/.test(k)).map(key=>({key,size:statSync(mediaPath(key)).size,etag:'local-'+statSync(mediaPath(key)).mtimeMs})):[],truncated:false}},async put(key,data){const p=mediaPath(key);mkdirSync(dirname(p),{recursive:true,mode:0o700});writeFileSync(p,data,{flag:'wx',mode:0o600})},async get(key){const p=mediaPath(key);return existsSync(p)?{body:readFileSync(p),size:statSync(p).size,etag:'local-'+statSync(p).mtimeMs}:null},async head(key){const p=mediaPath(key);return existsSync(p)?{size:statSync(p).size}:null}};
const txt=p=>readFileSync(join(root,p),'utf8'),asset=p=>readFileSync(join(root,p));
const backupFiles=Object.fromEntries(['worker.mjs','schema.sql','server.mjs','restore.mjs','LISEZ-MOI.txt','vendor/ocr/manifest.json',...['PROMPTS-TRANSFERT.txt','OUVRIR-LE-SITE.cmd','setup-windows.ps1'].filter(p=>existsSync(join(root,p)))].map(p=>[p,txt(p)]));
const worker=createWorker({site:txt('site.html'),admin:txt('gestion.html'),pdfVendor:name=>asset('vendor/pdfjs/'+name),ocrVendor:name=>asset('vendor/ocr/'+name),backupFiles});
const port=Number(process.env.PORT||8787);if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT invalide');
const server=createServer(async(req,res)=>{try{if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host||'')){res.writeHead(400);res.end('Invalid Host');return}const request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})});const result=await worker.fetch(request,{DB,MEDIA,PILOT_PASSWORD:process.env.PILOT_PASSWORD});res.writeHead(result.status,Object.fromEntries(result.headers));if(req.method==='HEAD'||!result.body)res.end();else Readable.fromWeb(result.body).on('error',()=>res.destroy()).pipe(res)}catch{if(!res.headersSent)res.writeHead(500);res.end('Erreur locale.')}});
server.listen(port,'127.0.0.1',()=>console.log('Site local : http://localhost:'+port+'/gestion'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{sqlite.close();process.exit(0)}));
