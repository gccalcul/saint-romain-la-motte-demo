import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {simulatePromotion} from '../pilot/promotion-plan.mjs';
test('Promotion prototype preserves media ID, rolls back every simulation and rejects changed rules',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec(readFileSync(new URL('../pilot/schema.sql',import.meta.url),'utf8'));
  const p={"id":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","stageId":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","stageKey":"originals/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","originalKey":"originals/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","copyKey":"optimized/cccccccc-cccc-4ccc-8ccc-cccccccccccc","originalHash":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","finalHash":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","originalSize":1000,"finalSize":500,"actor":"admin","at":"2026-12-09T12:00:00Z","rules":[{"key":"rgpd:retention-rule:[\"docs\",\"Vie pratique\"]","value":"{\"mode\":\"web-redundant\",\"reference\":\"Procédure validée\"}"}]};
  const stage={key:p.stageKey,sha256:p.finalHash,size:p.finalSize};
  db.prepare("INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?)").run('admin','admin','Test','admin',null,'active','salt','hash',1,p.at);
  db.prepare("INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?)").run(p.id,'admin',p.originalKey,'test.pdf','application/pdf',p.originalSize,p.originalHash,p.at,'original');
  db.prepare("INSERT INTO media_copies VALUES(?,?,?,?,?,?,?,?)").run(p.id,p.copyKey,p.finalSize,p.finalHash,'approved',p.at,p.at,'admin');
  db.prepare("INSERT INTO documents VALUES(?,?,?,?,?,?)").run('docs','test',1,JSON.stringify({kind:'Vie pratique',published:true,attachments:[{id:p.id}]}),p.at,'admin');
  db.prepare("INSERT INTO metadata VALUES(?,?)").run(p.rules[0].key,p.rules[0].value);
  const out=simulatePromotion(db,p,new Set(),stage);
  assert.equal(out.media.id,p.id);assert.equal(out.media.object_key,p.stageKey);assert.equal(out.media.sha256,p.finalHash);assert.equal(out.journal.phase,'promoted-pending-object-cleanup');
  assert.equal(db.prepare('SELECT sha256 FROM media WHERE id=?').get(p.id).sha256,p.originalHash);
  assert.equal(db.prepare('SELECT count(*) n FROM media_copies').get().n,1);
  assert.equal(db.prepare('SELECT count(*) n FROM metadata').get().n,1);
  assert.throws(()=>simulatePromotion(db,p,new Set([p.id]),stage),/restreint/);
  assert.throws(()=>simulatePromotion(db,p,new Set(),{...stage,size:1}),/non vérifié/);
  db.prepare('UPDATE metadata SET value=? WHERE key=?').run('{"mode":"preserve"}',p.rules[0].key);
  assert.throws(()=>simulatePromotion(db,p,new Set(),stage),/modifiées/);
  assert.equal(db.prepare('SELECT sha256 FROM media WHERE id=?').get(p.id).sha256,p.originalHash);
 }finally{db.close();}
});
