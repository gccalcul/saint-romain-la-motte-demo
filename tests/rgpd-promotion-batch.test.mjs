import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {buildPromotionBatch,promotionCleanupPlan,runPromotionCleanupSteps} from '../pilot/worker.mjs';
const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',finalId='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',copyId='cccccccc-cccc-4ccc-8ccc-cccccccccccc',auditId='dddddddd-dddd-4ddd-8ddd-dddddddddddd',at='2026-12-09T12:00:00Z';
const p={id,originalKey:'originals/'+id,finalKey:'originals/'+finalId,copyKey:'optimized/'+copyId,originalHash:'a'.repeat(64),finalHash:'b'.repeat(64),originalSize:1000,finalSize:500,actor:'admin',auditId,at,approvedAt:at,approvedBy:'admin',rules:[{key:'rgpd:retention-rule:'+JSON.stringify(['docs','Vie pratique']),value:JSON.stringify({mode:'web-redundant',reference:'Procédure validée'})}]};
function setup(){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('../pilot/schema.sql',import.meta.url),'utf8'));
 db.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?)').run('admin','admin','Test','admin',null,'active','salt','hash',1,at);
 db.prepare('INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?)').run(id,'admin',p.originalKey,'test.pdf','application/pdf',p.originalSize,p.originalHash,at,'original');
 db.prepare('INSERT INTO media_copies VALUES(?,?,?,?,?,?,?,?)').run(id,p.copyKey,p.finalSize,p.finalHash,'approved',at,at,'admin');
 db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)').run('docs','test',1,JSON.stringify({kind:'Vie pratique',published:true,attachments:[{id}]}),at,'admin');
 db.prepare('INSERT INTO metadata VALUES(?,?)').run(p.rules[0].key,p.rules[0].value);return db;
}
function batch(db){
 const {journal,statements}=buildPromotionBatch(p);db.exec('BEGIN IMMEDIATE');
 try{for(const x of statements)db.prepare(x.sql).run(...x.args);db.exec('COMMIT');return journal;}catch(e){db.exec('ROLLBACK');throw e}
}
test('Atomic promotion persists the verified reference and journal without changing document payloads',()=>{
 const db=setup();try{
 const before=db.prepare('SELECT payload FROM documents').get().payload,j=batch(db),m=db.prepare('SELECT * FROM media WHERE id=?').get(id);
 assert.equal(m.object_key,p.finalKey);assert.equal(m.sha256,p.finalHash);assert.equal(db.prepare('SELECT count(*) n FROM media_copies').get().n,0);
 assert.equal(db.prepare('SELECT payload FROM documents').get().payload,before);
 assert.equal(JSON.parse(db.prepare('SELECT value FROM metadata WHERE key=?').get('rgpd:promotion:'+id).value).phase,'promoted-pending-object-cleanup');
 assert.equal(db.prepare('SELECT count(*) n FROM audit').get().n,1);
 assert.deepEqual(promotionCleanupPlan(m,j,new Set([p.originalHash]),new Set([p.finalKey])),{ready:true,keys:[p.originalKey,p.copyKey],finalKey:p.finalKey});
 assert.equal(promotionCleanupPlan(m,j,new Set([p.originalHash]),new Set([p.originalKey])).ready,false);
 assert.throws(()=>batch(db));assert.equal(db.prepare('SELECT count(*) n FROM audit').get().n,1);
 }finally{db.close()}
});
test('Stale copy, changed rule, restriction or audit conflict roll back every statement',()=>{
 for(const change of [
 db=>db.prepare("UPDATE media_copies SET status='pending'").run(),
 db=>db.prepare('UPDATE metadata SET value=? WHERE key=?').run('{"mode":"preserve"}',p.rules[0].key),
 db=>db.prepare('INSERT INTO metadata VALUES(?,?)').run('rgpd:private-media:'+id,'{}'),
 db=>db.prepare('INSERT INTO audit VALUES(?,?,?,?,?)').run(auditId,'admin','other',id,at),
 db=>db.prepare('INSERT INTO proposals VALUES(?,?,?,?,?,?,?,?,?,?,?)').run('draft','admin','docs','test',1,JSON.stringify({kind:'Vie pratique',attachments:[{id}]}),'draft',at,at,null,null)
 ]){
 const db=setup();try{change(db);assert.throws(()=>batch(db));assert.equal(db.prepare('SELECT sha256 FROM media').get().sha256,p.originalHash);assert.equal(db.prepare('SELECT count(*) n FROM media_copies').get().n,1);assert.equal(db.prepare('SELECT value FROM metadata WHERE key=?').get('rgpd:promotion:'+id),undefined);assert.equal(db.prepare('SELECT value FROM metadata WHERE key=?').get('rgpd:retired-sha256:'+p.originalHash),undefined);}finally{db.close()}
 }
});
function fixture(){
 const keys=['old','copy'],present=new Set(keys),removed=[];let complete=false,token='state',allowed=true,failAfterFirst=false;
 return {present,removed,adapter:{async inspect(){return complete?{complete:true}:{ready:true,keys,token}},async authorize(){return allowed},async verifyOld(k){return present.has(k)},async remove(k){present.delete(k);removed.push(k);if(failAfterFirst){failAfterFirst=false;throw Error('interruption')}},async complete(){complete=true}},change(v){token=v},allow(v){allowed=v},interrupt(){failAfterFirst=true},done(){return complete}}
}
test('Cleanup resumes after a lost response, skips already absent objects and requires authorization',async()=>{
 const a=fixture();assert.deepEqual(await runPromotionCleanupSteps(a.adapter),{complete:true,alreadyComplete:false,removed:2});assert.deepEqual(await runPromotionCleanupSteps(a.adapter),{complete:true,alreadyComplete:true,removed:0});
 const b=fixture();b.interrupt();await assert.rejects(runPromotionCleanupSteps(b.adapter));assert.deepEqual([...b.present],['copy']);assert.deepEqual(await runPromotionCleanupSteps(b.adapter),{complete:true,alreadyComplete:false,removed:1});assert.deepEqual(b.removed,['old','copy']);
 const c=fixture();c.allow(false);await assert.rejects(runPromotionCleanupSteps(c.adapter));assert.deepEqual(c.removed,[]);
});
