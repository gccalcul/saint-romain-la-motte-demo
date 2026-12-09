import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

// The actual CLI restores an extracted synthetic archive, not municipal data.
// Vendor binaries are placeholders: this tests manifests, DB, files and
// selective recovery, not PDF/OCR decoding or ZIP generation/extraction.
const pilot=fileURLToPath(new URL('../pilot/',import.meta.url));
const sha=b=>createHash('sha256').update(b).digest('hex');
const stamp='2026-12-09T12:00:00Z';
const id=n=>n.repeat(8)+'-'+n.repeat(4)+'-4'+n.repeat(3)+'-8'+n.repeat(3)+'-'+n.repeat(12);
function fixture(){
 const root=mkdtempSync(join(tmpdir(),'srm-rgpd-cli-')),src=join(root,'source'),manifest=[];
 mkdirSync(src);
 function put(path,data){const bytes=Buffer.from(data);mkdirSync(dirname(join(src,path)),{recursive:true});writeFileSync(join(src,path),bytes);manifest.push({path,size:bytes.length,sha256:sha(bytes)});return bytes;}
 for(const [name,source] of [['schema.sql','schema.sql'],['worker.mjs','worker.mjs'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['site.html','site.html'],['gestion.html','gestion.html'],['vendor/pdfjs/pdf.min.mjs','vendor/pdfjs/pdf.min.mjs'],['vendor/pdfjs/pdf.worker.min.mjs','vendor/pdfjs/pdf.worker.min.mjs'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json']])put(name,readFileSync(join(pilot,source)));
 for(const name of ['tesseract.min.js','worker.min.js','tesseract-core-lstm.wasm.js','fra.traineddata.gz'])put('vendor/ocr/'+name,'Synthetic placeholder, not a runnable OCR asset');
 const confidential=id('a'),promoted=id('b'),clean=id('c'),copyId=id('d'),feedback=id('e');
 const media=(id,body)=>{const object_key='originals/'+id,bytes=put('media/'+object_key,body);return {id,owner_id:'test-admin',object_key,name:'fixture.pdf',mime:'application/pdf',size:bytes.length,sha256:sha(bytes),created_at:stamp,processing:'original'}};
 const a=media(confidential,'Synthetic confidential document'),b=media(promoted,'Synthetic original larger than its final copy'),c=media(clean,'Synthetic public document');
 const object_key='optimized/'+copyId,copy=put('media/'+object_key,'Synthetic final copy');
 const approved={media_id:promoted,object_key,size:copy.length,sha256:sha(copy),status:'approved',created_at:stamp,approved_at:stamp,approved_by:'test-admin'};
 const docs=[a,b,c].map(m=>({kind:'docs',item_id:m.id,revision:1,payload:JSON.stringify({id:m.id,title:'Fixture',kind:'Vie pratique',published:true,body:'Synthetic text',attachments:[{id:m.id,type:'pdf',sha256:m.sha256,size:m.size}]}),modified_at:stamp,actor:'test-admin'}));
 const tables={accounts:[{id:'test-admin',username:'test-admin',display_name:'Test',role:'admin',association_id:null,status:'active',salt:'fixture',password_hash:'fixture',iterations:100000,created_at:stamp}],documents:docs,revisions:docs.map(x=>({...x})),proposals:[],audit:[],metadata:[{key:'feedback:'+feedback,value:JSON.stringify({id:feedback,date:stamp,comment:'Synthetic withdrawn feedback'})}],media:[a,b,c],media_copies:[approved]};
 put('backup.json',JSON.stringify({format:'srm-backup-v1',tables,covers:[]}));
 writeFileSync(join(src,'manifest.json'),JSON.stringify({format:'srm-backup-v1',files:manifest}));
 const registry={format:'srm-restore-registry-v1',generatedAt:stamp,restrictedIds:[confidential],restrictedHashes:[a.sha256],retiredHashes:[b.sha256],promotions:[{id:promoted,originalHash:b.sha256,finalHash:approved.sha256,originalSize:b.size,finalSize:approved.size}],withdrawnFeedbackIds:[feedback]};
 const registryPath=join(root,'registry.json');writeFileSync(registryPath,JSON.stringify(registry));
 return {root,src,manifest,registryPath,a,b,c,approved,feedback,confidential,promoted,clean};
}
function run(f,target,args=[]){
 const env={...process.env};delete env.SRM_CURRENT_REGISTRY;delete env.SRM_REQUIRE_CURRENT_REGISTRY;
 return spawnSync(process.execPath,[join(pilot,'restore-backup.mjs'),target,'--backup-dir',f.src,...args],{env,encoding:'utf8',timeout:20000});
}
test('Real restore CLI: independently recorded restrictions, retired originals and withdrawn feedback stay excluded',()=>{
 const f=fixture(),target=join(f.root,'restored');
 try{
  const blocked=run(f,target,['--require-registry']);assert.notEqual(blocked.status,0);assert.equal(existsSync(target),false);
  const r=run(f,target,['--registry',f.registryPath,'--require-registry']);assert.equal(r.status,0,r.stderr+' '+r.stdout);
  const db=new DatabaseSync(join(target,'data.sqlite'),{readOnly:true});
  try{
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
   assert.equal(db.prepare('SELECT count(*) n FROM media').get().n,2);
   assert.equal(db.prepare('SELECT id FROM media WHERE id=?').get(f.confidential),undefined);
   const p=db.prepare('SELECT * FROM media WHERE id=?').get(f.promoted);assert.equal(p.object_key,f.approved.object_key);assert.equal(p.sha256,f.approved.sha256);
   assert.equal(db.prepare('SELECT count(*) n FROM media_copies').get().n,0);
   assert.equal(db.prepare('SELECT count(*) n FROM sessions').get().n,0);
   const doc=id=>JSON.parse(db.prepare('SELECT payload FROM documents WHERE item_id=?').get(id).payload);
   assert.equal(doc(f.confidential).published,false);assert.equal(doc(f.promoted).published,true);assert.equal(doc(f.clean).published,true);
   assert.equal(db.prepare('SELECT value FROM metadata WHERE key=?').get('feedback:'+f.feedback),undefined);
   assert.equal(JSON.parse(db.prepare('SELECT value FROM metadata WHERE key=?').get('rgpd:feedback-withdrawn:'+f.feedback).value).submittedDay,'2026-12-09');
  }finally{db.close();}
  for(const m of [f.a,f.b])assert.equal(existsSync(join(target,'media',m.object_key)),false);
  for(const m of [f.c,f.approved])assert.equal(sha(readFileSync(join(target,'media',m.object_key))),m.sha256);
  const report=JSON.parse(readFileSync(join(target,'rapport-restauration-rgpd.json'),'utf8'));
  assert.equal(report.sourceUnchanged,true);assert.equal(report.externalRegistry,true);assert.equal(report.recovered.length,1);assert.equal(report.neutralized.length,2);
  assert.notEqual(run(f,target,['--registry',f.registryPath,'--require-registry']).status,0);
  for(const m of f.manifest)assert.equal(sha(readFileSync(join(f.src,m.path))),m.sha256);
 }finally{rmSync(f.root,{recursive:true,force:true});}
});
test('Real restore CLI refuses tampered archive bytes before creating a target',()=>{
 const f=fixture(),target=join(f.root,'restored');
 try{
  writeFileSync(join(f.src,'media',f.c.object_key),'Corrupt fixture');
  const r=run(f,target,['--registry',f.registryPath,'--require-registry']);
  assert.notEqual(r.status,0);assert.match(r.stderr,/Intégrité non vérifiée/);assert.equal(existsSync(target),false);
 }finally{rmSync(f.root,{recursive:true,force:true});}
});
