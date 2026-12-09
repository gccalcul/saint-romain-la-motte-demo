import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retentionRecommendation,retentionAssessment} from '../pilot/worker.mjs';
test('Recommendations by category are conservative defaults, not approved rules',()=>{
 for(const [k,c,mode] of [['docs','Délibérations','preserve'],['docs','ARRÊTÉS','preserve'],['docs','Bulletins municipaux','preserve'],['docs','CCAS','review'],['docs','Urbanisme','review'],['news','Vie locale','web-redundant'],['events','Sport','web-redundant'],['events','Réunion','review'],['docs','Sport','review'],['news','Autre','review'],['pages','(sans catégorie)','review']])assert.equal(retentionRecommendation(k,c).mode,mode);
 assert.equal(retentionAssessment({size:1000,copy_size:800,copy_status:'approved'},[{kind:'news',category:'Vie locale',current:1}],new Map(),false).eligible,false);
});
