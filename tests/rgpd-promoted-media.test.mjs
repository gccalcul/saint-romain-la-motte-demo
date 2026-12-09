import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verifiedPromotion,promotedMediaMap,canonicalPromotedPayload,reconcileRestoreSnapshot,assertRestoreRegistry} from '../pilot/worker.mjs';
function cases(verified,map,canonical,reconcile,guard,assert){
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',stage='cccccccc-cccc-4ccc-8ccc-cccccccccccc',old='a'.repeat(64),final='b'.repeat(64),stamp='2026-12-09T12:00:00Z';
 const media={id,name:'test.pdf',mime:'application/pdf',size:500,sha256:final,processing:'ready',object_key:'originals/'+stage};
 const j={format:'srm-promotion-journal-v1',id,phase:'promoted-pending-object-cleanup',original:{key:'originals/'+id,sha256:old,size:1000},final:{key:media.object_key,sha256:final,size:500},at:stamp};
 const meta=[{key:'rgpd:promotion:'+id,value:JSON.stringify(j)},{key:'rgpd:retired-sha256:'+old,value:'{}'}];
 const oldAttachment={id,name:'test.pdf',type:'pdf',mime:'application/pdf',size:1000,sha256:old,processing:'original',url:'/media/'+id,optimized:{status:'approved',size:500,sha256:final},pdfAnalysis:{text:'Texte public vérifié',index:true},credit:'Commune'};
 const payload={title:'Document public',body:'Texte éditorial',published:true,attachments:[oldAttachment,{id:other,name:'Autre'}],blocks:[{mediaId:id}]};
 assert.equal(verified(media,j),true);
 assert.equal(verified({...media,sha256:old},j),false);
 assert.equal(verified(media,{...j,phase:'planned'}),false);
 assert.equal(map([media],[{key:'rgpd:promotion:'+id,value:'bad'}]).size,0);
 const m=map([media],meta),p=canonical(payload,m);
 assert.equal(p.attachments[0].size,500);assert.equal(p.attachments[0].sha256,final);assert.equal(p.attachments[0].finalized,true);assert.equal(p.attachments[0].optimized,undefined);assert.equal(p.attachments[0].url,oldAttachment.url);assert.deepEqual(p.attachments[0].pdfAnalysis,oldAttachment.pdfAnalysis);assert.deepEqual(p.blocks,payload.blocks);assert.deepEqual(p.attachments[1],payload.attachments[1]);assert.equal(payload.attachments[0].size,1000);
 assert.equal(canonical(payload,new Map()),payload);
 const unrelated={attachments:[{...oldAttachment,sha256:'c'.repeat(64)}]};assert.equal(canonical(unrelated,m),unrelated);
 const registry={format:'srm-restore-registry-v1',generatedAt:stamp,restrictedIds:[],restrictedHashes:[],retiredHashes:[old]};
 const record={kind:'docs',item_id:'test',revision:1,payload:JSON.stringify(payload)};
 const tables={media:[media],media_copies:[],metadata:meta,documents:[record],revisions:[record],proposals:[],accounts:[],audit:[]};
 const out=reconcile(tables,registry);
 assert.equal(out.tables.media.length,1);assert.equal(out.report.neutralized.length,0);assert.equal(out.report.excluded.length,0);assert.equal(JSON.parse(out.tables.documents[0].payload).attachments[0].sha256,final);assert.equal(out.tables.metadata.some(x=>x.key==='rgpd:promotion:'+id),true);assert.equal(guard(out.tables,registry),true);
 const restricted=reconcile(tables,{...registry,restrictedHashes:[old]});assert.equal(restricted.report.neutralized.length,2);
 const stale=reconcile({...tables,media:[{...media,sha256:old,size:1000,processing:'original',object_key:'originals/'+id}],metadata:[]},registry);
 assert.equal(stale.tables.media.length,0);assert.equal(stale.report.neutralized.length,2);
}
test('Finalized media remain available with historical references and selective restore',()=>cases(verifiedPromotion,promotedMediaMap,canonicalPromotedPayload,reconcileRestoreSnapshot,assertRestoreRegistry,assert));
