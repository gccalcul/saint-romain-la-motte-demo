// Prototype de transaction de promotion. Réservé à la recette hors production.
// Aucun accès réseau, aucune suppression d'objet. Toute simulation SQLite est annulée.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const sha=/^[a-f0-9]{64}$/;
export function validatePromotionPlan(p){
 if(!p||!uuid.test(p.id)||!uuid.test(p.stageId)||p.id===p.stageId||!uuid.test(p.copyKey?.slice(10))||p.copyKey!=='optimized/'+p.copyKey.slice(10)||!uuid.test(p.originalKey?.slice(10))||p.originalKey!=='originals/'+p.originalKey.slice(10)||p.stageKey!=='originals/'+p.stageId||[p.originalKey,p.copyKey].includes(p.stageKey)||!sha.test(p.originalHash)||!sha.test(p.finalHash)||p.originalHash===p.finalHash||!Number.isSafeInteger(p.originalSize)||!Number.isSafeInteger(p.finalSize)||p.finalSize<1||p.originalSize<=p.finalSize||typeof p.actor!=='string'||!p.actor||typeof p.at!=='string'||!Number.isFinite(Date.parse(p.at))||!Array.isArray(p.rules)||!p.rules.length)throw Error('Plan de promotion invalide.');
 for(const r of p.rules)if(typeof r.key!=='string'||!r.key.startsWith('rgpd:retention-rule:')||typeof r.value!=='string'||JSON.parse(r.value).mode!=='web-redundant'||typeof JSON.parse(r.value).reference!=='string'||JSON.parse(r.value).reference.trim().length<10)throw Error('Règle non validée.');
 if(new Set(p.rules.map(r=>r.key)).size!==p.rules.length)throw Error('Règle dupliquée.');
 return p;
}
// Les références sont recalculées dans la transaction ; toute nouvelle catégorie
// ou contribution ouverte empêche la promotion. Pas de modification des payloads
// historiques à ce stade : un futur overlay des métadonnées courantes est requis.
export const PROMOTION_CHECK_SQL=`WITH records(kind,payload,source) AS (
 SELECT kind,payload,'current' FROM documents
 UNION ALL SELECT kind,payload,'history' FROM revisions
 UNION ALL SELECT kind,payload,'proposal' FROM proposals
), refs AS (
 SELECT DISTINCT 'rgpd:retention-rule:'||json_array(r.kind,COALESCE(NULLIF(json_extract(r.payload,'$.kind'),''),'(sans catégorie)')) AS key
 FROM records r,json_each(r.payload,'$.attachments') a WHERE json_extract(a.value,'$.id')=?
)
SELECT key,value FROM refs LEFT JOIN metadata USING(key) ORDER BY key`;
export const PROMOTION_UPDATE_SQL=`UPDATE media SET object_key=?,size=?,sha256=?,processing='ready'
 WHERE id=? AND object_key=? AND size=? AND sha256=? AND mime='application/pdf'
 AND EXISTS(SELECT 1 FROM media_copies c WHERE c.media_id=media.id AND c.object_key=? AND c.size=? AND c.sha256=? AND c.status='approved' AND c.approved_at IS NOT NULL AND c.approved_by IS NOT NULL)`;
export const PROMOTION_DELETE_COPY_SQL=`DELETE FROM media_copies WHERE media_id=? AND object_key=? AND sha256=? AND status='approved'`;
export const PROMOTION_JOURNAL_SQL=`INSERT INTO metadata(key,value) VALUES(?,?)`;
export function promotionJournal(p){
 validatePromotionPlan(p);
 return {format:'srm-promotion-journal-v1',id:p.id,phase:'promoted-pending-object-cleanup',original:{key:p.originalKey,sha256:p.originalHash,size:p.originalSize},formerCopy:{key:p.copyKey,sha256:p.finalHash,size:p.finalSize},final:{key:p.stageKey,sha256:p.finalHash,size:p.finalSize},at:p.at};
}
export function simulatePromotion(db,plan,restrictedIds,verifiedStage){
 const p=validatePromotionPlan(plan);
 if(!(restrictedIds instanceof Set)||!verifiedStage||verifiedStage.key!==p.stageKey||verifiedStage.sha256!==p.finalHash||verifiedStage.size!==p.finalSize)throw Error('Objet final non vérifié.');
 if(restrictedIds.has(p.id))throw Error('Document restreint.');
 db.exec('BEGIN IMMEDIATE');
 try{
  const actor=db.prepare("SELECT id FROM accounts WHERE id=? AND role='admin' AND status='active'").get(p.actor);if(!actor)throw Error('Administrateur requis.');
  const scope=db.prepare(PROMOTION_CHECK_SQL).all(p.id);
  const expected=[...p.rules].sort((a,b)=>a.key.localeCompare(b.key));
  if(scope.length!==expected.length||scope.some((r,i)=>r.key!==expected[i].key||r.value!==expected[i].value))throw Error('Règles ou références modifiées.');
  if(!db.prepare("SELECT 1 AS yes FROM documents d,json_each(d.payload,'$.attachments') a WHERE json_extract(a.value,'$.id')=? AND COALESCE(json_extract(d.payload,'$.deleted'),0)=0 AND (d.kind IN ('pages','settings','alert') OR json_extract(d.payload,'$.published')=1) LIMIT 1").get(p.id))throw Error('Aucun usage publié.');
  if(db.prepare("SELECT 1 AS yes FROM proposals p,json_each(p.payload,'$.attachments') a WHERE p.status IN ('draft','pending') AND json_extract(a.value,'$.id')=? LIMIT 1").get(p.id))throw Error('Contribution ouverte.');
  if(db.prepare("SELECT 1 AS yes FROM media WHERE sha256=? AND id<>? UNION ALL SELECT 1 FROM media_copies WHERE sha256=? LIMIT 1").get(p.originalHash,p.id,p.originalHash))throw Error('Original dupliqué.');
  if(db.prepare("SELECT 1 AS yes FROM metadata WHERE key IN (?,?,?,?) LIMIT 1").get('rgpd:private-media:'+p.id,'rgpd:private-sha256:'+p.originalHash,'rgpd:private-sha256:'+p.finalHash,'rgpd:retired-sha256:'+p.finalHash))throw Error('Restriction ou retrait.');
  const updated=db.prepare(PROMOTION_UPDATE_SQL).run(p.stageKey,p.finalSize,p.finalHash,p.id,p.originalKey,p.originalSize,p.originalHash,p.copyKey,p.finalSize,p.finalHash);if(Number(updated.changes)!==1)throw Error('Version modifiée.');
  const deleted=db.prepare(PROMOTION_DELETE_COPY_SQL).run(p.id,p.copyKey,p.finalHash);if(Number(deleted.changes)!==1)throw Error('Copie modifiée.');
  const journal=promotionJournal(p);
  db.prepare(PROMOTION_JOURNAL_SQL).run('rgpd:promotion:'+p.id,JSON.stringify(journal));
  db.prepare(PROMOTION_JOURNAL_SQL).run('rgpd:retired-sha256:'+p.originalHash,JSON.stringify({retired:true}));
  const row=db.prepare('SELECT * FROM media WHERE id=?').get(p.id);
  if(row.object_key!==p.stageKey||row.sha256!==p.finalHash||db.prepare('SELECT 1 FROM media_copies WHERE media_id=?').get(p.id))throw Error('Postcondition de promotion invalide.');
  return {simulation:true,media:row,journal,retiredHash:p.originalHash};
 }finally{db.exec('ROLLBACK');}
}
