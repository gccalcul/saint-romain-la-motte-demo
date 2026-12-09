import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createBackupSource,verifiedEntries,runBackup} from '../pilot/backup-automation.mjs';
import {createWorker} from '../pilot/worker.mjs';

const token='a'.repeat(64),origin='https://test.invalid';
const tables=['accounts','documents','revisions','proposals','audit','metadata','media','media_copies'];
const sha=b=>createHash('sha256').update(b).digest('hex');
const software=['schema.sql','worker.mjs','server.mjs','restore.mjs','LISEZ-MOI.txt','site.html','gestion.html','vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.worker.min.mjs','vendor/ocr/tesseract.min.js','vendor/ocr/worker.min.js','vendor/ocr/tesseract-core-lstm.wasm.js','vendor/ocr/fra.traineddata.gz','vendor/ocr/manifest.json'];
const reg={format:'srm-restore-registry-v1',generatedAt:'2026-12-09T12:00:00Z',restrictedIds:[],restrictedHashes:[],retiredHashes:[]};
function fixture(){
 const files=new Map(software.map(p=>[p,Buffer.from('fixture: '+p)]));
 const catalog={format:'srm-backup-v1',tables,software:[...files].map(([path,b])=>({path,size:b.length,sha256:sha(b)})),covers:[]};
 return {catalog,files,source:{catalog:async()=>structuredClone(catalog),page:async()=>({rows:[]}),asset:async p=>files.get(p),registry:async()=>structuredClone(reg)}};
}
async function collect(source){const state={},files=[];for await(const e of verifiedEntries(source,state))files.push(e.name);return {state,files};}
test('Portable producer rejects changed tables, bytes, registry and incomplete inventory',async()=>{
 const f=fixture(),ok=await collect(f.source);assert.equal(ok.files.length,15);assert.equal(ok.state.files,15);
 const altered=fixture();altered.files.set('worker.mjs',Buffer.from('changed'));await assert.rejects(collect(altered.source),/Intégrité/);
 let n=0;await assert.rejects(collect({...f.source,page:async()=>({rows:++n>8?[{changed:true}]:[]})}),/changé/);
 let r=0;await assert.rejects(collect({...f.source,registry:async()=>({...reg,withdrawnFeedbackIds:++r>1?['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']:[]})}),/registre a changé/);
 const missing=fixture();missing.catalog.software.pop();await assert.rejects(collect(missing.source),/incomplet/);
});
test('Backup bearer scope is HTTPS, GET-only, disabled by default and cannot change policy',async()=>{
 const worker=createWorker({site:'',admin:''});const env={BACKUP_READ_TOKEN:token,DB:{}};
 const call=(path,{secret=token,method='GET',base=origin,bindings=env}={})=>worker.fetch(new Request(base+path,{method,headers:{Authorization:'Bearer '+secret}}),bindings);
 assert.equal((await call('/api/backup/policy')).status,403);
 assert.equal((await call('/api/backup/catalog',{method:'POST'})).status,403);
 assert.equal((await call('/api/backup/catalog',{base:'http://test.invalid'})).status,403);
 assert.equal((await call('/api/backup/catalog',{secret:'b'.repeat(64)})).status,403);
 assert.equal((await call('/api/backup/catalog',{bindings:{DB:{}}})).status,403);
 assert.equal((await call('/api/backup/catalog',{bindings:{BACKUP_READ_TOKEN:token}})).status,503);
 assert.equal((await call('/api/backup/catalog')).status,503); // auth accepted, assets unavailable
 assert.equal((await call('/api/status')).status,503); // bearer does not bypass shared gate elsewhere
 assert.throws(()=>createBackupSource('http://test.invalid',token),/HTTPS/);
 assert.throws(()=>createBackupSource(origin,'short'),/secret/);
 const fake=createBackupSource(origin,token,async(url,options)=>{assert.equal(url.origin,origin);assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer '+token);return new Response(JSON.stringify(fixture().catalog))});
 assert.equal((await fake.catalog()).format,'srm-backup-v1');
});
test('Real age encryption, ZIP validation, registry separation and failed backup cleanup',async()=>{
 const root=mkdtempSync(join(tmpdir(),'srm-age-')),backupDir=join(root,'backup'),registryDir=join(root,'registry'),key=join(root,'key.txt');mkdirSync(backupDir);mkdirSync(registryDir);
 try{
  const k=spawnSync('age-keygen',['-o',key],{encoding:'utf8'});assert.equal(k.status,0,k.stderr);
  const recipient=readFileSync(key,'utf8').match(/public key: (age1[0-9a-z]+)/)[1];
  const f=fixture(),result=await runBackup({source:f.source,backupDir,registryDir,recipient});assert.equal(result.ok,true);assert.equal(result.restoreVerified,false);
  assert.equal(readdirSync(backupDir).length,1);assert.equal(readdirSync(registryDir).length,1);
  const clear=join(root,'verified.zip'),decrypted=spawnSync('age',['-d','-i',key,'-o',clear,result.archive],{encoding:'utf8'});assert.equal(decrypted.status,0,decrypted.stderr);
  const check=spawnSync('unzip',['-t',clear],{encoding:'utf8'});assert.equal(check.status,0,check.stdout);
  const manifest=spawnSync('unzip',['-p',clear,'manifest.json'],{encoding:'utf8'});assert.equal(manifest.status,0);assert.equal(JSON.parse(manifest.stdout).files.length,15);
  const decryptedRegistry=spawnSync('age',['-d','-i',key,result.registry],{encoding:'utf8'});assert.equal(decryptedRegistry.status,0);assert.deepEqual(JSON.parse(decryptedRegistry.stdout),reg);
  f.files.set('worker.mjs',Buffer.from('changed'));await assert.rejects(runBackup({source:f.source,backupDir,registryDir,recipient}));assert.equal(readdirSync(backupDir).length,1);assert.equal(readdirSync(registryDir).length,1);
 }finally{rmSync(root,{recursive:true,force:true});}
});
