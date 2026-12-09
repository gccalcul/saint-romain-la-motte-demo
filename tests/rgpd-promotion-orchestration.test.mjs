import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runPromotionOrchestration,promotionPlanFromSnapshot,buildPromotionBatch,executePromotionBatch} from '../pilot/worker.mjs';
function fixture(){
 let phase='new',token='new',held=false,denied='',interrupt='',mutate=false;const calls=[];
 const adapter={async withExclusive(fn){if(held)throw Error('locked');held=true;try{return await fn()}finally{held=false}},async inspect(){if(!held)throw Error('unlocked');return {phase,token}},async authorize(action){calls.push('auth:'+action);return denied!==action},async reserve(){calls.push('reserve');phase='staged';token='reserved';return {phase,token}},async stage(){calls.push('stage');if(mutate)token='changed';if(interrupt==='stage'){interrupt='';throw Error('lost response')}},async promote(){calls.push('promote');phase='promoted';token='journal';if(interrupt==='promote'){interrupt='';throw Error('lost response')}},async cleanup(){calls.push('cleanup');phase='complete';return {complete:true}}};
 return {adapter,calls,deny(v){denied=v},interrupt(v){interrupt=v},mutate(){mutate=true},phase:()=>phase,held:()=>held};
}
async function cases(run,assert){
 const a=fixture();assert.deepEqual(await run(a.adapter),{phase:'complete',alreadyComplete:false});assert.deepEqual(a.calls,['auth:stage','reserve','stage','auth:promote','promote','auth:cleanup','cleanup']);assert.deepEqual(await run(a.adapter),{phase:'complete',alreadyComplete:true});assert.equal(a.held(),false);
 const b=fixture();b.interrupt('stage');await assert.rejects(run(b.adapter));assert.equal(b.phase(),'staged');assert.equal(b.held(),false);assert.equal((await run(b.adapter)).phase,'complete');assert.equal(b.calls.filter(x=>x==='reserve').length,1);
 const c=fixture();c.interrupt('promote');await assert.rejects(run(c.adapter));assert.equal(c.phase(),'promoted');assert.equal((await run(c.adapter)).phase,'complete');assert.equal(c.calls.filter(x=>x==='promote').length,1);
 const d=fixture();d.deny('stage');assert.deepEqual(await run(d.adapter),{phase:'new',blocked:'authorization'});assert.deepEqual(d.calls,['auth:stage']);
 const e=fixture();e.deny('promote');assert.deepEqual(await run(e.adapter),{phase:'staged',blocked:'authorization'});assert.equal(e.calls.includes('promote'),false);e.deny('');assert.equal((await run(e.adapter)).phase,'complete');
 const f=fixture();f.deny('cleanup');assert.deepEqual(await run(f.adapter),{phase:'promoted',blocked:'authorization'});assert.equal(f.calls.includes('cleanup'),false);f.deny('');assert.equal((await run(f.adapter)).phase,'complete');assert.equal(f.calls.filter(x=>x==='promote').length,1);
 const g=fixture();g.mutate();await assert.rejects(run(g.adapter));assert.equal(g.calls.includes('promote'),false);assert.equal(g.held(),false);
}
test('Orchestration resumes stages and committed promotions without repetition and blocks unauthorized work',()=>cases(runPromotionOrchestration,assert));
