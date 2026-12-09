import {test} from 'node:test';
import assert from 'node:assert/strict';
import {executeBackupRotationCandidate} from '../pilot/backup-rotation.mjs';
const at='2026-12-09T12:00:00Z',policy={dailyDays:7,weeklyWeeks:4,maxDays:30,minVerified:2};
const item=(id,days,extra={})=>({id,createdAt:new Date(Date.parse(at)-days*86400000).toISOString(),managed:true,complete:true,encrypted:true,integrityVerified:true,restoreVerified:true,manifestHash:'a'.repeat(64),hold:false,...extra});
function fixture(){
 let items=[item('today',0),item('yesterday',1),item('old',40),item('protected',50,{hold:true})],locked=false;
 const removed=[];
 const adapter={async withExclusive(fn){assert.equal(locked,false);locked=true;try{return await fn()}finally{locked=false}},async inventory(){assert.ok(locked);return {complete:true,authenticated:true,generatedAt:at,items:structuredClone(items)}},async authorize(){return true},async removeIfUnchanged(c){assert.ok(locked);assert.equal(items.find(i=>i.id===c.id)?.manifestHash,c.manifestHash);items=items.filter(i=>i.id!==c.id);removed.push(c.id);return true;}};
 return {adapter,removed,items:()=>items,locked:()=>locked,set:x=>{items=x}};
}
const run=f=>executeBackupRotationCandidate({adapter:f.adapter,policy,approved:true,at:()=>at});
test('Rotation execution requires approval, rechecks candidates and keeps the recovery floor and holds',async()=>{
 const f=fixture();await assert.rejects(executeBackupRotationCandidate({adapter:f.adapter,policy,approved:false,at:()=>at}),/non approuvée/);assert.deepEqual(f.removed,[]);
 const result=await run(f);assert.deepEqual(result.removed,['old']);assert.deepEqual(f.items().map(i=>i.id),['today','yesterday','protected']);assert.equal(f.locked(),false);
});
test('Rotation stops on stale inventory, changed manifest, missing restore points, and refusal',async()=>{
 let f=fixture();const inv=f.adapter.inventory;f.adapter.inventory=async()=>({...await inv(),generatedAt:'2026-12-08T12:00:00Z'});await assert.rejects(run(f),/périmé/);assert.deepEqual(f.removed,[]);
 f=fixture();let calls=0;const original=f.adapter.inventory;f.adapter.inventory=async()=>{if(++calls===2)f.set(f.items().map(i=>i.id==='old'?{...i,manifestHash:'b'.repeat(64)}:i));return original()};await assert.rejects(run(f),/modifié/);assert.deepEqual(f.removed,[]);
 f=fixture();f.set(f.items().map(i=>({...i,restoreVerified:false})));await assert.rejects(run(f),/insufficient-restore-tested-points/);assert.deepEqual(f.removed,[]);
 f=fixture();f.adapter.authorize=async()=>false;await assert.rejects(run(f),/non autorisée/);assert.deepEqual(f.removed,[]);
 f=fixture();f.adapter.removeIfUnchanged=async()=>false;await assert.rejects(run(f),/non confirmée/);assert.deepEqual(f.removed,[]);
});
