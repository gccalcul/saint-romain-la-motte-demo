import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mergeRestoreRegistries,syncIndependentRegistry} from '../pilot/worker.mjs';
function cases(merge,assert){
 const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',h1='1'.repeat(64),h2='2'.repeat(64),h3='3'.repeat(64),stamp='2026-12-09T12:00:00Z';
 const empty={format:'srm-restore-registry-v1',generatedAt:stamp,restrictedIds:[],restrictedHashes:[],retiredHashes:[]};
 const older={...empty,restrictedIds:[a],restrictedHashes:[h1],retiredHashes:[h3]},later={...empty,restrictedIds:[b],restrictedHashes:[h2]};
 const result=merge([older,later],stamp);
 assert.deepEqual(result.restrictedIds,[a,b]);assert.deepEqual(result.restrictedHashes,[h1,h2]);assert.deepEqual(result.retiredHashes,[h3]);
 assert.deepEqual(merge([later,older,older],stamp),result);
 assert.deepEqual(merge([empty,result,empty],stamp),result);
 assert.deepEqual(merge([],stamp),empty);
 assert.throws(()=>merge([{...older,restrictedIds:['bad']}],stamp));
 assert.throws(()=>merge([{...older,retiredHashes:[h3,h3]}],stamp));
 assert.throws(()=>merge([older],'invalid'));
 assert.deepEqual(older.restrictedIds,[a]);
}
test('Independent registry union is monotonic, deterministic and validates entries',()=>cases(mergeRestoreRegistries,assert));
test('Independent sync writes each distinct state once and verifies contents',async()=>{
 const id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sha='a'.repeat(64),files=new Map();let keys=[],writes=0;
 const DB={prepare(sql){return {bind(){return {sql}}}},async batch(){return [{results:keys.map(key=>({key}))},{results:[{id,sha256:sha}]},{results:[]}]}};
 const store={async get(k){return files.has(k)?{text:async()=>files.get(k)}:null},async put(k,v){writes++;files.set(k,v)}};
 assert.deepEqual(await syncIndependentRegistry({DB}),{configured:false,synced:false});
 const first=await syncIndependentRegistry({DB,RGPD_REGISTRY:store});assert.equal(first.synced,true);
 assert.deepEqual(await syncIndependentRegistry({DB,RGPD_REGISTRY:store}),first);assert.equal(writes,1);
 keys=['rgpd:private-media:'+id];const next=await syncIndependentRegistry({DB,RGPD_REGISTRY:store});assert.notEqual(next.hash,first.hash);assert.equal(writes,2);
 keys=[];assert.deepEqual(await syncIndependentRegistry({DB,RGPD_REGISTRY:store}),first);assert.equal(files.size,2);
 files.set('srm-registry/v1/'+first.hash+'.json','tampered');await assert.rejects(syncIndependentRegistry({DB,RGPD_REGISTRY:store}));
});
