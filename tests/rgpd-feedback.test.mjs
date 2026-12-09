import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {createWorker,reconcileRestoreSnapshot,restoreRegistryFromTables,assertRestoreRegistry,feedbackRetentionPreview} from '../pilot/worker.mjs';

// Real SQLite transactions and native WebCrypto via the public Worker handlers.
// No networking, no real feedback, no Cloudflare resources.
function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL)');
 const DB={prepare(statement){return {bind(...args){const q=sql.prepare(statement);return {first:async()=>q.get(...args)??null,all:async()=>({results:q.all(...args)}),run:async()=>({meta:{changes:Number(q.run(...args).changes)}})}}}},async batch(statements){sql.exec('BEGIN IMMEDIATE');try{const results=[];for(const x of statements)results.push(await x.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 const worker=createWorker({site:'',admin:''}),origin='https://test.invalid';
 const call=(path,data,from=origin)=>worker.fetch(new Request(origin+path,{method:'POST',headers:{Origin:from,'Content-Type':'application/json'},body:JSON.stringify(data)}),{DB});
 const raw=id=>{const r=sql.prepare('SELECT value FROM metadata WHERE key=?').get(id);return r?JSON.parse(r.value):null};
 const insert=(key,value)=>sql.prepare('INSERT INTO metadata VALUES(?,?)').run(key,JSON.stringify(value));
 return {sql,call,raw,insert,close:()=>sql.close()};
}
const form=()=>({submissionId:randomUUID(),withdrawSecret:randomBytes(32).toString('hex'),noticeVersion:'2026-12-09-v1',consent:true,ratings:{global:4},comment:'Avis de recette fictif'});
const marker=id=>'rgpd:feedback-withdrawn:'+id;
test('Native public feedback route: consent, retry, digest, withdrawal and no reinsertion',async()=>{
 const f=fixture(),b=form(),id=b.submissionId,key='feedback:'+id;
 try{
  assert.equal((await f.call('/api/feedback',{...b,consent:false})).status,400);
  assert.equal((await f.call('/api/feedback',{...b,noticeVersion:'old'})).status,400);
  assert.equal((await f.call('/api/feedback',b,'https://other.invalid')).status,403);
  const added=await f.call('/api/feedback',b);assert.equal(added.status,201);assert.equal((await added.json()).reference,id);
  const saved=f.raw(key);assert.equal(saved.withdrawHash,createHash('sha256').update('srm-feedback-withdraw-v1:'+id+':'+b.withdrawSecret).digest('hex'));
  assert.equal(Object.hasOwn(saved,'withdrawSecret'),false);
  assert.deepEqual(saved.consent,{accepted:true,version:b.noticeVersion});
  assert.equal((await f.call('/api/feedback',b)).status,200);
  assert.equal((await f.call('/api/feedback',{...b,comment:'Different'})).status,409);
  assert.equal((await f.call('/api/feedback/withdraw',{reference:id,withdrawSecret:randomBytes(32).toString('hex')})).status,404);
  assert.ok(f.raw(key));
  const removed=await f.call('/api/feedback/withdraw',{reference:id,withdrawSecret:b.withdrawSecret});assert.equal(removed.status,200);assert.deepEqual(await removed.json(),{ok:true,registrySynced:false});
  assert.equal(f.raw(key),null);assert.deepEqual(f.raw(marker(id)),{withdrawn:true,submittedDay:saved.date.slice(0,10)});
  assert.equal((await f.call('/api/feedback',b)).status,409);
 }finally{f.close()}
});
test('Daily quota counts already withdrawn submissions',async()=>{
 const f=fixture(),b=form(),day=new Date().toISOString().slice(0,10);
 try{
  for(let i=0;i<99;i++)f.insert(marker(randomUUID()),{withdrawn:true,submittedDay:day});
  const response=await f.call('/api/feedback',b);assert.equal(response.status,201);
  assert.equal((await f.call('/api/feedback/withdraw',{reference:b.submissionId,withdrawSecret:b.withdrawSecret})).status,200);
  assert.equal((await f.call('/api/feedback',form())).status,429);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM metadata WHERE key LIKE 'feedback:%'").get().n,0);
 }finally{f.close()}
});
test('Selective restore preserves the submission day without resurrecting withdrawn feedback',()=>{
 const b=form(),id=b.submissionId,date='2026-12-09T12:00:00Z',day=date.slice(0,10);
 const base={media:[],media_copies:[],documents:[],revisions:[],proposals:[],accounts:[],audit:[],metadata:[]};
 const old={...base,metadata:[{key:'feedback:'+id,value:JSON.stringify({id,date,comment:'Fictif'})}]};
 const reg=restoreRegistryFromTables({...base,metadata:[{key:marker(id),value:JSON.stringify({withdrawn:true,submittedDay:day})}]},date);
 assert.deepEqual(reg.withdrawnFeedbackIds,[id]);
 assert.throws(()=>assertRestoreRegistry(old,reg));
 const result=reconcileRestoreSnapshot(old,reg).tables;
 assert.equal(result.metadata.some(x=>x.key==='feedback:'+id),false);
 assert.deepEqual(JSON.parse(result.metadata.find(x=>x.key===marker(id)).value),{withdrawn:true,submittedDay:day});
 assert.equal(assertRestoreRegistry(result,reg),true);
 assert.deepEqual(reconcileRestoreSnapshot(result,reg).tables.metadata,result.metadata);
 const preview=feedbackRetentionPreview([{date},{date:'2026-01-01'},{date:'invalid'}],90,date);
 assert.deepEqual(preview,{simulation:true,days:90,due:1,unknown:1,retained:1});
});
