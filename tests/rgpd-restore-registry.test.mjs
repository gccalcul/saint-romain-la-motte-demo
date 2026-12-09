import {test} from 'node:test';
import assert from 'node:assert/strict';
import {restoreRegistryFromTables,assertRestoreRegistry} from '../pilot/worker.mjs';
function cases(make,guard,assert){
 const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',c='cccccccc-cccc-4ccc-8ccc-cccccccccccc',h1='1'.repeat(64),h2='2'.repeat(64),h3='3'.repeat(64),h4='4'.repeat(64),stamp='2026-12-09T12:00:00Z';
 const base={media:[{id:a,sha256:h1},{id:b,sha256:h2},{id:c,sha256:h3}],media_copies:[{media_id:a,sha256:h2}],metadata:[{key:'rgpd:derived:'+c+':'+b,value:'{}'}]};
 const latest={...base,metadata:[...base.metadata,{key:'rgpd:private-media:'+a,value:'{"reason":"privacy","actor":"secret-user"}'}]};
 const reg=make(latest,stamp);assert.deepEqual(reg.restrictedIds,[a]);assert.deepEqual(reg.restrictedHashes,[h1,h2,h3]);assert.equal(JSON.stringify(reg).includes('secret-user'),false);assert.equal(guard(latest,reg),true);assert.throws(()=>guard(base,reg));assert.throws(()=>guard({...latest,metadata:[]},reg));assert.throws(()=>guard(latest,{...reg,restrictedHashes:['invalid']}));assert.throws(()=>guard(latest,{...reg,restrictedIds:[a,a]}));assert.throws(()=>guard(latest,{...reg,generatedAt:'invalid'}));
 const retired={...latest,metadata:[...latest.metadata,{key:'rgpd:retired-sha256:'+h4,value:'{}'}]},rr=make(retired,stamp);
 assert.deepEqual(rr.retiredHashes,[h4]);assert.equal(guard(retired,rr),true);assert.throws(()=>guard(latest,rr));assert.throws(()=>guard({...retired,media:[...retired.media,{id:'d',sha256:h4}]},rr));assert.throws(()=>guard({...retired,media_copies:[...retired.media_copies,{media_id:b,sha256:h4}]},rr));
 const persisted={media:[],media_copies:[],metadata:[...latest.metadata,...[h1,h2,h3].map(h=>({key:'rgpd:private-sha256:'+h,value:'{}'}))]};assert.equal(guard(persisted,reg),true);
 assert.equal(guard(base,make(base,stamp)),true);
}
test('Restore guard blocks stale snapshots and retired originals; registry contains no names or personal content',()=>cases(restoreRegistryFromTables,assertRestoreRegistry,assert));
