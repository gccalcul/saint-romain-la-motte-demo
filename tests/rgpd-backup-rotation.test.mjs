import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backupRotationPolicy,planBackupRotation} from '../pilot/worker.mjs';
function cases(policy,plan,assert){
 const at='2026-12-09T12:00:00Z',t=Date.parse(at),mk=(id,age,extra={})=>({id,createdAt:new Date(t-age*86400000).toISOString(),managed:true,complete:true,encrypted:true,integrityVerified:true,restoreVerified:true,manifestHash:'a'.repeat(64),...extra}),inventory=items=>({complete:true,authenticated:true,items});
 assert.deepEqual(policy(),{dailyDays:7,weeklyWeeks:4,maxDays:30,minVerified:2});
 for(const p of [{maxDays:6},{weeklyWeeks:12,maxDays:30},{dailyDays:3.5},{minVerified:1},{dailyDays:31}])assert.throws(()=>policy(p));
 const data=inventory([mk('today',0),mk('yesterday',1),mk('duplicate',1.1),mk('weekly',15),mk('expired',31),mk('hold',90,{hold:true})]);
 const r=plan(data,{},at);
 assert.equal(r.simulation,true);assert.equal(r.automaticDeletion,false);assert.equal(r.eligibleForReview,true);
 assert.ok(r.kept.some(x=>x.id==='today'));assert.ok(r.kept.some(x=>x.id==='yesterday'));assert.ok(r.kept.some(x=>x.id==='weekly'));
 assert.ok(r.candidates.some(x=>x.id==='expired'&&x.reason==='expired'));assert.ok(r.candidates.some(x=>x.id==='duplicate'));
 assert.deepEqual(r.protected,[{id:'hold',reason:'hold'}]);assert.ok(!r.candidates.some(x=>x.id==='hold'));
 const unknown=plan(inventory([mk('today',0),mk('yesterday',1),mk('unknown',50,{encrypted:false})]),{},at);
 assert.ok(unknown.blockers.includes('unverified-inventory-items'));assert.equal(unknown.eligibleForReview,false);assert.equal(unknown.candidates.length,0);
 const old=plan(inventory([mk('today',0),mk('old',40)]),{},at);assert.ok(old.kept.some(x=>x.id==='old'&&x.overMaxAge));assert.ok(old.blockers.includes('recovery-floor-exceeds-retention'));
 const insufficient=plan(inventory([mk('today',0),mk('new',1,{restoreVerified:false}),mk('old',45,{restoreVerified:false})]),{},at);assert.ok(insufficient.blockers.includes('insufficient-restore-tested-points'));
 assert.ok(plan(inventory([mk('old1',10),mk('old2',11)]),{},at).blockers.includes('no-recent-verified-backup'));
 assert.throws(()=>plan({...data,authenticated:false},{},at));assert.throws(()=>plan({...data,complete:false},{},at));assert.throws(()=>plan(inventory([mk('same',0),mk('same',1)]),{},at));
 assert.equal(plan(inventory([]),{},at).eligibleForReview,false);
}
test('Backup rotation protects recovery points, holds and unknown archives and never deletes',()=>cases(backupRotationPolicy,planBackupRotation,assert));
