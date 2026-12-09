import {test} from 'node:test';
import assert from 'node:assert/strict';
import {purgePreflightBlockers} from '../pilot/worker.mjs';
function cases(blockers,assert){
 const a='a'.repeat(64),b='b'.repeat(64),id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',original={id,mime:'application/pdf',object_key:'originals/'+id,size:1000,sha256:a},copy={status:'approved',object_key:'optimized/'+id,size:500,sha256:b,approved_at:'2026-12-09',approved_by:'admin'},item={eligible:true,sha256:a,size:1000,copy_sha256:b,copy_size:500};
 assert.deepEqual(blockers(item,original,copy,0,0),[]);
 for(const [i,o,c,p,d,reason] of [
  [{...item,eligible:false},original,copy,0,0,'retention-rule'],
  [null,original,copy,0,0,'retention-rule'],
  [item,null,copy,0,0,'original-invalid'],
  [item,{...original,mime:'image/png'},copy,0,0,'original-invalid'],
  [item,{...original,object_key:'optimized/'+id},copy,0,0,'original-invalid'],
  [item,{...original,size:1200},copy,0,0,'original-changed'],
  [item,{...original,sha256:'c'.repeat(64)},copy,0,0,'original-changed'],
  [item,original,null,0,0,'copy-invalid'],
  [item,original,{...copy,status:'pending'},0,0,'copy-invalid'],
  [item,original,{...copy,size:1100},0,0,'copy-invalid'],
  [item,original,{...copy,sha256:a},0,0,'copy-invalid'],
  [item,original,{...copy,approved_by:null},0,0,'copy-invalid'],
  [item,original,{...copy,size:490},0,0,'copy-changed'],
  [item,original,{...copy,sha256:'c'.repeat(64)},0,0,'copy-changed'],
  [item,original,copy,1,0,'open-contribution'],
  [item,original,copy,0,1,'duplicate-original'],
  [item,original,copy,NaN,NaN,'open-contribution']
 ])assert.ok(blockers(i,o,c,p,d).includes(reason),reason);
}
test('Purge preflight rejects unapproved, changed, duplicated and in-use files',()=>cases(purgePreflightBlockers,assert));
