import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retentionAssessment} from '../pilot/worker.mjs';
function cases(assess,assert){
 const row={size:4000000,copy_size:2000000,copy_status:'approved'},a={kind:'docs',category:'A',current:1,refs:3},b={kind:'docs',category:'B',current:0,refs:1},rules=(...v)=>new Map(v.map(([scope,mode])=>[JSON.stringify(['docs',scope]),{mode}]));
 assert.equal(assess(row,[a],rules(),false).state,'review');
 assert.equal(assess(row,[],rules(),false).state,'unclassified');
 assert.equal(assess(row,[a],rules(['A','web-redundant']),true).state,'restricted');
 assert.equal(assess(row,[a,b],rules(['A','web-redundant'],['B','preserve']),false).state,'preserve');
 assert.equal(assess(row,[a,b],rules(['A','web-redundant']),false).state,'review');
 assert.equal(assess(row,[b],rules(['B','web-redundant']),false).state,'history-only');
 assert.equal(assess({...row,copy_status:'pending'},[a],rules(['A','web-redundant']),false).state,'no-replacement');
 assert.equal(assess({...row,copy_size:0},[a],rules(['A','web-redundant']),false).state,'no-replacement');
 assert.equal(assess({...row,copy_size:row.size},[a],rules(['A','web-redundant']),false).state,'no-replacement');
 assert.equal(assess(row,[a,b],rules(['A','web-redundant'],['B','web-redundant']),false).eligible,true);
 assert.equal(assess({...row,size:300000,copy_size:290000,created_at:'2026-12-09'},[a],rules(['A','web-redundant']),false).eligible,true);
}
test('Legal retention rules fail closed on unknown, conflicting or confidential records',()=>cases(retentionAssessment,assert));
