import {test} from 'node:test';
import assert from 'node:assert/strict';
import {provisionalReviewDate,provisionalReview,retentionAssessment} from '../pilot/worker.mjs';
function cases(date,review,assess,assert){
 assert.equal(date('2026-01-31T12:00:00Z',1),'2026-02-28T12:00:00.000Z');
 assert.equal(date('2027-12-31T12:00:00Z',2),'2028-02-29T12:00:00.000Z');
 assert.equal(date('2026-12-09T10:00:00Z',6),'2027-06-09T10:00:00.000Z');
 for(const m of [0,-1,1.5,1201,'6',undefined])assert.equal(date('2026-01-01',m),null);
 assert.equal(date('invalide',6),null);
 const row={created_at:'2026-01-01T00:00:00Z',size:100,copy_size:50,copy_status:'approved'},a={kind:'docs',category:'A',current:1},b={kind:'docs',category:'B',current:1};
 const rules=new Map([[JSON.stringify(['docs','A']),{mode:'review',reviewMonths:6}],[JSON.stringify(['docs','B']),{mode:'preserve'}]]);
 assert.equal(review(row,[a,b],rules,'2026-07-01T00:00:00.000Z').reviewOverdue,true);
 assert.equal(review(row,[a,b],rules,'2026-06-30T00:00:00.000Z').reviewOverdue,false);
 assert.equal(review(row,[b],rules,'2026-12-09T00:00:00.000Z').reviewDue,null);
 assert.equal(assess(row,[a,b],rules,false).eligible,false);
 assert.equal(review(row,[a],new Map(),'2026-12-09T00:00:00.000Z').reviewDue,null);
 assert.equal(assess(row,[a],rules,false).eligible,false);
}
test('Provisional retention expiry is a review deadline, not permission to delete',()=>cases(provisionalReviewDate,provisionalReview,retentionAssessment,assert));
