import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {RESTRICTED_CTE,RESTRICTED_IDS} from '../pilot/worker.mjs';
test('restriction closure includes duplicate originals, optimized copies and traced covers',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('CREATE TABLE media(id TEXT,sha256 TEXT);CREATE TABLE media_copies(media_id TEXT,sha256 TEXT);CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT);CREATE TABLE proposals(id TEXT,payload TEXT,status TEXT);');
  const [a,b,c,d,e,f]=Array.from('abcdef',x=>x.repeat(36)),m=db.prepare('INSERT INTO media VALUES(?,?)'),copy=db.prepare('INSERT INTO media_copies VALUES(?,?)'),meta=db.prepare('INSERT INTO metadata VALUES(?,?)');
  for(const [id,sha] of [[a,'h1'],[b,'h1'],[c,'h2'],[d,'h3'],[e,'clean'],[f,'cover']])m.run(id,sha);
  copy.run(a,'h2');copy.run(c,'h3');meta.run('rgpd:private-media:'+a,'{}');meta.run('rgpd:derived:'+f+':'+a,'{}');
  assert.deepEqual(new Set(db.prepare(RESTRICTED_IDS).all().map(r=>r.id)),new Set([a,b,c,d,f]));
  const lookup=db.prepare('SELECT id FROM ('+RESTRICTED_IDS+') WHERE id=? LIMIT 1');assert.equal(lookup.get(b).id,b);assert.equal(lookup.get(e),undefined);
  db.prepare(RESTRICTED_CTE+" INSERT OR IGNORE INTO metadata(key,value) SELECT 'rgpd:private-sha256:'||sha,? FROM blocked").run('{}');
  assert.equal(db.prepare("SELECT count(*) AS n FROM metadata WHERE key LIKE 'rgpd:private-sha256:%'").get().n,4);
  const p=db.prepare("INSERT INTO proposals VALUES(?,?,'pending')");p.run('x',JSON.stringify({attachments:[{id:f}]}));p.run('y',JSON.stringify({attachments:[{id:e}]}));
  const guard=db.prepare("UPDATE proposals SET status='published' WHERE id=? AND NOT EXISTS (SELECT 1 FROM json_each(proposals.payload,'$.attachments') a WHERE json_extract(a.value,'$.id') IN ("+RESTRICTED_IDS+"))");
  assert.equal(guard.run('x').changes,0);assert.equal(guard.run('y').changes,1);
  db.exec('DELETE FROM media; DELETE FROM media_copies');assert.equal(db.prepare(RESTRICTED_CTE+' SELECT sha FROM blocked WHERE sha=?').get('cover').sha,'cover');
 }finally{db.close();}
});
