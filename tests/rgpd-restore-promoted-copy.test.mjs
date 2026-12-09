import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcileRestoreSnapshot,restoreRegistryFromTables,mergeRestoreRegistries,assertRestoreRegistry} from '../pilot/worker.mjs';
function cases(reconcile,make,merge,guard,assert){
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',cid='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',other='cccccccc-cccc-4ccc-8ccc-cccccccccccc',old='a'.repeat(64),final='b'.repeat(64),stamp='2026-12-09T12:00:00Z';
 const m={id,mime:'application/pdf',name:'test.pdf',object_key:'originals/'+id,sha256:old,size:1000,processing:'original'},c={media_id:id,object_key:'optimized/'+cid,sha256:final,size:500,status:'approved',approved_at:stamp,approved_by:'admin'};
 const proof={id,originalHash:old,finalHash:final,originalSize:1000,finalSize:500};
 const reg={format:'srm-restore-registry-v1',generatedAt:stamp,restrictedIds:[],restrictedHashes:[],retiredHashes:[old],promotions:[proof]};
 const payload={title:'Document',body:'Public',published:true,attachments:[{id,sha256:old,size:1000,optimized:{sha256:final,status:'approved'},pdfAnalysis:{text:'Public',index:true}}]};
 const doc={kind:'docs',item_id:'test',revision:1,payload:JSON.stringify(payload)},safe={kind:'docs',item_id:'safe',revision:1,payload:JSON.stringify({title:'Autre',published:true,attachments:[{id:other}]})};
 const tables={media:[m,{...m,id:other,sha256:'c'.repeat(64),object_key:'originals/'+other}],media_copies:[c],metadata:[],documents:[doc,safe],revisions:[doc],proposals:[],accounts:[],audit:[]};
 const out=reconcile(tables,reg);
 assert.equal(out.tables.media.length,2);
 assert.equal(out.tables.media[0].object_key,c.object_key);
 assert.equal(out.tables.media[0].sha256,final);
 assert.equal(out.tables.media_copies.length,0);
 assert.equal(out.report.recovered.length,1);
 assert.equal(out.report.excluded.length,1);
 assert.equal(out.report.excluded[0].key,m.object_key);
 assert.equal(out.report.neutralized.length,0);
 assert.equal(JSON.parse(out.tables.documents[0].payload).attachments[0].finalized,true);
 assert.equal(JSON.parse(out.tables.documents[0].payload).attachments[0].sha256,final);
 assert.deepEqual(out.tables.documents[1],safe);
 assert.deepEqual(make(out.tables,stamp).promotions,[proof]);
 assert.equal(guard(out.tables,reg),true);
 assert.equal(tables.media[0].sha256,old);
 assert.equal(reconcile(out.tables,reg).report.recovered.length,0);
 assert.equal(reconcile(out.tables,reg).report.neutralized.length,0);
 for(const [t,r] of [
 [tables,{...reg,promotions:undefined}],
 [{...tables,media_copies:[{...c,status:'pending'}]},reg],
 [{...tables,media_copies:[{...c,sha256:'d'.repeat(64)}]},reg],
 [tables,{...reg,restrictedHashes:[old]}],
 [tables,{...reg,restrictedHashes:[final]}],
 [tables,{...reg,restrictedIds:[id]}],
 [tables,{...reg,retiredHashes:[old,final]}],
 [tables,{...reg,promotions:[proof,{...proof,finalHash:'d'.repeat(64)}]}]
 ]){
 const x=reconcile(t,r);assert.equal(x.report.recovered.length,0);assert.equal(x.tables.media.length,1);assert.deepEqual(x.tables.documents[1],safe);
 }
 assert.deepEqual(merge([reg,{...reg,promotions:undefined}],stamp).promotions,[proof]);
 assert.deepEqual(merge([reg,reg],stamp).promotions,[proof]);
 assert.throws(()=>merge([{...reg,promotions:[{...proof,finalSize:1000}]}],stamp));
}
test('Restore old approved copies only with independent matching promotion proof',()=>cases(reconcileRestoreSnapshot,restoreRegistryFromTables,mergeRestoreRegistries,assertRestoreRegistry,assert));
