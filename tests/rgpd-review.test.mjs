import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rgpdInspectPayload,rgpdReviewRequired,rgpdReviewDecision} from '../pilot/worker.mjs';
function decisionCases(inspect,required,decision,assert){
 const clean=inspect({body:"Réunion du conseil municipal."});
 assert.equal(required(clean),false);assert.equal(decision(clean,undefined,'t'),null);
 const incomplete=inspect({attachments:[{type:'image'}]});
 assert.equal(required(incomplete),true);
 assert.throws(()=>decision(incomplete,undefined,'t'),{status:409});
 assert.throws(()=>decision(incomplete,{token:'old',checked:true},'t'),{status:409});
 assert.throws(()=>decision(incomplete,{token:'t',checked:false},'t'),{status:409});
 assert.equal(decision(incomplete,{token:'t',checked:true},'t').version,1);
 const alerts=inspect({email:'contact@example.invalid'});
 assert.equal(required(alerts),true);
 assert.throws(()=>decision(alerts,{token:'t',checked:true,reason:'ok'},'t'),{status:400});
 assert.throws(()=>decision(alerts,{token:'t',checked:true,reason:'x'.repeat(501)},'t'),{status:400});
 assert.equal(decision(alerts,{token:'t',checked:true,reason:'Coordonnées professionnelles publiées avec autorisation.'},'t').reason,'Coordonnées professionnelles publiées avec autorisation.');
 assert.throws(()=>decision(alerts,{token:'t',checked:true,reason:'Motif valable'},'new'),{status:409});
}
test('RGPD exceptions require explicit confirmation on the exact version',()=>decisionCases(rgpdInspectPayload,rgpdReviewRequired,rgpdReviewDecision,assert));
