import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createWorker} from '../pilot/worker.mjs';
const read=p=>readFileSync(new URL('../pilot/'+p,import.meta.url),'utf8');
const site=read('site.html'),admin=read('gestion.html'),worker=read('worker.mjs');
function sessionLogic(src){const code=src.slice(src.indexOf('function sessionOrg('),src.indexOf('function sessionHref('));return new Function(code+';return {sessionKey,sessionDate,sessionValidDate}');}
test('regroupement identique public / administration, date explicite prioritaire',()=>{
 for(const src of [site,admin]){
  const {sessionKey}=sessionLogic(src)();
  assert.equal(sessionKey({kind:'Conseil municipal',date:'2026-04-07'}),'cm|2026-04-07');
  assert.equal(sessionKey({kind:'CCAS',title:'Convocation séance du 8 avril 2024',date:'2024-04-02'}),'ccas|2024-04-08');
  assert.equal(sessionKey({kind:'Délibérations',title:'DCM 07042026 - 1',date:'2026-04-07',sessionDate:'2026-05-01'}),'cm|2026-05-01');
  assert.equal(sessionKey({kind:'Autre',date:'2026-04-07',sessionDate:'2026-05-01'}),'');
 }
});
function fixture(user=null,doc=true){return {prepare(sql){return {bind(){return {async first(){if(sql.includes('FROM sessions s JOIN accounts'))return user;if(sql.includes('FROM documents WHERE kind=? AND item_id=?'))return doc?{payload:JSON.stringify({published:true})}:null;throw Error('SQL inattendu')}}}}}}}
const app=createWorker({});
const cookie='__Host-srm_session='+'a'.repeat(64);
async function access(user,k,id,hasCookie=true,doc=true){
 const req=new Request('https://test.example/api/editor-access?kind='+encodeURIComponent(k)+'&id='+encodeURIComponent(id),{headers:hasCookie?{Cookie:cookie}:{}});
 const res=await app.fetch(req,{DB:fixture(user,doc)});
 assert.equal(res.status,200);assert.equal(res.headers.get('Cache-Control'),'private, no-store');assert.equal(res.headers.get('Vary'),'Cookie');assert.equal(res.headers.get('WWW-Authenticate'),null);
 const value=await res.json();assert.deepEqual(Object.keys(value),['canEdit']);return value.canEdit;
}
test('raccourci : droit individuel actif et cible contrôlée, jamais pour un anonyme',async()=>{
 const adminUser={role:'admin'},team={role:'team'},asso={role:'association',association_id:'a-1'};
 assert.equal(await access(adminUser,'pages','seances',false),false);
 assert.equal(await access(null,'pages','seances'),false);
 assert.equal(await access(team,'pages','seances'),false);
 assert.equal(await access(asso,'pages','seances'),false);
 assert.equal(await access(adminUser,'pages','seances'),true);
 assert.equal(await access(adminUser,'pages','seance-cm-2026-04-07'),true);
 assert.equal(await access(adminUser,'pages','seance-cm-2026-02-31'),false);
 assert.equal(await access(adminUser,'pages','inconnue'),false);
 assert.equal(await access(adminUser,'settings','home'),true);
 assert.equal(await access(asso,'assos','a-1'),true);
 assert.equal(await access(asso,'assos','a-2'),false);
 assert.equal(await access(asso,'assos','a-1',true,false),false);
 assert.equal(await access(team,'docs','x'),false);
 assert.equal(await access(adminUser,'docs','x'),true);
});
test('les quatre scripts embarqués compilent ; droits du serveur conservés',()=>{
 for(const src of [site,admin])for(const m of src.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if(!/\bsrc\s*=/.test(m[1]))assert.doesNotThrow(()=>new Function(m[2]));}
 assert.ok(worker.includes("if(!allowed(user,k,id,!!old))fail(403"));
 assert.ok(worker.includes("if(p==='/api/review'){\n  admin(user)".replace('\n','\n')));
});
