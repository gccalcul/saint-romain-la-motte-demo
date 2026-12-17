// Pilot independent of the V1.8 demonstration. No external storage or billing API.
const kinds=['pages','news','events','docs','assos','settings','alert'];
const lists=['news','events','docs','assos'];
const encoder=new TextEncoder();
const now=()=>new Date().toISOString();
const uuid=()=>crypto.randomUUID();
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
const eq=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0};
const headers={'Cache-Control':'private, no-store','X-Robots-Tag':'noindex,nofollow,noarchive','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self' data:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"};
const response=(body,status=200,extra={})=>new Response(body,{status,headers:{...headers,...extra}});
const json=(obj,status=200,extra={})=>response(JSON.stringify(obj),status,{'Content-Type':'application/json; charset=utf-8',...extra});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const query=(db,sql,...params)=>db.prepare(sql).bind(...params);
const first=(db,sql,...p)=>query(db,sql,...p).first();
const rows=async(db,sql,...p)=>(await query(db,sql,...p).all()).results;
const exec=(db,sql,...p)=>query(db,sql,...p).run();
const changed=r=>Number(r.meta?.changes||0)>0;
const username=v=>{if(typeof v!=='string'||!/^[a-zA-Z0-9._-]{3,48}$/.test(v))fail(400,'Identifiant : 3 à 48 caractères (lettres, chiffres, point, tiret).');return v.toLowerCase()};
const str=(v,max=200)=>{if(typeof v!=='string'||v.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))fail(400,'Texte invalide ou trop long.');return v.trim()};
const ident=v=>{if(typeof v!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(v))fail(400,'Référence invalide.');return v};
const kind=v=>{if(!kinds.includes(v))fail(400,'Rubrique inconnue.');return v};
const date=v=>{if(!v)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)||!Number.isFinite(Date.parse(v)))fail(400,'Date invalide.');return v};
const url=v=>{v=str(v||'',2000);if(v){try{if(!['http:','https:'].includes(new URL(v).protocol))throw Error()}catch{fail(400,'Lien HTTP(S) requis.')}}return v};
async function passwordHash(password,salt,iterations=100000){
 const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(salt),iterations,hash:'SHA-256'},key,256));
}
async function credential(password){if(typeof password!=='string'||password.length<16||password.length>200)fail(400,'Mot de passe : 16 à 200 caractères.');const salt=hex(crypto.getRandomValues(new Uint8Array(16)));return {salt,hash:await passwordHash(password,salt),iterations:100000}}
async function body(req){if(!(req.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))fail(415,'JSON requis.');if(!req.body)fail(400,'Requête vide.');const reader=req.body.getReader(),dec=new TextDecoder();let raw='',size=0;while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>100000){await reader.cancel();fail(413,'Requête trop volumineuse.')}raw+=dec.decode(value,{stream:true})}raw+=dec.decode();try{const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{fail(400,'JSON invalide.')}}
async function gate(req,env){if(typeof env.PILOT_PASSWORD!=='string'||env.PILOT_PASSWORD.length<20)return response('Espace privé fermé : le propriétaire doit configurer le secret PILOT_PASSWORD (20 caractères minimum).',503,{'Content-Type':'text/plain; charset=utf-8'});let a='';const raw=req.headers.get('Authorization')||'';if(raw.length<4096&&/^Basic /i.test(raw))try{a=new TextDecoder().decode(Uint8Array.from(atob(raw.slice(6)),c=>c.charCodeAt(0)))}catch{}if(!eq(await digest(a),await digest('mairie:'+env.PILOT_PASSWORD)))return response('Pilote communal privé.',401,{'WWW-Authenticate':'Basic realm="Pilote communal distinct", charset="UTF-8"','Content-Type':'text/plain; charset=utf-8'});return null}
async function session(req,db){const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-srm_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!token)return null;return first(db,"SELECT a.id,a.username,a.display_name,a.role,a.association_id,a.status FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND a.status='active'",await digest(token),Date.now())}
function requireUser(u){if(!u)fail(401,'Connexion individuelle requise.');return u}
function admin(u){requireUser(u);if(u.role!=='admin')fail(403,'Réservé au secrétariat.');return u}
const DRAFT_REMOVED="Brouillon supprimé à la demande de l’utilisateur.";
async function deleteDraft(db,user,b){
 const id=ident(b.id),expected=str(b.modified_at,40);if(!expected)fail(400,'Version du brouillon requise.');
 const scope=user.role==='admin'?'':' AND author_id=?',params=[id,expected,...(user.role==='admin'?[]:[user.id])];
 const where="id=? AND status='draft' AND modified_at=?"+scope,stamp=now();
 const result=await db.batch([query(db,"INSERT INTO audit(id,actor,action,target,created_at) SELECT ?,?,'draft:deleted',id,? FROM proposals WHERE "+where,uuid(),user.id,stamp,...params),query(db,"UPDATE proposals SET status='refused',reason=?,reviewer_id=?,modified_at=? WHERE "+where,DRAFT_REMOVED,user.id,stamp,...params)]);
 if(!changed(result[1]))fail(409,'Brouillon introuvable, modifié ou déjà supprimé. Actualisez la liste.');
 return json({ok:true});
}
async function audit(db,u,action,target){await exec(db,'INSERT INTO audit VALUES(?,?,?,?,?)',uuid(),u,action,target,now())}
const PDF_VENDOR_COMMIT='0944344aaf9b5f5c644a85d0ba8e74b3752b98c0';
const PDF_VENDOR={'pdf.min.mjs':'901b6a26290363c48bd2d40fcda594a643e82392','pdf.worker.min.mjs':'0248fa42ccb29594a03a735ad295ff5c2b1f37ef'};
async function pdfVendor(req,assets,name){if(!Object.hasOwn(PDF_VENDOR,name))fail(404,'Module inconnu.');let data;if(assets.pdfVendor)data=assets.pdfVendor(name);else{const r=await fetch('https://raw.githubusercontent.com/gccalcul/saint-romain-la-motte-demo/'+PDF_VENDOR_COMMIT+'/pilot/vendor/pdfjs/'+name,{redirect:'error'});if(!r.ok)fail(503,'Moteur PDF indisponible.');data=new Uint8Array(await r.arrayBuffer())}if(!(data instanceof Uint8Array))data=new Uint8Array(data);if(data.length>1500000)fail(503,'Module PDF invalide.');const prefix=encoder.encode('blob '+data.length+'\0'),blob=new Uint8Array(prefix.length+data.length);blob.set(prefix);blob.set(data,prefix.length);if(hex(await crypto.subtle.digest('SHA-1',blob))!==PDF_VENDOR[name])fail(503,'Intégrité du moteur PDF non vérifiée.');return response(req.method==='HEAD'?null:data,200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'private, max-age=86400'})}
const OCR_ASSETS={'tesseract.min.js':[1,62961,'63f0bd4369eb2a4fea0cb697ebeca5a4f0433ba6'],'worker.min.js':[1,111162,'feb48279e8cc12e00a35e350235a5127819b3512'],'tesseract-core-lstm.wasm.js':[11,3954181,'98e27db70996a18d3101710d04496eddb96e1799'],'fra.traineddata.gz':[3,609363,'719367123844268a19e02e060d7e54d4f585c1b0']};
async function serveOcr(req,env,assets,name){if(!Object.hasOwn(OCR_ASSETS,name))fail(404,'Module inconnu.');const [count,size,sha]=OCR_ASSETS[name];let data;if(assets.ocrVendor){data=await assets.ocrVendor(name)}else{if(!env.MEDIA)fail(503,'Moteur OCR indisponible.');const parts=await Promise.all(Array.from({length:count},(_,i)=>env.MEDIA.get('vendor/ocr-v6/'+name+'/'+i)));if(parts.some(x=>!x))fail(503,'Moteur OCR incomplet.');const buffers=await Promise.all(parts.map(x=>x.arrayBuffer()));data=new Uint8Array(size);let offset=0;for(const b of buffers){data.set(new Uint8Array(b),offset);offset+=b.byteLength}if(offset!==size)fail(503,'Taille du moteur OCR invalide.')}if(!(data instanceof Uint8Array)||data.length!==size)fail(503,'Taille du moteur OCR invalide.');const prefix=encoder.encode('blob '+data.length+'\0'),blob=new Uint8Array(prefix.length+data.length);blob.set(prefix);blob.set(data,prefix.length);if(hex(await crypto.subtle.digest('SHA-1',blob))!==sha)fail(503,'Intégrité du moteur OCR non vérifiée.');return response(req.method==='HEAD'?null:data,200,{'Content-Type':name.endsWith('.gz')?'application/gzip':'text/javascript; charset=utf-8','Content-Security-Policy':"default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' data:; worker-src 'self'; object-src 'none'",'Cache-Control':'private, max-age=86400'})}
function cleanPdfAnalysis(a){if(!a||typeof a!=='object'||Array.isArray(a))return null;const states=['ready','partial','needs-ocr','failed','manual'];if(!states.includes(a.status))return null;const count=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100000,Math.floor(v))):0;const text=str(a.text??'',16000);if(encoder.encode(text).length>30000)fail(400,'Texte extrait trop volumineux.');return {status:a.status,text,pages:count(a.pages),processed:count(a.processed),blank:count(a.blank),ocrPages:count(a.ocrPages),ocrLow:count(a.ocrLow),title:str(a.title??'',180),date:/^\d{4}-\d{2}-\d{2}$/.test(a.date||'')?a.date:'',category:str(a.category??'',180),resume:a.resume===true&&['partial','needs-ocr','failed'].includes(a.status)&&count(a.processed)<count(a.pages),stopReason:['paused','timeout','batch','ocr','error','text-limit'].includes(a.stopReason)?a.stopReason:'',index:a.index===true&&!!text}}
// F8.1A : diagnostic textuel indicatif, aucune transmission ni valeur détectée dans le résultat.
export function rgpdInspectPayload(payload){
 const result={version:1,findings:[],coverage:{fields:0,characters:0,pdf:0,pdfTextMissing:0,pdfTextIncomplete:0,imagesNotInspected:0,truncated:false}};
 const c=result.coverage;
 const MAX_CHARS=250000,MAX_FINDINGS=100;
 const add=(field,type,level,count)=>{if(!count)return;if(result.findings.length>=MAX_FINDINGS){c.truncated=true;return;}result.findings.push({field,type,level,count});};
 const mod=(s,n)=>{let r=0;for(const digit of s)r=(r*10+Number(digit))%n;return r;};
 function inspect(value,field){
  if(typeof value!=='string'||!value)return;
  const remaining=MAX_CHARS-c.characters;
  if(remaining<=0){c.truncated=true;return;}
  if(value.length>remaining)c.truncated=true;
  const s=value.slice(0,remaining).normalize('NFKC').replace(/[\u00a0\u202f]/g,' ');
  c.fields++;c.characters+=Math.min(value.length,remaining);
  const iban=[...s.matchAll(/(?<![A-Z0-9])FR(?:[ -]?[A-Z0-9]){25}(?![A-Z0-9])/gi)].map(x=>x[0].toUpperCase().replace(/[^A-Z0-9]/g,'')).filter(x=>/^FR\d{12}[A-Z0-9]{11}\d{2}$/.test(x)&&mod((x.slice(4)+x.slice(0,4)).replace(/[A-Z]/g,a=>String(a.charCodeAt(0)-55)),97)===1);
  add(field,'iban_fr_checksum','high',iban.length);
  const nir=[...s.matchAll(/(?<![A-Z0-9])(?:[12])(?:[ .-]?\d){4}[ .-]?(?:2[AB]|(?:\d[ .-]?\d))(?:[ .-]?\d){8}(?![A-Z0-9])/gi)].map(x=>x[0].toUpperCase().replace(/[ .-]/g,'')).filter(x=>{const base=x.slice(0,13).replace('2A','19').replace('2B','18');return /^\d{13}$/.test(base)&&97-mod(base,97)===Number(x.slice(13));});
  add(field,'nir_checksum','high',nir.length);
  const rules=[
   ['email','review',/(?<![A-Z0-9.!#$%&'*+/=?^_`{|}~-])[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi],
   ['phone_fr','review',/(?<![\d+])(?:\+33[ .-]?(?:\(0\)[ .-]?)?|0)[1-9](?:[ .-]?\d{2}){4}(?!\d)/g],
   ['birth_context','review',/\b(?:date\s+de\s+naissance|n[ée]e?\s+le)\s*[:\-]?\s*\d{1,2}[ /.-]\d{1,2}[ /.-]\d{2,4}\b/gi],
   ['home_context','review',/\b(?:adresse\s+(?:personnelle|priv[ée]e)|domicili[ée]e?\s+(?:au|à)|domicile\s*:)/gi],
   ['identity_context','high',/\b(?:num[ée]ro\s+(?:de\s+)?(?:passeport|carte\s+(?:nationale\s+)?d['’]identit[ée])|copie\s+(?:de\s+)?(?:pi[èe]ce\s+d['’]identit[ée]|passeport))/gi],
   ['health_context','review',/\b(?:secret\s+m[ée]dical|certificat\s+m[ée]dical|diagnostic\s+m[ée]dical|dossier\s+m[ée]dical|pathologie|traitement\s+m[ée]dical)\b/gi],
   ['minor_context','review',/\b(?:enfant\s+mineur|[ée]l[èe]ve\s+n[ée]e?\s+le|responsable\s+l[ée]gal|autorisation\s+parentale)\b/gi],
   ['bank_context','review',/\b(?:coordonn[ée]es\s+bancaires|relev[ée]\s+d['’]identit[ée]\s+bancaire|IBAN)\b/gi]
  ];
  for(const [type,level,re] of rules)add(field,type,level,[...s.matchAll(re)].length);
 }
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return {...result,status:'incomplete'};
 for(const k of ['title','editorialTitle','body','name','tagline','headline','intro','address','phone','email','hours','place','url'])inspect(payload[k],k);
 if(Array.isArray(payload.blocks))payload.blocks.forEach((b,i)=>{if(!b||typeof b!=='object')return;if(typeof b.text==='string'&&!String(payload.body||'').includes(b.text))inspect(b.text,`blocks.${i}.text`);inspect(b.label,`blocks.${i}.label`);inspect(b.url,`blocks.${i}.url`);});
 if(Array.isArray(payload.attachments))payload.attachments.forEach((a,i)=>{
  if(!a||typeof a!=='object')return;
  for(const k of ['name','alt','caption','credit'])inspect(a[k],`attachments.${i}.${k}`);
  if(a.type==='image'||String(a.mime||'').startsWith('image/'))c.imagesNotInspected++;
  if(a.type==='pdf'||a.mime==='application/pdf'){
   c.pdf++;
   const p=a.pdfAnalysis;
   if(!p||typeof p.text!=='string'||!p.text.trim())c.pdfTextMissing++;
   else{inspect(p.text,`attachments.${i}.pdfAnalysis.text`);if(p.status!=='ready'||!(p.pages>0)||p.processed<p.pages||p.ocrLow>0||p.stopReason==='text-limit')c.pdfTextIncomplete++;}
  }
 });
 return {...result,status:result.findings.length?'review':c.truncated||c.pdfTextMissing||c.pdfTextIncomplete||c.imagesNotInspected?'incomplete':'no_text_alert'};
}
// F8.1A : restriction globale et persistante d'un fichier, distincte de la compression.
// Diagnostic indicatif : ne constitue ni une validation juridique ni une analyse antivirus.
export function rgpdReviewRequired(report){return report.status!=='no_text_alert';}
export function rgpdReviewDecision(report,ack,token){
 if(!rgpdReviewRequired(report))return null;
 if(!ack||ack.token!==token||ack.checked!==true)fail(409,'Contrôle RGPD à confirmer sur cette version exacte.');
 const reason=typeof ack.reason==='string'?str(ack.reason,500):'';
 if(report.findings.length&&reason.length<10)fail(400,'Justifiez la diffusion des données signalées, sans recopier de données personnelles.');
 return {reason:reason||'Vérification manuelle des éléments non analysés.',version:report.version};
}
async function rgpdReviewContext(raw,scope){
 const report=rgpdInspectPayload(JSON.parse(raw));
 return {...report,token:await digest(JSON.stringify([scope,raw,report.version]))};
}
const PRIVATE_MEDIA_PREFIX='rgpd:private-media:';
const PRIVATE_HASH_PREFIX='rgpd:private-sha256:';
// Une copie optimisée et son original font partie du même groupe de confidentialité.
// UNION (et non UNION ALL) termine la fermeture même en présence de cycles.
export const RESTRICTED_CTE=`WITH RECURSIVE linked(id,sha) AS (
 SELECT id,sha256 FROM media UNION SELECT media_id,sha256 FROM media_copies
 UNION SELECT child.id,parent.sha256 FROM metadata d JOIN media child ON child.id=substr(d.key,length('rgpd:derived:')+1,36) JOIN media parent ON parent.id=substr(d.key,-36) WHERE d.key LIKE 'rgpd:derived:%'
 UNION SELECT m.id,json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.original.sha256') FROM media m JOIN metadata j ON j.key='rgpd:promotion:'||m.id
 WHERE m.mime='application/pdf' AND m.processing='ready' AND json_valid(j.value) AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.format')='srm-promotion-journal-v1'
 AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.id')=m.id AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.phase') IN ('promoted-pending-object-cleanup','complete')
 AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.final.key')=m.object_key AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.final.sha256')=m.sha256 AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.final.size')=m.size
 AND length(json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.original.sha256'))=64 AND json_extract(CASE WHEN json_valid(j.value) THEN j.value ELSE '{}' END,'$.original.sha256') NOT GLOB '*[^a-f0-9]*'
), seeds(sha) AS (
 SELECT substr(key,length('rgpd:private-sha256:')+1) FROM metadata WHERE key LIKE 'rgpd:private-sha256:%'
 UNION SELECT l.sha FROM linked l JOIN metadata m ON m.key='rgpd:private-media:'||l.id
), blocked(sha) AS (
 SELECT sha FROM seeds
 UNION SELECT y.sha FROM blocked b JOIN linked x ON x.sha=b.sha JOIN linked y ON y.id=x.id
)`;
export const RESTRICTED_IDS=RESTRICTED_CTE+" SELECT id FROM linked WHERE sha IN (SELECT sha FROM blocked) UNION SELECT substr(key,length('rgpd:private-media:')+1) AS id FROM metadata WHERE key LIKE 'rgpd:private-media:%'";
async function hasRestrictionSeeds(db){return !!await first(db,"SELECT 1 AS yes FROM metadata WHERE key LIKE 'rgpd:private-media:%' OR key LIKE 'rgpd:private-sha256:%' LIMIT 1")}
async function isRestrictedMedia(db,id){if(!await hasRestrictionSeeds(db))return false;return !!(await first(db,'SELECT id FROM ('+RESTRICTED_IDS+') WHERE id=? LIMIT 1',id))}
async function isRestrictedHash(db,sha){if(!await hasRestrictionSeeds(db))return false;return !!(await first(db,RESTRICTED_CTE+' SELECT sha FROM blocked WHERE sha=? LIMIT 1',sha))}
async function restrictedMediaSet(db){return await hasRestrictionSeeds(db)?new Set((await rows(db,RESTRICTED_IDS)).map(x=>x.id)):new Set()}
const RETIRED_HASH_PREFIX='rgpd:retired-sha256:';
async function assertUnrestrictedHash(db,sha){if(await isRestrictedHash(db,sha)||await first(db,'SELECT key FROM metadata WHERE key=?',RETIRED_HASH_PREFIX+sha))fail(409,'Fichier identique à un document retiré de la diffusion ou à un original éliminé. Déposez une version réellement corrigée.');}
// Registre minimal, sans noms de fichiers, contenu OCR ni identité des agents.
export function validPromotionProof(p){
 const id=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,hash=/^[a-f0-9]{64}$/;
 return !!(p&&typeof p.id==='string'&&id.test(p.id)&&typeof p.originalHash==='string'&&hash.test(p.originalHash)&&typeof p.finalHash==='string'&&hash.test(p.finalHash)&&p.originalHash!==p.finalHash&&Number.isSafeInteger(p.originalSize)&&Number.isSafeInteger(p.finalSize)&&p.finalSize>0&&p.originalSize>p.finalSize);
}
export function unionPromotionProofs(registries){
 const out=new Map();
 for(const r of registries)for(const p of r.promotions||[]){
  if(!validPromotionProof(p))throw Error('Correspondance de promotion invalide.');
  const clean={id:p.id,originalHash:p.originalHash,finalHash:p.finalHash,originalSize:p.originalSize,finalSize:p.finalSize};
  out.set(JSON.stringify(clean),clean);
  if(out.size>100000)throw Error('Trop de correspondances de promotion.');
 }
 return [...out.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(x=>x[1]);
}
export function restoreRegistryFromTables(tables,generatedAt){
 const keys=new Set((tables.metadata||[]).map(x=>x.key)),idPrefix='rgpd:private-media:',hashPrefix='rgpd:private-sha256:',retiredPrefix='rgpd:retired-sha256:',derivedPrefix='rgpd:derived:';
 const ids=[...keys].filter(k=>k.startsWith(idPrefix)).map(k=>k.slice(idPrefix.length)),hashes=new Set([...keys].filter(k=>k.startsWith(hashPrefix)).map(k=>k.slice(hashPrefix.length))),retired=[...keys].filter(k=>k.startsWith(retiredPrefix)).map(k=>k.slice(retiredPrefix.length));
 const byId=new Map(),byHash=new Map(),media=new Map((tables.media||[]).map(m=>[m.id,m.sha256]));
 const add=(id,hash)=>{if(!byId.has(id))byId.set(id,new Set());byId.get(id).add(hash);if(!byHash.has(hash))byHash.set(hash,new Set());byHash.get(hash).add(id);};
 for(const [id,hash] of media)add(id,hash);
 for(const c of tables.media_copies||[])add(c.media_id,c.sha256);
 for(const k of keys)if(k.startsWith(derivedPrefix)){const pair=k.slice(derivedPrefix.length).split(':');if(pair.length===2&&media.has(pair[0])&&media.has(pair[1]))add(pair[0],media.get(pair[1]));}
 for(const [id,entry] of promotedMediaMap(tables.media||[],tables.metadata||[]))add(id,entry.journal.original.sha256);
 for(const id of ids)for(const h of byId.get(id)||[])hashes.add(h);
 const queue=[...hashes],seenIds=new Set();
 for(let i=0;i<queue.length;i++)for(const id of byHash.get(queue[i])||[]){if(seenIds.has(id))continue;seenIds.add(id);for(const h of byId.get(id)||[])if(!hashes.has(h)){hashes.add(h);queue.push(h);}}
 const proofs=[];
 for(const [id,entry] of promotedMediaMap(tables.media||[],tables.metadata||[])){
  const j=entry.journal,p={id,originalHash:j.original.sha256,finalHash:j.final.sha256,originalSize:j.original.size,finalSize:j.final.size};
  if(validPromotionProof(p)&&retired.includes(p.originalHash))proofs.push(p);
 }
 const promotions=unionPromotionProofs([{promotions:proofs}]);
 const withdrawnFeedbackIds=[...keys].filter(k=>k.startsWith('rgpd:feedback-withdrawn:')).map(k=>k.slice('rgpd:feedback-withdrawn:'.length)).sort();
 return {format:'srm-restore-registry-v1',generatedAt,restrictedIds:ids.sort(),restrictedHashes:[...hashes].sort(),retiredHashes:retired.sort(),...(promotions.length?{promotions}:{}),...(withdrawnFeedbackIds.length?{withdrawnFeedbackIds}:{})};
}
export function validateRestoreRegistry(registry){
 const fail=()=>{throw Error('Registre RGPD invalide.');};
 if(!registry||registry.format!=='srm-restore-registry-v1'||typeof registry.generatedAt!=='string'||!Number.isFinite(Date.parse(registry.generatedAt)))fail();
 for(const [name,re] of [['restrictedIds',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/],['restrictedHashes',/^[a-f0-9]{64}$/],['retiredHashes',/^[a-f0-9]{64}$/]]){
  const v=registry[name];if(!Array.isArray(v)||v.length>100000||v.some(x=>typeof x!=='string'||!re.test(x))||new Set(v).size!==v.length)fail();
 }
 if(registry.withdrawnFeedbackIds!==undefined&&(!Array.isArray(registry.withdrawnFeedbackIds)||registry.withdrawnFeedbackIds.length>100000||registry.withdrawnFeedbackIds.some(x=>typeof x!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x))||new Set(registry.withdrawnFeedbackIds).size!==registry.withdrawnFeedbackIds.length))fail();
 if(registry.promotions!==undefined&&(!Array.isArray(registry.promotions)||registry.promotions.length>100000||registry.promotions.some(p=>!validPromotionProof(p)||!registry.retiredHashes.includes(p.originalHash))))fail();
 return true;
}
export function assertRestoreRegistry(tables,registry){
 validateRestoreRegistry(registry);
 const current=restoreRegistryFromTables(tables,registry.generatedAt),missing=[];
 for(const name of ['restrictedIds','restrictedHashes','retiredHashes']){const present=new Set(current[name]);for(const x of registry[name])if(!present.has(x))missing.push(name);}
 const withdrawn=new Set(current.withdrawnFeedbackIds||[]);for(const id of registry.withdrawnFeedbackIds||[])if(!withdrawn.has(id))missing.push('withdrawnFeedbackIds');
 if((tables.metadata||[]).some(x=>x.key.startsWith('feedback:')&&withdrawn.has(x.key.slice('feedback:'.length))))throw Error('Sauvegarde contenant un avis retiré. Restauration bloquée.');
 if(missing.length)throw Error('Sauvegarde antérieure au registre RGPD : restrictions ou retraits manquants. Restauration bloquée.');
 const retired=new Set([...registry.retiredHashes,...current.retiredHashes]);
 if([...(tables.media||[]),...(tables.media_copies||[])].some(m=>retired.has(m.sha256)))throw Error('Sauvegarde contenant un original retiré définitivement. Restauration bloquée.');
 return true;
}
// Restauration sélective : le contrôle strict reste une postcondition.
export function recoverPromotedCopies(tables,registry){
 const proofById=new Map(),conflicts=new Set(),privateIds=new Set(registry.restrictedIds),privateHashes=new Set(registry.restrictedHashes),retired=new Set(registry.retiredHashes);
 for(const p of unionPromotionProofs([registry])){if(proofById.has(p.id))conflicts.add(p.id);else proofById.set(p.id,p);}
 const copies=new Map(tables.media_copies.map(c=>[c.media_id,c])),metadata=new Map(tables.metadata.map(x=>[x.key,x])),recovered=[],excluded=[],used=new Set();
 const media=tables.media.map(m=>{
  const p=proofById.get(m.id),c=copies.get(m.id);
  if(!p||conflicts.has(m.id)||privateIds.has(m.id)||privateHashes.has(p.originalHash)||privateHashes.has(p.finalHash)||!retired.has(p.originalHash)||retired.has(p.finalHash)||m.mime!=='application/pdf'||m.sha256!==p.originalHash||m.size!==p.originalSize||!c||c.status!=='approved'||!c.approved_at||!c.approved_by||c.sha256!==p.finalHash||c.size!==p.finalSize||!/^optimized\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(c.object_key)||!/^originals\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(m.object_key)||metadata.has('rgpd:promotion:'+m.id))return m;
  const j={format:'srm-promotion-journal-v1',id:m.id,phase:'complete',original:{key:m.object_key,sha256:m.sha256,size:m.size},final:{key:c.object_key,sha256:c.sha256,size:c.size},at:registry.generatedAt,recoveredFromBackup:true};
  metadata.set('rgpd:promotion:'+m.id,{key:'rgpd:promotion:'+m.id,value:JSON.stringify(j)});
  used.add(m.id);recovered.push({id:m.id,key:c.object_key,sha256:c.sha256});excluded.push({id:m.id,key:m.object_key,sha256:m.sha256,disposition:'retired-excluded'});
  return {...m,object_key:c.object_key,sha256:c.sha256,size:c.size,processing:'ready'};
 });
 return {tables:{...tables,media,media_copies:tables.media_copies.filter(c=>!used.has(c.media_id)),metadata:[...metadata.values()]},recovered,excluded};
}
export function reconcileRestoreSnapshot(tables,registry,covers=[],coverHashes={}){
 validateRestoreRegistry(registry);
 const metadata=new Map(tables.metadata.map(x=>[x.key,{...x}]));
 const prefixes={restrictedIds:'rgpd:private-media:',restrictedHashes:'rgpd:private-sha256:',retiredHashes:'rgpd:retired-sha256:'};
 function persist(reg){
  for(const [field,prefix] of Object.entries(prefixes))for(const x of reg[field]){
   const key=prefix+x;
   if(!metadata.has(key))metadata.set(key,{key,value:JSON.stringify(field==='restrictedIds'?{reason:'restore-registry'}: {restricted:true})});
  }
 }
 persist(registry);
 const withdrawnFeedbackIds=new Set([...(registry.withdrawnFeedbackIds||[]),...Array.from(metadata.keys()).filter(k=>k.startsWith('rgpd:feedback-withdrawn:')).map(k=>k.slice('rgpd:feedback-withdrawn:'.length))]);
 for(const id of withdrawnFeedbackIds){const key='rgpd:feedback-withdrawn:'+id,old=metadata.get(key),feedback=metadata.get('feedback:'+id);let submittedDay=null;try{const day=JSON.parse(old?.value||'{}').submittedDay;if(validFeedbackDay(day))submittedDay=day;}catch{}try{const day=JSON.parse(feedback?.value||'{}').date?.slice(0,10);if(!submittedDay&&validFeedbackDay(day))submittedDay=day;}catch{}metadata.delete('feedback:'+id);metadata.set(key,{key,value:JSON.stringify({withdrawn:true,...(submittedDay?{submittedDay}:{})})});}
 // Expand confidentiality through independently recorded equivalences before recovery.
 let merged=mergeRestoreRegistries([registry,restoreRegistryFromTables({...tables,metadata:[...metadata.values()]},registry.generatedAt)],registry.generatedAt);
 const privateHashes=new Set(merged.restrictedHashes),privateIds=new Set(merged.restrictedIds);
 // Include external proof edges in the same transitive closure as known media.
 const byHash=new Map(),edges=merged.promotions||[];
 for(const p of edges)for(const h of [p.originalHash,p.finalHash]){if(!byHash.has(h))byHash.set(h,[]);byHash.get(h).push(p);}
 for(const p of edges)if(privateIds.has(p.id)){privateHashes.add(p.originalHash);privateHashes.add(p.finalHash);}
 let previous=-1;
 while(previous!==privateHashes.size){
  previous=privateHashes.size;const queue=[...privateHashes];
  for(let i=0;i<queue.length;i++)for(const p of byHash.get(queue[i])||[])for(const h of [p.originalHash,p.finalHash])if(!privateHashes.has(h)){privateHashes.add(h);queue.push(h);}
  persist({...merged,restrictedHashes:[...privateHashes]});
  const local=restoreRegistryFromTables({...tables,metadata:[...metadata.values()]},registry.generatedAt);
  for(const h of local.restrictedHashes)privateHashes.add(h);
  if(privateHashes.size>100000)throw Error('Fermeture de confidentialité trop volumineuse.');
 }
 merged=mergeRestoreRegistries([merged,restoreRegistryFromTables({...tables,metadata:[...metadata.values()]},registry.generatedAt)],registry.generatedAt);persist(merged);
 const recovery=recoverPromotedCopies({...tables,metadata:[...metadata.values()]},merged);
 tables=recovery.tables;for(const x of tables.metadata)metadata.set(x.key,x);
 const restrictedIds=new Set(merged.restrictedIds),restrictedHashes=new Set(merged.restrictedHashes),retired=new Set(merged.retiredHashes),affected=new Set(restrictedIds),excluded=[...recovery.excluded],neutralized=[],affectedHashes=new Set([...restrictedHashes,...retired]);
 // Retired bytes must not enter the restored instance. When an ID has a
 // problematic original or derivative, quarantine its whole version family.
 for(const m of tables.media)if(restrictedHashes.has(m.sha256)||retired.has(m.sha256))affected.add(m.id);
 for(const c of tables.media_copies)if(restrictedHashes.has(c.sha256)||retired.has(c.sha256))affected.add(c.media_id);
 const noteFile=(key,id,sha)=>excluded.push({key,id,sha256:sha||null,disposition:retired.has(sha)?'retired-excluded':'quarantine-in-source'});
 for(const m of tables.media)if(affected.has(m.id))noteFile(m.object_key,m.id,m.sha256);
 for(const c of tables.media_copies)if(affected.has(c.media_id))noteFile(c.object_key,c.media_id,c.sha256);
 const retainedCovers=covers.filter(c=>{const id=c.key.slice(15,-4),sha=coverHashes[c.key];if(affected.has(id)||restrictedHashes.has(sha)||retired.has(sha)){noteFile(c.key,id,sha);return false;}return true;});
 function referencesAffected(raw){
  if(typeof raw!=='string')return false;
  const tokens=raw.match(/[a-f0-9]{64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/gi)||[];
  return tokens.some(t=>affected.has(t.toLowerCase())||affectedHashes.has(t.toLowerCase()));
 }
 // A payload may contain editorial text copied from OCR. Do not retain
 // any of that payload when linked to a quarantined or retired file.
 function cleanRecord(row,table){
  const before=JSON.parse(row.payload),canonical=canonicalPromotedPayload(before,validPromotions),raw=canonical===before?row.payload:JSON.stringify(canonical);
  if(!referencesAffected(raw)&&!referencesAffected(row.reason))return {...row,payload:raw};
  const item=row.item_id,kind=row.kind,notice='Contenu temporairement indisponible — contrôle documentaire requis.';
  let payload={id:item,title:'Contenu à vérifier',body:notice,kind:'',published:false,attachments:[],blocks:[],url:'',date:'',end:'',place:'',phone:'',email:''};
  if(kind==='pages')payload={body:notice,url:'',attachments:[],blocks:[]};
  if(kind==='settings')payload={name:'Saint-Romain-la-Motte',headline:'Site communal',tagline:'',intro:notice,address:'',phone:'',email:'',hours:'',attachments:[],blocks:[]};
  if(kind==='alert')payload={title:'',body:'',active:false,attachments:[],blocks:[]};
  neutralized.push({table,kind,itemId:item,...(row.revision!==undefined?{revision:row.revision}:{}),...(table==='proposals'?{proposalId:row.id}:{})});
  const out={...row,payload:JSON.stringify(payload)};
  if(table==='proposals'){
   if(['draft','pending'].includes(row.status))out.status='refused';
   out.reason='Restauration : contenu à contrôler (RGPD).';
  }
  return out;
 }
 const validPromotions=promotedMediaMap(tables.media,[...metadata.values()]);
 for(const [id,entry] of validPromotions)if(affected.has(id)||!retired.has(entry.journal.original.sha256)||restrictedHashes.has(entry.journal.original.sha256)||tables.media_copies.some(c=>c.media_id===id))validPromotions.delete(id);
 const result={...tables,media:tables.media.filter(m=>!affected.has(m.id)),media_copies:tables.media_copies.filter(c=>!affected.has(c.media_id)),
  documents:tables.documents.map(r=>cleanRecord(r,'documents')),revisions:tables.revisions.map(r=>cleanRecord(r,'revisions')),proposals:tables.proposals.map(r=>cleanRecord(r,'proposals')),
  metadata:[...metadata.values()].filter(x=>x.key.startsWith('rgpd:feedback-withdrawn:')||Object.values(prefixes).some(p=>x.key.startsWith(p))||x.key.startsWith('rgpd:derived:')||(x.key.startsWith('rgpd:promotion:')&&validPromotions.has(x.key.slice('rgpd:promotion:'.length)))||!referencesAffected(x.key+'\n'+x.value))};
 assertRestoreRegistry(result,merged);
 return {tables:result,covers:retainedCovers,report:{format:'srm-restore-reconciliation-v1',registryGeneratedAt:registry.generatedAt,excluded,neutralized,recovered:recovery.recovered,retainedMedia:result.media.length,retainedCopies:result.media_copies.length}};
}
export function mergeRestoreRegistries(registries,generatedAt){
 const fields=['restrictedIds','restrictedHashes','retiredHashes'],sets=Object.fromEntries(fields.map(k=>[k,new Set()]));
 for(const r of registries){validateRestoreRegistry(r);for(const k of fields)for(const x of r[k])sets[k].add(x);}
 const promotions=unionPromotionProofs(registries),withdrawnFeedbackIds=[...new Set(registries.flatMap(r=>r.withdrawnFeedbackIds||[]))].sort();const result={format:'srm-restore-registry-v1',generatedAt,...Object.fromEntries(fields.map(k=>[k,[...sets[k]].sort()])),...(promotions.length?{promotions}:{}),...(withdrawnFeedbackIds.length?{withdrawnFeedbackIds}:{})};validateRestoreRegistry(result);return result;
}
async function currentRestoreRegistry(db){
 const result=await db.batch([query(db,"SELECT key,value FROM metadata WHERE key LIKE 'rgpd:private-media:%' OR key LIKE 'rgpd:private-sha256:%' OR key LIKE 'rgpd:retired-sha256:%' OR key LIKE 'rgpd:derived:%' OR key LIKE 'rgpd:promotion:%' OR key LIKE 'rgpd:feedback-withdrawn:%'"),query(db,'SELECT id,sha256,mime,processing,object_key,size FROM media'),query(db,'SELECT media_id,sha256 FROM media_copies')]);
 if(result.length!==3||result.some(r=>!Array.isArray(r.results)))fail(503,'Registre indisponible.');
 const tables={metadata:result[0].results,media:result[1].results,media_copies:result[2].results};
 const registry=restoreRegistryFromTables(tables,now());
 assertRestoreRegistry(tables,registry);
 return registry;
}
// Content-addressed snapshots in a separate private store. Identical state
// writes identical bytes; concurrent or older snapshots cannot replace newer ones.
const REGISTRY_PREFIX='srm-registry/v1/';
function canonicalRegistry(registry){return mergeRestoreRegistries([registry],'1970-01-01T00:00:00.000Z');}
export async function syncIndependentRegistry(env){
 if(!env.RGPD_REGISTRY||env.RGPD_REGISTRY===env.MEDIA)return {configured:false,synced:false};
 const reg=canonicalRegistry(await currentRestoreRegistry(env.DB)),raw=JSON.stringify(reg),hash=await digest(raw),key=REGISTRY_PREFIX+hash+'.json';
 const existing=await env.RGPD_REGISTRY.get(key);
 if(existing){if(await existing.text()!==raw)throw Error('Registre indépendant : empreinte incohérente.');}
 else {await env.RGPD_REGISTRY.put(key,raw,{httpMetadata:{contentType:'application/json'}});const verify=await env.RGPD_REGISTRY.get(key);if(!verify||await verify.text()!==raw)throw Error('Registre indépendant non vérifié.');}
 return {configured:true,synced:true,hash};
}
async function independentRegistryUnion(env,local){
 if(!env.RGPD_REGISTRY)return local;
 if(env.RGPD_REGISTRY===env.MEDIA)throw Error('Le registre doit être séparé du stockage média.');
 const fields=['restrictedIds','restrictedHashes','retiredHashes'],sets=Object.fromEntries(fields.map(k=>[k,new Set(local[k])]));let cursor,count=0,promotions=unionPromotionProofs([local]);const withdrawnFeedbackIds=new Set(local.withdrawnFeedbackIds||[]);
 do{
  const page=await env.RGPD_REGISTRY.list({prefix:REGISTRY_PREFIX,limit:100,...(cursor?{cursor}:{})});
  for(const item of page.objects){
   if(++count>5000||!/^srm-registry\/v1\/[a-f0-9]{64}\.json$/.test(item.key)||item.size>20000000)throw Error('Inventaire du registre indépendant invalide.');
   const object=await env.RGPD_REGISTRY.get(item.key);if(!object)throw Error('Registre indépendant incomplet.');
   const raw=await object.text();if(await digest(raw)!==item.key.slice(REGISTRY_PREFIX.length,-5))throw Error('Empreinte du registre indépendant invalide.');
   const reg=JSON.parse(raw);validateRestoreRegistry(reg);promotions=unionPromotionProofs([{promotions},reg]);for(const id of reg.withdrawnFeedbackIds||[])withdrawnFeedbackIds.add(id);if(withdrawnFeedbackIds.size>100000)throw Error('Registre de retrait des avis trop volumineux.');for(const field of fields){for(const x of reg[field])sets[field].add(x);if(sets[field].size>100000)throw Error('Registre indépendant trop volumineux.');}
  }
  cursor=page.truncated?page.cursor:null;if(page.truncated&&!cursor)throw Error('Pagination du registre indépendante incomplète.');
 }while(cursor);
 return mergeRestoreRegistries([{format:'srm-restore-registry-v1',generatedAt:now(),...Object.fromEntries(fields.map(k=>[k,[...sets[k]]])),...(promotions.length?{promotions}:{}),...(withdrawnFeedbackIds.size?{withdrawnFeedbackIds:[...withdrawnFeedbackIds]}:{})}],now());
}
async function exportRestoreRegistry(env,user){
 admin(user);const local=await currentRestoreRegistry(env.DB);
 const registry=await independentRegistryUnion(env,local);
 return json(registry,200,{'Content-Disposition':'attachment; filename="srm-registre-retraits.json"'});
}
async function registrySyncStatus(env,user){
 admin(user);if(!env.RGPD_REGISTRY||env.RGPD_REGISTRY===env.MEDIA)return json({configured:false,synced:false});
 try{const local=await currentRestoreRegistry(env.DB),union=await independentRegistryUnion(env,local),canonical=canonicalRegistry(local),key=REGISTRY_PREFIX+await digest(JSON.stringify(canonical))+'.json',stored=await env.RGPD_REGISTRY.get(key);
 return json({configured:true,synced:!!stored&&await stored.text()===JSON.stringify(canonical),historicalRestrictionsMissingFromDB:JSON.stringify(canonicalRegistry(union))!==JSON.stringify(canonical)});
 }catch{return json({configured:true,synced:false,error:'Registre indépendant indisponible ou invalide.'});}
}

export function filterRestrictedMedia(payload,restricted){
 if(!payload||typeof payload!=='object'||!Array.isArray(payload.attachments))return payload;
 const removed=new Set(payload.attachments.filter(a=>restricted.has(a?.id)).map(a=>a.id));
 if(!removed.size)return payload;
 const out={...payload,attachments:payload.attachments.filter(a=>!removed.has(a?.id))};
 if(Array.isArray(payload.blocks))out.blocks=payload.blocks.flatMap(b=>{
  if(removed.has(b?.mediaId))return [];
  if(Array.isArray(b?.mediaIds)){const mediaIds=b.mediaIds.filter(id=>!removed.has(id));return mediaIds.length?[{...b,mediaIds}]:[];}
  return [b];
 });
 return out;
}
async function assertPublishableMedia(db,payload){
 const ids=(payload?.attachments||[]).map(a=>a.id);
 if(!ids.length)return;
 const restricted=await restrictedMediaSet(db);
 if(ids.some(id=>restricted.has(id)))fail(409,'Document confidentiel ou en quarantaine : remplacez la pièce jointe par sa version publiable.');
}
async function restrictMedia(env,user,b){
 const db=env.DB;
 admin(user);const id=mediaId(b.id);
 if(!await first(db,'SELECT id FROM media WHERE id=?',id))fail(404,'Fichier introuvable.');
 const reason=b.reason;
 if(!['privacy','suspected-threat','publication-rights','legal-review'].includes(reason))fail(400,'Motif de restriction requis.');
 const stamp=now(),key=PRIVATE_MEDIA_PREFIX+id,value=JSON.stringify({reason,at:stamp,actor:user.id});
 // La restriction ne supprime aucun fichier et ne décide pas de son sort archivistique.
 const result=await db.batch([query(db,"INSERT INTO audit(id,actor,action,target,created_at) SELECT ?,?,'rgpd:media-restricted',?,? WHERE NOT EXISTS(SELECT 1 FROM metadata WHERE key=?)",uuid(),user.id,id,stamp,key),query(db,'INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)',key,value),query(db,RESTRICTED_CTE+" INSERT OR IGNORE INTO metadata(key,value) SELECT 'rgpd:private-sha256:'||sha,? FROM blocked",JSON.stringify({restricted:true}))]);
 let registrySync;try{registrySync=await syncIndependentRegistry(env);}catch{registrySync={configured:!!env.RGPD_REGISTRY,synced:false};}
 return json({ok:true,id,restricted:true,changed:changed(result[1]),registrySync});
}
// Métadonnées canoniques des PDF promus : aucun changement des révisions stockées.
export function verifiedPromotion(m,j){
 return !!(m&&j&&m.mime==='application/pdf'&&m.processing==='ready'&&j.format==='srm-promotion-journal-v1'&&j.id===m.id&&['promoted-pending-object-cleanup','complete'].includes(j.phase)&&j.final?.key===m.object_key&&j.final?.sha256===m.sha256&&j.final?.size===m.size&&/^[a-f0-9]{64}$/.test(m.sha256)&&/^[a-f0-9]{64}$/.test(j.original?.sha256||'')&&j.original.sha256!==m.sha256);
}
export function promotedMediaMap(media,metadata){
 const byId=new Map(media.map(m=>[m.id,m])),out=new Map();
 for(const x of metadata){if(!x.key.startsWith('rgpd:promotion:'))continue;const id=x.key.slice('rgpd:promotion:'.length),m=byId.get(id);let j;try{j=JSON.parse(x.value)}catch{continue}
  if(verifiedPromotion(m,j))out.set(id,{media:m,journal:j});
 }
 return out;
}
export function canonicalPromotedPayload(payload,promoted){
 if(!payload||!Array.isArray(payload.attachments)||!promoted.size)return payload;
 let changed=false;
 const attachments=payload.attachments.map(a=>{const entry=promoted.get(a?.id);if(!entry)return a;
  const {media:m,journal:j}=entry;
  // Never apply to an unrelated version under the same ID. Older payloads
  // may lack sha256; these still refer to the current stable media identity.
  if(a.sha256&&![j.original.sha256,m.sha256].includes(a.sha256))return a;
  const {optimized,sha256,size,processing,url,name,mime,type,...rest}=a;
  changed=true;return {...rest,id:m.id,name:m.name,type:'pdf',mime:m.mime,size:m.size,sha256:m.sha256,processing:m.processing,url:'/media/'+m.id,finalized:true};
 });
 return changed?{...payload,attachments}:payload;
}
async function loadPromotedMedia(db){
 const records=await rows(db,"SELECT m.*,j.key AS journal_key,j.value AS journal_value FROM metadata j CROSS JOIN media m ON m.id=substr(j.key,length('rgpd:promotion:')+1) WHERE j.key LIKE 'rgpd:promotion:%'");
 return promotedMediaMap(records,records.map(r=>({key:r.journal_key,value:r.journal_value})));
}
async function promotedMediaEntry(db,m){
 const row=await first(db,'SELECT value FROM metadata WHERE key=?','rgpd:promotion:'+m.id);
 if(!row)return null;
 let journal;try{journal=JSON.parse(row.value)}catch{return null}
 return verifiedPromotion(m,journal)?{media:m,journal}:null;
}
function publicAttachments(p){if(!Array.isArray(p.attachments))return p;return {...p,attachments:p.attachments.map(a=>{const {pdfAnalysis,optimized,...rest}=a;return pdfAnalysis?.index===true?{...rest,pdfAnalysis:{index:true,text:pdfAnalysis.text}}:rest})}}
async function publicData(db){const restricted=await restrictedMediaSet(db),promoted=await loadPromotedMedia(db),{value:cms}=await cmsRecord(db),structure=cmsPublic(cms),visible=new Set((structure?.nodes||[]).map(x=>x.id));const result={pages:{},news:[],events:[],docs:[],assos:[],settings:{},alert:{},version:1,structure};for(const r of await rows(db,"SELECT kind,item_id,payload FROM documents WHERE coalesce(json_extract(payload,'$.deleted'),0)=0 AND (kind IN ('pages','settings','alert') OR json_extract(payload,'$.published')=1) ORDER BY kind,item_id")){const p=publicAttachments(canonicalPromotedPayload(filterRestrictedMedia(JSON.parse(r.payload),restricted),promoted));if(r.kind==='pages'){if(!CMS_CUSTOM.test(r.item_id)||visible.has(r.item_id))result.pages[r.item_id]=p;}else if(lists.includes(r.kind))result[r.kind].push(p);else result[r.kind]=p}if(structure?.appearance){const ids=cmsPublicImages(result);for(const field of ['logoMediaId','heroMediaId'])if(!ids.has(structure.appearance[field]))structure.appearance[field]='';for(const field of ['homeLinks','footerLinks'])if(Array.isArray(structure.appearance[field]))structure.appearance[field]=structure.appearance[field].filter(id=>visible.has(id));}return result}
async function associations(db){return (await rows(db,"SELECT item_id,payload FROM documents WHERE kind='assos' AND json_extract(payload,'$.published')=1")).map(r=>({id:r.item_id,...JSON.parse(r.payload)})).filter(x=>/^Association(?:$| · )/.test(x.kind||'')).map(x=>({id:x.id,title:x.title}))}
async function current(db,k,id){return first(db,'SELECT kind,item_id,revision,payload,modified_at FROM documents WHERE kind=? AND item_id=?',k,id)}
function allowed(u,k,id,exists){if(u.role==='admin')return true;if(u.role==='team')return ['news','events','docs'].includes(k)&&!exists;if(u.role==='association')return k==='assos'?id===u.association_id:['news','events'].includes(k)&&!exists;return false}
// V3.17: composition optionnelle, les médias restent dans attachments.
function cleanPageBlocks(blocks,attachments=[],draft=false){
 if(!Array.isArray(blocks)||blocks.length>60)fail(400,'60 blocs maximum par page.');
 const media=new Map(attachments.map(a=>[a.id,a]));let refs=0,chars=0;
 const ref=(id,type,required=true)=>{if((id===''||id==null)&&draft&&!required)return '';id=mediaId(id);if(media.get(id)?.type!==type)fail(400,'Le fichier du bloc doit être joint à cette page et du bon type.');if(++refs>240)fail(400,'240 références médias maximum dans les blocs.');return id};
 const many=(ids,type)=>{if(!Array.isArray(ids)||ids.length>60)fail(400,'Liste de fichiers invalide.');const result=[...new Set(ids)].map(id=>ref(id,type));if(!draft&&!result.length)fail(400,'Sélectionnez au moins un fichier dans chaque galerie ou bloc de documents.');return result};
 const text=v=>{const t=str(v??'',60000);chars+=t.length;if(chars>60000)fail(400,'Le texte cumulé des blocs dépasse 60 000 caractères.');return t};
 return blocks.map(b=>{if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Bloc invalide.');const type=b.type;switch(type){
 case 'text':return {type,text:text(b.text)};
 case 'image':return {type,mediaId:ref(b.mediaId,'image',false)};
 case 'split-left':case 'split-right':return {type,mediaId:ref(b.mediaId,'image',false),text:text(b.text)};
 case 'gallery':return {type,mediaIds:many(b.mediaIds,'image')};
 case 'documents':return {type,mediaIds:many(b.mediaIds,'pdf')};
 case 'link':{const label=str(b.label??'',180),href=url(b.url??'');if(!draft&&(!label||!href))fail(400,'Renseignez le libellé et l’adresse du lien.');chars+=label.length;if(chars>60000)fail(400,'Texte cumulé trop long.');return {type,label,url:href}}
 default:fail(400,'Type de bloc inconnu.');
 }});
}
function pageBlockText(blocks){return blocks.map(b=>b.text||b.label||'').filter(Boolean).join('\n\n')}
function normalizePageBlocks(payload,input,previous,draft){
 if(input.blocks===undefined&&previous.blocks===undefined)return payload;
 if(input.blocks===undefined&&input.body!==undefined&&input.body!==previous.body)fail(409,'Ce contenu utilise des blocs. Rechargez l’éditeur avant de le modifier.');
 const blocks=cleanPageBlocks(input.blocks===undefined?previous.blocks:input.blocks,payload.attachments||[],draft);
 payload.blocks=blocks;payload.body=str(pageBlockText(blocks),60000);return payload;
}
const editorialPageIds=new Set(["demarches","horaires","enfance","periscolaire","dechets","urbanisme","conseil","patrimoine","vie-locale","poste","mediatheque","eau","seniors","ccas","cme","tarifs","professionnels","acces","compostelle","balades","four","ormes","paysages","musee","fete-classes","comite","curieux","curieux-anciens","chanson","cartes","coutumes","population","agriculture","viticulture","ecole-histoire","mediatheque-histoire","eglise","patrimoine-autre","rn7","souvenirs","accessibilite","mentions","confidentialite","croix","grands-couverts","blason","cimetieres","chateaux","moulins","ponts","loup","quotidien","mairie","seances","documents","travaux","actualites","agenda","associations","village","histoire-patrimoine","localiti","plan-site","recherche"]);
function knownEditorialPage(id){if(editorialPageIds.has(id))return true;if(!/^seance-(cm|ccas|cme)-\d{4}-\d{2}-\d{2}$/.test(id))return false;const day=id.slice(-10),d=new Date(day+'T12:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===day}

const CMS_KEY='cms:structure:v1';
const CMS_DEFAULT_NODES=[{"id":"accueil","parent":"","title":"Accueil","menuTitle":"Accueil","model":"builtin","filter":"","hidden":false},{"id":"quotidien","parent":"","title":"Vie quotidienne","menuTitle":"Vie quotidienne","model":"builtin","filter":"","hidden":false},{"id":"demarches","parent":"quotidien","title":"Mes démarches","menuTitle":"Mes démarches","model":"builtin","filter":"","hidden":false},{"id":"horaires","parent":"quotidien","title":"Horaires et contact","menuTitle":"Horaires et contact","model":"builtin","filter":"","hidden":false},{"id":"enfance","parent":"quotidien","title":"École et enfance","menuTitle":"École et enfance","model":"builtin","filter":"","hidden":false},{"id":"periscolaire","parent":"enfance","title":"Périscolaire et centre de loisirs","menuTitle":"Périscolaire et centre de loisirs","model":"builtin","filter":"","hidden":false},{"id":"dechets","parent":"quotidien","title":"Déchets et environnement","menuTitle":"Déchets et environnement","model":"builtin","filter":"","hidden":false},{"id":"urbanisme","parent":"quotidien","title":"Urbanisme","menuTitle":"Urbanisme","model":"builtin","filter":"","hidden":false},{"id":"vie-locale","parent":"quotidien","title":"Vie locale et services","menuTitle":"Vie locale et services","model":"builtin","filter":"","hidden":false},{"id":"poste","parent":"vie-locale","title":"Agence postale","menuTitle":"Agence postale","model":"builtin","filter":"","hidden":false},{"id":"mediatheque","parent":"vie-locale","title":"Médiathèque","menuTitle":"Médiathèque","model":"builtin","filter":"","hidden":false},{"id":"eau","parent":"vie-locale","title":"Eau et assainissement","menuTitle":"Eau et assainissement","model":"builtin","filter":"","hidden":false},{"id":"seniors","parent":"vie-locale","title":"Seniors","menuTitle":"Seniors","model":"builtin","filter":"","hidden":false},{"id":"localiti","parent":"quotidien","title":"Application Localiti","menuTitle":"Application Localiti","model":"builtin","filter":"","hidden":false},{"id":"mairie","parent":"","title":"Votre mairie","menuTitle":"Mairie","model":"builtin","filter":"","hidden":false},{"id":"conseil","parent":"mairie","title":"Conseil municipal","menuTitle":"Conseil municipal","model":"builtin","filter":"","hidden":false},{"id":"seances","parent":"conseil","title":"Séances du conseil municipal","menuTitle":"Séances du conseil municipal","model":"builtin","filter":"","hidden":false},{"id":"cme","parent":"conseil","title":"Conseil municipal des enfants","menuTitle":"Conseil municipal des enfants","model":"builtin","filter":"","hidden":false},{"id":"ccas","parent":"mairie","title":"Action sociale – CCAS","menuTitle":"Action sociale – CCAS","model":"builtin","filter":"","hidden":false},{"id":"tarifs","parent":"mairie","title":"Tarifs communaux 2026–2027","menuTitle":"Tarifs communaux 2026–2027","model":"builtin","filter":"","hidden":false},{"id":"documents","parent":"mairie","title":"Documents municipaux","menuTitle":"Documents municipaux","model":"builtin","filter":"","hidden":false},{"id":"travaux","parent":"mairie","title":"Arrêtés et travaux en cours","menuTitle":"Arrêtés et travaux en cours","model":"builtin","filter":"","hidden":false},{"id":"actualites","parent":"","title":"Actualités","menuTitle":"Actualités","model":"builtin","filter":"","hidden":false},{"id":"agenda","parent":"","title":"Agenda","menuTitle":"Agenda","model":"builtin","filter":"","hidden":false},{"id":"associations","parent":"","title":"Annuaire","menuTitle":"Annuaire","model":"builtin","filter":"","hidden":false},{"id":"professionnels","parent":"associations","title":"Annuaire des professionnels","menuTitle":"Annuaire des professionnels","model":"builtin","filter":"","hidden":false},{"id":"village","parent":"","title":"Découvrir le village","menuTitle":"Le village","model":"builtin","filter":"","hidden":false},{"id":"histoire-patrimoine","parent":"village","title":"Histoire et patrimoine","menuTitle":"Histoire et patrimoine","model":"builtin","filter":"","hidden":false},{"id":"patrimoine","parent":"histoire-patrimoine","title":"Au fil de notre histoire","menuTitle":"Au fil de notre histoire","model":"builtin","filter":"","hidden":false},{"id":"theme-architecture","parent":"histoire-patrimoine","title":"Lieux et architecture","menuTitle":"Lieux et architecture","model":"group","filter":"","hidden":false},{"id":"chateaux","parent":"theme-architecture","title":"Les châteaux","menuTitle":"Les châteaux","model":"builtin","filter":"","hidden":false},{"id":"eglise","parent":"theme-architecture","title":"Église","menuTitle":"Église","model":"builtin","filter":"","hidden":false},{"id":"four","parent":"theme-architecture","title":"Four à chaux","menuTitle":"Four à chaux","model":"builtin","filter":"","hidden":false},{"id":"grands-couverts","parent":"theme-architecture","title":"Les grands couverts","menuTitle":"Les grands couverts","model":"builtin","filter":"","hidden":false},{"id":"croix","parent":"theme-architecture","title":"Les croix","menuTitle":"Les croix","model":"builtin","filter":"","hidden":false},{"id":"cimetieres","parent":"theme-architecture","title":"Les cimetières","menuTitle":"Les cimetières","model":"builtin","filter":"","hidden":false},{"id":"moulins","parent":"theme-architecture","title":"Les moulins","menuTitle":"Les moulins","model":"builtin","filter":"","hidden":false},{"id":"ponts","parent":"theme-architecture","title":"Les ponts","menuTitle":"Les ponts","model":"builtin","filter":"","hidden":false},{"id":"theme-memoire","parent":"histoire-patrimoine","title":"Mémoire du village","menuTitle":"Mémoire du village","model":"group","filter":"","hidden":false},{"id":"musee","parent":"theme-memoire","title":"Musée de Martelanche","menuTitle":"Musée de Martelanche","model":"builtin","filter":"","hidden":false},{"id":"cartes","parent":"theme-memoire","title":"Cartes postales anciennes","menuTitle":"Cartes postales anciennes","model":"builtin","filter":"","hidden":false},{"id":"souvenirs","parent":"theme-memoire","title":"Souvenirs de 1913 à 1919","menuTitle":"Souvenirs de 1913 à 1919","model":"builtin","filter":"","hidden":false},{"id":"ecole-histoire","parent":"theme-memoire","title":"Histoire de l’école","menuTitle":"Histoire de l’école","model":"builtin","filter":"","hidden":false},{"id":"mediatheque-histoire","parent":"theme-memoire","title":"Histoire de la médiathèque","menuTitle":"Histoire de la médiathèque","model":"builtin","filter":"","hidden":false},{"id":"population","parent":"theme-memoire","title":"Population","menuTitle":"Population","model":"builtin","filter":"","hidden":false},{"id":"rn7","parent":"theme-memoire","title":"Route nationale 7","menuTitle":"Route nationale 7","model":"builtin","filter":"","hidden":false},{"id":"theme-traditions","parent":"histoire-patrimoine","title":"Traditions et récits","menuTitle":"Traditions et récits","model":"group","filter":"","hidden":false},{"id":"blason","parent":"theme-traditions","title":"Armorials et blason","menuTitle":"Armorials et blason","model":"builtin","filter":"","hidden":false},{"id":"coutumes","parent":"theme-traditions","title":"Coutumes et rites","menuTitle":"Coutumes et rites","model":"builtin","filter":"","hidden":false},{"id":"chanson","parent":"theme-traditions","title":"Chanson du village","menuTitle":"Chanson du village","model":"builtin","filter":"","hidden":false},{"id":"loup","parent":"theme-traditions","title":"Le dernier loup","menuTitle":"Le dernier loup","model":"builtin","filter":"","hidden":false},{"id":"fete-classes","parent":"theme-traditions","title":"Fête des classes","menuTitle":"Fête des classes","model":"builtin","filter":"","hidden":false},{"id":"theme-terres","parent":"histoire-patrimoine","title":"Terres et paysages","menuTitle":"Terres et paysages","model":"group","filter":"","hidden":false},{"id":"viticulture","parent":"theme-terres","title":"Viticulture","menuTitle":"Viticulture","model":"builtin","filter":"","hidden":false},{"id":"agriculture","parent":"theme-terres","title":"Agriculture","menuTitle":"Agriculture","model":"builtin","filter":"","hidden":false},{"id":"ormes","parent":"theme-terres","title":"Les Ormes","menuTitle":"Les Ormes","model":"builtin","filter":"","hidden":false},{"id":"paysages","parent":"theme-terres","title":"Paysages","menuTitle":"Paysages","model":"builtin","filter":"","hidden":false},{"id":"promenades","parent":"village","title":"Se promener","menuTitle":"Se promener","model":"group","filter":"","hidden":false},{"id":"acces","parent":"promenades","title":"Plan et accès","menuTitle":"Plan et accès","model":"builtin","filter":"","hidden":false},{"id":"compostelle","parent":"promenades","title":"Chemin de Compostelle","menuTitle":"Chemin de Compostelle","model":"builtin","filter":"","hidden":false},{"id":"balades","parent":"promenades","title":"Circuits de randonnée","menuTitle":"Circuits de randonnée","model":"builtin","filter":"","hidden":false},{"id":"vie-village","parent":"village","title":"Vie du village","menuTitle":"Vie du village","model":"group","filter":"","hidden":false},{"id":"comite","parent":"vie-village","title":"Comité des fêtes","menuTitle":"Comité des fêtes","model":"builtin","filter":"","hidden":false},{"id":"archives","parent":"village","title":"Mémoire et archives","menuTitle":"Mémoire et archives","model":"group","filter":"","hidden":false},{"id":"curieux","parent":"archives","title":"P’tit Curieux – 2014 à 2025","menuTitle":"P’tit Curieux – 2014 à 2025","model":"builtin","filter":"","hidden":false},{"id":"curieux-anciens","parent":"archives","title":"P’tit Curieux – 2008 à 2013","menuTitle":"P’tit Curieux – 2008 à 2013","model":"builtin","filter":"","hidden":false},{"id":"infos","parent":"","title":"Informations du site","menuTitle":"Informations du site","model":"group","filter":"","hidden":false},{"id":"accessibilite","parent":"infos","title":"Accessibilité","menuTitle":"Accessibilité","model":"builtin","filter":"","hidden":false},{"id":"mentions","parent":"infos","title":"Mentions légales","menuTitle":"Mentions légales","model":"builtin","filter":"","hidden":false},{"id":"confidentialite","parent":"infos","title":"Confidentialité","menuTitle":"Confidentialité","model":"builtin","filter":"","hidden":false},{"id":"plan-site","parent":"infos","title":"Plan du site","menuTitle":"Plan du site","model":"builtin","filter":"","hidden":false},{"id":"recherche","parent":"infos","title":"Recherche","menuTitle":"Recherche","model":"builtin","filter":"","hidden":false}];
const CMS_MODELS=new Set(["free","portal","news","docs","events","assos","gallery","practical"]);
const CMS_LISTS=['news','events','docs','assos'];
const CMS_CATEGORY_ICONS=new Set(["none","info","leaf","calendar","file","people","school","culture","sport"]);
const CMS_THEMES=new Set(['default','blue','wine']);
const CMS_SECTIONS=['services','updates','municipal'];
const CMS_SOCIALS=['facebook','instagram','youtube','linkedin','x'];
const CMS_CUSTOM=/^page-[a-z0-9-]{1,70}$/;
function cmsDefault(){return {nodes:structuredClone(CMS_DEFAULT_NODES),categories:[],appearance:null}}
async function cmsRecord(db){const row=await first(db,'SELECT value FROM metadata WHERE key=?',CMS_KEY);return {row,value:row?JSON.parse(row.value):{revision:0,config:cmsDefault(),history:[],modifiedAt:null,summary:'Structure initiale'}}}
function cmsView(v){return {revision:v.revision,config:v.config,modifiedAt:v.modifiedAt,summary:v.summary,history:v.history.map(({revision,modifiedAt,summary})=>({revision,modifiedAt,summary}))}}
function cmsVisibleNodes(config){const byId=new Map(config.nodes.map(x=>[x.id,x]));return config.nodes.filter(node=>{let cur=node;const seen=new Set();while(cur){if(cur.hidden||cur.archived||seen.has(cur.id))return false;seen.add(cur.id);cur=byId.get(cur.parent)}return true})}
function cmsPublic(v){const nodes=cmsVisibleNodes(v.config);return v.revision?{navigationCustomized:JSON.stringify(nodes)!==JSON.stringify(CMS_DEFAULT_NODES),nodes:nodes.map(({id,parent,title,menuTitle,model,filter,renamed})=>({id,parent,title,menuTitle,model,filter,renamed:!!renamed})),categories:v.config.categories,appearance:v.config.appearance||null}:null}
async function cmsKnownPage(db,id){return knownEditorialPage(id)||CMS_CUSTOM.test(id)&&(await cmsRecord(db)).value.config.nodes.some(x=>x.id===id&&x.model!=='group')}
function cmsTitle(v){const t=str(v,120);if(!t)fail(400,'Intitulé obligatoire.');return t}
function cmsValidate(config){
 const byId=new Map(config.nodes.map(x=>[x.id,x]));if(config.nodes.length>180||byId.size!==config.nodes.length)fail(400,'Arborescence trop grande ou identifiants en double.');
 for(const d of CMS_DEFAULT_NODES)if(!byId.has(d.id))fail(400,'Une rubrique existante doit être conservée.');
 for(const x of config.nodes){let p=x,seen=new Set();while(p){if(seen.has(p.id))fail(400,'Une rubrique ne peut pas être déplacée dans ses propres sous-pages.');seen.add(p.id);if(seen.size>7)fail(400,'Six niveaux de sous-pages maximum.');if(p.parent&&!byId.has(p.parent))fail(400,'Rubrique parente inconnue.');p=byId.get(p.parent)}}
 if(config.nodes.filter(x=>!x.parent&&x.model!=='group'&&!x.hidden).length>12)fail(400,'12 rubriques visibles maximum dans le menu principal.');
 if(config.categories.length>100)fail(400,'100 catégories personnalisées maximum.');
}

function cmsCategoryStyle(b,old={}){
 const color=b.color===undefined?(old.color||'#215e50'):str(b.color,7),icon=b.icon===undefined?(old.icon||'none'):b.icon,description=b.description===undefined?(old.description||''):str(b.description,500);
 if(!/^#[a-fA-F0-9]{6}$/.test(color)||!CMS_CATEGORY_ICONS.has(icon))fail(400,'Couleur ou pictogramme invalide.');return {color,icon,description};
}
function cmsPublicImages(data){const all=[...Object.values(data.pages||{}),...CMS_LISTS.flatMap(k=>data[k]||[])];return new Set(all.flatMap(x=>(x.attachments||[]).filter(a=>a.type==='image').map(a=>a.id)))}
async function cmsAppearance(db,config,b){
 const byId=new Map(config.nodes.map(x=>[x.id,x]));
 const links=(v,max)=>{if(!Array.isArray(v)||v.length>max||new Set(v).size!==v.length||v.some(x=>typeof x!=='string'||!byId.has(x)||byId.get(x).model==='group'||x==='accueil'))fail(400,'Liste de liens invalide.');return v};
 const homeLinks=b.homeLinks===null?null:links(b.homeLinks,8),footerLinks=b.footerLinks===null?null:links(b.footerLinks,6);
 const order=b.sectionOrder;if(!Array.isArray(order)||order.length!==CMS_SECTIONS.length||new Set(order).size!==order.length||order.some(x=>!CMS_SECTIONS.includes(x)))fail(400,'Ordre des sections invalide.');
 if(!CMS_THEMES.has(b.theme))fail(400,'Thème inconnu.');
 const social={};for(const k of CMS_SOCIALS){const u=url(b.social?.[k]||'');if(u){const parsed=new URL(u);if(parsed.protocol!=='https:'||parsed.username||parsed.password)fail(400,'Lien social HTTPS sans identifiants requis.');social[k]=u}}
 const logoMediaId=b.logoMediaId?mediaId(b.logoMediaId):'',heroMediaId=b.heroMediaId?mediaId(b.heroMediaId):'';
 if(logoMediaId||heroMediaId){const ids=cmsPublicImages(await publicData(db));if([logoMediaId,heroMediaId].filter(Boolean).some(id=>!ids.has(id)))fail(400,'Choisissez uniquement une image actuellement publiée et non retirée.')}
 return {homeLinks,footerLinks,sectionOrder:order,theme:b.theme,social,logoMediaId,heroMediaId};
}
async function cmsChange(db,user,b){
 admin(user);const {row,value:old}=await cmsRecord(db);if(b.base_revision!==old.revision)fail(409,'La structure a changé. Actualisez avant de recommencer.');
 let config=structuredClone(old.config),summary='',node=config.nodes.find(x=>x.id===b.id),cat=config.categories.find(x=>x.kind===b.kind&&x.key===b.key);
 const parent=v=>{if(typeof v!=='string'||v&&!config.nodes.some(x=>x.id===v))fail(400,'Rubrique parente inconnue.');if(v==='accueil'||v==='recherche')fail(400,'Cette page ne peut pas accueillir de sous-pages.');return v};
 const model=v=>{if(!CMS_MODELS.has(v))fail(400,'Modèle inconnu.');return v};
 const filter=(m,v)=>CMS_LISTS.includes(m)?str(v||'',180):'';
 if(b.action==='add-page'){
  const title=cmsTitle(b.title),slug=title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'rubrique';let id='page-'+slug;
  if(config.nodes.some(x=>x.id===id)||await current(db,'pages',id))id+='-'+uuid().slice(0,8);
  const m=model(b.model);config.nodes.push({id,parent:parent(b.parent||''),title,menuTitle:title,model:m,filter:filter(m,b.filter),hidden:true});summary='Création : '+title;
 }else if(b.action==='edit-page'){
  if(!node||node.model==='group'||node.id==='accueil'||['mentions','confidentialite','accessibilite','recherche','plan-site'].includes(node.id))fail(400,'Configuration de cette rubrique protégée.');
  const title=cmsTitle(b.title),p=parent(b.parent||'');if(node.model==='builtin'&&(protectedEditorialPages.has(node.id)&&p!==node.parent||CMS_CUSTOM.test(p)))fail(400,'Déplacement de cette rubrique structurelle interdit.');
  if(node.title!==title){node.title=title;node.menuTitle=title;node.renamed=true}
  node.parent=p;if(node.model!=='builtin'){node.model=model(b.model);node.filter=filter(node.model,b.filter)}
  summary='Configuration : '+title;
 }else if(b.action==='move-page'){
  if(!node||node.model==='group'||node.id==='accueil')fail(400,'Rubrique protégée.');if(!['up','down'].includes(b.direction))fail(400,'Sens invalide.');const siblings=config.nodes.filter(x=>x.parent===node.parent),i=siblings.indexOf(node),other=siblings[i+(b.direction==='up'?-1:1)];if(!other||other.id==='accueil')fail(400,'Limite de la rubrique.');const a=config.nodes.indexOf(node),z=config.nodes.indexOf(other);[config.nodes[a],config.nodes[z]]=[config.nodes[z],config.nodes[a]];summary='Ordre : '+node.title;
 }else if(b.action==='visibility'){
  if(!node||!CMS_CUSTOM.test(node.id)||node.archived||typeof b.hidden!=='boolean')fail(400,'Seules les nouvelles pages peuvent être masquées ici.');node.hidden=b.hidden;summary=(node.hidden?'Masquage : ':'Publication : ')+node.title;
 }else if(b.action==='archive-page'){
  if(!node||!CMS_CUSTOM.test(node.id)||typeof b.archived!=='boolean')fail(400,'Seules les rubriques personnalisées peuvent être archivées.');node.archived=b.archived;node.hidden=true;summary=(node.archived?'Archivage : ':'Restauration masquée : ')+node.title;
 }else if(b.action==='add-category'){
  if(!CMS_LISTS.includes(b.kind))fail(400,'Type de contenu inconnu.');const title=cmsTitle(b.title);if(b.kind==='assos'&&!['Association','Professionnels'].includes(b.group))fail(400,'Type de fiche obligatoire.');const key=b.kind==='assos'?b.group+' · '+title:title;
  if(config.categories.some(x=>x.kind===b.kind&&x.key.toLocaleLowerCase('fr')===key.toLocaleLowerCase('fr'))||await first(db,"SELECT item_id FROM documents WHERE kind=? AND lower(json_extract(payload,'$.kind'))=lower(?) LIMIT 1",b.kind,key)||({"news":["Information municipale","Travaux","Vie locale","École","Associations","Alerte","Autre"],"events":["Manifestation","Culture","Sport","Réunion","Vie associative","Autre"],"docs":["Délibérations","Conseil municipal","Arrêtés","Décisions","CCAS","Urbanisme","Vie pratique","Bulletins municipaux","Autre"],"assos":["Association","Commerce","Artisanat","Service","Autre"]}[b.kind]||[]).some(x=>x.toLocaleLowerCase('fr')===key.toLocaleLowerCase('fr'))||b.kind==='docs'&&['Conseil municipal des enfants'].includes(key))fail(409,'Cette catégorie existe déjà ou est réservée.');
  config.categories.push({kind:b.kind,key,label:title,archived:false,...cmsCategoryStyle(b)});summary='Nouvelle catégorie : '+title;
 }else if(b.action==='edit-category'){
  if(!cat)fail(400,'Seules les catégories personnalisées sont modifiables ici.');cat.label=cmsTitle(b.title);cat.archived=b.archived===true;Object.assign(cat,cmsCategoryStyle(b,cat));summary='Catégorie : '+cat.label+(cat.archived?' (archivée)':'');
 }else if(b.action==='move-category'){
  if(!cat||!['up','down'].includes(b.direction))fail(400,'Catégorie inconnue ou sens invalide.');const siblings=config.categories.filter(x=>x.kind===cat.kind),i=siblings.indexOf(cat),other=siblings[i+(b.direction==='up'?-1:1)];if(!other)fail(400,'Limite de la liste.');const a=config.categories.indexOf(cat),z=config.categories.indexOf(other);[config.categories[a],config.categories[z]]=[config.categories[z],config.categories[a]];summary='Ordre des catégories : '+cat.label;
 }else if(b.action==='appearance'){
  config.appearance=b.reset===true?null:await cmsAppearance(db,config,b);summary=b.reset===true?'Apparence d’origine restaurée':'Personnalisation du site';
 }else if(b.action==='restore'){
  const v=old.history.find(x=>x.revision===b.revision);if(!v)fail(404,'Version introuvable.');config=structuredClone(v.config);
  // Newer pages remain recoverable in the admin tree, hidden by default.
  for(const x of old.config.nodes)if(!config.nodes.some(y=>y.id===x.id))config.nodes.push({...x,parent:'',hidden:true});
  for(const x of old.config.categories)if(!config.categories.some(y=>y.kind===x.kind&&y.key===x.key))config.categories.push({...x,archived:true});
  summary='Restauration de la version '+v.revision;
 }else fail(400,'Action inconnue.');
 cmsValidate(config);const next={revision:old.revision+1,config,modifiedAt:now(),summary,history:[{revision:old.revision,config:old.config,modifiedAt:old.modifiedAt,summary:old.summary},...old.history].slice(0,12)};
 const raw=JSON.stringify(next);if(encoder.encode(raw).length>850000)fail(400,'Configuration trop volumineuse.');
 const r=row?await exec(db,'UPDATE metadata SET value=? WHERE key=? AND value=?',raw,CMS_KEY,row.value):await exec(db,'INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)',CMS_KEY,raw);
 if(!changed(r))fail(409,'La structure a changé. Actualisez avant de recommencer.');await audit(db,user.id,'cms:'+b.action,summary);return json(cmsView(next));
}
async function canEditTarget(db,user,k,id){if(!user||typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))return false;if(k==='pages')return user.role==='admin'&&await cmsKnownPage(db,id);if(k==='settings')return user.role==='admin'&&id==='home';if(!['news','events','docs','assos'].includes(k)||!allowed(user,k,id,true))return false;const x=await current(db,k,id);return !!x&&JSON.parse(x.payload).deleted!==true;}
function cleanPayload(k,id,p,old={},draft=false){if(!p||typeof p!=='object'||Array.isArray(p))fail(400,'Contenu invalide.');let out={...old};const linkValue=v=>draft?str(v??'',2000):url(v??'');const dateValue=v=>draft?str(v??'',100):date(v);
 if(k==='pages'){out.body=str(p.body??old.body??'',60000);out.url=linkValue(p.url);out.editorialTitle=str(p.editorialTitle??old.editorialTitle??'',180);out.intro=str(p.intro??old.intro??'',2000);return out}
 if(k==='settings'){for(const f of ['name','tagline','headline','intro','address','phone','email','hours'])out[f]=str(p[f]??'',f==='intro'||f==='hours'?10000:500);if(!draft&&(!out.name||!out.headline))fail(400,'Nom et titre requis.');return out}
 if(k==='alert')return {title:str(p.title??'',180),body:str(p.body??'',10000),active:p.active===true};
 out.id=id;out.title=str(p.title??'',180);if(!draft&&!out.title)fail(400,'Titre obligatoire.');out.body=str(p.body??'',60000);out.kind=str(p.kind??'',180);out.url=linkValue(p.url);out.place=str(p.place??old.place??'',500);out.phone=str(p.phone??old.phone??'',80);out.email=str(p.email??old.email??'',200);if(k==='assos')out.hours=str(p.hours??old.hours??'',5000);if(!draft&&out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))fail(400,'Courriel invalide.');if(k==='docs'){out.sessionDate=str(p.sessionDate??old.sessionDate??'',10);if(out.sessionDate){const d=new Date(out.sessionDate+'T12:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(out.sessionDate)||!Number.isFinite(+d)||d.toISOString().slice(0,10)!==out.sessionDate)fail(400,'Date de séance invalide.');if(!['Conseil municipal','Délibérations','CCAS','Conseil municipal des enfants'].includes(out.kind))fail(400,'La date de séance requiert une catégorie municipale.');}}out.date=dateValue(p.date??old.date);out.end=dateValue(p.end??old.end);if(k==='news')out.showInAgenda=!!out.date&&(p.showInAgenda===undefined?old.showInAgenda===true:p.showInAgenda===true);if(!draft&&k==='events'&&!out.date)fail(400,'Date requise.');if(!draft&&out.end&&out.date&&out.end<out.date)fail(400,'Date de fin avant le début.');out.allDay=p.allDay===true;if(k==='events'){const timed=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(out.date);out.timeSpecified=!out.allDay&&timed&&(p.timeSpecified===true||out.date.slice(11,16)!=='00:00'||!!out.end);out.allDay=out.allDay||!timed||out.date.slice(11,16)==='00:00'&&!out.end&&!out.timeSpecified;if(out.allDay){out.date=out.date.slice(0,10);out.end=out.end.slice(0,10);out.timeSpecified=false}}if(['docs','news'].includes(k)){const mode=String(p.worksMode??old.worksMode??'');if(!['','period','window','authorization'].includes(mode))fail(400,'Type de période de travaux invalide.');out.worksMode=mode;const validDay=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v};out.worksFrom=mode?str(p.worksFrom??old.worksFrom??'',10):'';out.worksTo=mode?str(p.worksTo??old.worksTo??'',10):'';if(!draft&&mode&&(!validDay(out.worksFrom)||!validDay(out.worksTo)||out.worksFrom>out.worksTo))fail(400,'Renseignez une période de travaux valide : début et fin inclus.');}out.published=p.published!==false;out.updated=now();return out
}

const MEDIA_LIMIT=5*1024*1024, PDF_MEDIA_LIMIT=30*1024*1024, PILOT_MEDIA_LIMIT=1024*1024*1024;
const mediaLimit=mime=>mime==='application/pdf'?PDF_MEDIA_LIMIT:MEDIA_LIMIT;
const mediaId=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v))fail(400,'Référence média invalide.');return v};
function fileType(b){if(b.length>=5&&String.fromCharCode(...b.slice(0,5))==='%PDF-')return 'application/pdf';if(b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';return ''}
// F8.1A.5 : retire les métadonnées non nécessaires avant stockage. Pas un antivirus.
export function stripImageMetadata(data,mime){
 const invalid=()=>{throw Object.assign(Error('Structure image invalide ou non prise en charge.'),{status:415});};
 const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
 const str=(i,n)=>String.fromCharCode(...data.subarray(i,i+n));
 const ascii=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
 const join=chunks=>{const out=new Uint8Array(chunks.reduce((n,b)=>n+b.length,0));let o=0;for(const b of chunks){out.set(b,o);o+=b.length;}return out;};
 const u32=(n,le=false)=>{const a=new Uint8Array(4);new DataView(a.buffer).setUint32(0,n,le);return a;};
 // Only non-identifying orientation may survive, encoded in a fresh minimal TIFF.
 function orientation(tiff){
  try{const v=new DataView(tiff.buffer,tiff.byteOffset,tiff.byteLength),le=v.getUint16(0)===0x4949;if(!le&&v.getUint16(0)!==0x4d4d||v.getUint16(2,le)!==42)return 1;
   const o=v.getUint32(4,le),n=v.getUint16(o,le);if(n>512||o+2+n*12>tiff.length)return 1;
   for(let i=0;i<n;i++){const p=o+2+i*12;if(v.getUint16(p,le)===274&&v.getUint16(p+2,le)===3&&v.getUint32(p+4,le)===1){const x=v.getUint16(p+8,le);return x>=1&&x<=8?x:1;}}
  }catch{}return 1;
 }
 const minimalTiff=o=>Uint8Array.of(0x49,0x49,42,0,8,0,0,0,1,0,0x12,1,3,0,1,0,0,0,o,0,0,0,0,0,0,0);
 if(mime==='image/jpeg'){
  if(data.length<4||view.getUint16(0)!==0xffd8)invalid();let i=2,segments=0,ended=false,scan=false,orient=1;const chunks=[data.subarray(0,2)];
  while(i<data.length){
   if(++segments>8192)invalid();
   if(scan){const start=i;while(i<data.length){if(data[i++]!==255)continue;const mark=i-1;while(data[i]===255)i++;const m=data[i];if(m===0||m>=0xd0&&m<=0xd7){i++;continue;}i=mark;break;}chunks.push(data.subarray(start,i));scan=false;if(i>=data.length)invalid();}
   if(data[i]!==255)invalid();const start=i;while(data[i]===255)i++;if(i>=data.length)invalid();const m=data[i++];
   if(m===0xd9){chunks.push(Uint8Array.of(255,217));ended=true;break;}
   if(m===0||m===0xd8||m>=0xd0&&m<=0xd7)invalid();
   if(m===1){chunks.push(data.subarray(start,i));continue;}
   if(i+2>data.length)invalid();const len=view.getUint16(i);if(len<2||i+len>data.length)invalid();const p=i+2,end=i+len;
   if(m===0xe1&&str(p,6)==='Exif\0\0')orient=orientation(data.subarray(p+6,end));
   if(!(m>=0xe0&&m<=0xef||m===0xfe)||m===0xee&&len===14&&str(p,5)==='Adobe')chunks.push(data.subarray(start,end));
   i=end;if(m===0xda)scan=true;
  }
  if(!ended)invalid();
  if(orient!==1){const exif=join([ascii('Exif\0\0'),minimalTiff(orient)]);chunks.splice(1,0,Uint8Array.of(255,225,0,exif.length+2),exif);}
  return join(chunks);
 }
 if(mime==='image/png'){
  if(data.length<20||str(1,3)!=='PNG')invalid();let i=8,count=0,ended=false,seenHeader=false,seenImage=false;const chunks=[data.subarray(0,8)];
  const keep=new Set(['IHDR','PLTE','IDAT','IEND','tRNS','gAMA','cHRM','sRGB','sBIT','pHYs','acTL','fcTL','fdAT']);
  while(i+12<=data.length){
   if(++count>8192)invalid();const n=view.getUint32(i),type=str(i+4,4),p=i+8,end=p+n;
   if(end+4>data.length||!(/^[A-Za-z]{4}$/).test(type)||zipCrc(data.subarray(i+4,end))!==view.getUint32(end))invalid();
   if(!seenHeader&&type!=='IHDR'||type==='IHDR'&&(seenHeader||n!==13))invalid();
   if(type==='IHDR')seenHeader=true;if(type==='IDAT')seenImage=true;
   if(type==='eXIf'){const o=orientation(data.subarray(p,end));if(o!==1){const safe=join([ascii(type),minimalTiff(o)]);chunks.push(u32(safe.length-4),safe,u32(zipCrc(safe)));}}
   else if(keep.has(type))chunks.push(data.subarray(i,end+4));else if(type[0]===type[0].toUpperCase())invalid();
   i=end+4;if(type==='IEND'){if(n!==0||!seenImage)invalid();ended=true;break;}
  }
  if(!ended)invalid();return join(chunks);
 }
 if(mime==='image/webp'){
  if(data.length<20||str(0,4)!=='RIFF'||str(8,4)!=='WEBP'||view.getUint32(4,true)+8!==data.length)invalid();
  let i=12,count=0,orient=1,extended=null,image=false;const chunks=[];
  const keep=new Set(['VP8 ','VP8L','ALPH','ANIM','ANMF']);
  const chunk=(type,payload)=>join([ascii(type),u32(payload.length,true),payload,...(payload.length%2?[Uint8Array.of(0)]:[])]);
  while(i+8<=data.length){
   if(++count>8192)invalid();const type=str(i,4),n=view.getUint32(i+4,true),p=i+8,end=p+n,next=end+(n%2);
   if(next>data.length)invalid();
   if(type==='VP8X'){if(extended||i!==12||n!==10)invalid();extended=data.slice(p,end);}
   else if(type==='EXIF'){const raw=data.subarray(p,end);orient=orientation(str(p,6)==='Exif\0\0'?raw.subarray(6):raw);}
   else if(keep.has(type)){
    if(type==='VP8 '||type==='VP8L'||type==='ANMF')image=true;
    if(type==='ANMF'){if(n<16)invalid();let j=p+16;while(j+8<=end){const t=str(j,4),z=view.getUint32(j+4,true);if(!['ALPH','VP8 ','VP8L'].includes(t))invalid();j+=8+z+(z%2);if(j>end)invalid();}if(j!==end)invalid();}
    chunks.push(chunk(type,data.subarray(p,end)));
   }
   i=next;
  }
  if(i!==data.length||!image)invalid();
  if(extended){extended[0]&=~0x2c;if(orient!==1){extended[0]|=8;chunks.push(chunk('EXIF',minimalTiff(orient)));}chunks.unshift(chunk('VP8X',extended));}
  else if(orient!==1)invalid();
  const body=join([ascii('WEBP'),...chunks]);return join([ascii('RIFF'),u32(body.length,true),body]);
 }
 return data;
}
async function readUpload(req,limit=MEDIA_LIMIT){if(!req.body)fail(400,'Fichier absent.');const reader=req.body.getReader(),chunks=[];let n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>limit){await reader.cancel();fail(413,'Fichier supérieur à '+(limit/1048576)+' Mio.')}chunks.push(value)}if(!n)fail(400,'Fichier vide.');const b=new Uint8Array(n);let offset=0;for(const x of chunks){b.set(x,offset);offset+=x.length}return b}
const mediaView=m=>({id:m.id,name:m.name,type:m.mime.startsWith('image/')?'image':'pdf',mime:m.mime,size:m.size,sha256:m.sha256,processing:m.processing,url:'/media/'+m.id});
function usefulPdfGain(before,after){return Number.isSafeInteger(before)&&Number.isSafeInteger(after)&&before>=512000&&after>0&&before-after>=100000&&after*5<=before*4}
function copyView(c){return c&&c.status!=='uploading'?{size:c.size,sha256:c.sha256,status:c.status,created_at:c.created_at,approved_at:c.approved_at}:null}
async function mediaCopy(db,id){return first(db,'SELECT * FROM media_copies WHERE media_id=?',id)}
async function copyOwner(db,user,id){const m=await first(db,'SELECT * FROM media WHERE id=?',mediaId(id));if(!m||m.mime!=='application/pdf'||user.role!=='admin'&&(user.id!==m.owner_id||await isRestrictedMedia(db,m.id)))fail(404,'PDF introuvable.');return m}
async function uploadPdfCopy(req,env,user,id){if(!env.MEDIA)fail(503,'Stockage indisponible.');const m=await copyOwner(env.DB,user,id);if(await isRestrictedMedia(env.DB,id))fail(409,'Original retiré de la diffusion.');if(m.processing==='ready'&&await promotedMediaEntry(env.DB,m))fail(409,'Version définitive : créez une nouvelle pièce jointe pour la modifier.');if(m.size<512000)fail(400,'PDF sous le seuil de 512 ko.');const existing=await mediaCopy(env.DB,id);if(existing){if(existing.status==='uploading')fail(409,'Une copie est déjà en cours de dépôt.');return json({copy:copyView(existing)})}const data=await readUpload(req,PDF_MEDIA_LIMIT);if(fileType(data)!=='application/pdf'||req.headers.get('Content-Type')!=='application/pdf')fail(415,'PDF valide requis.');if(!usefulPdfGain(m.size,data.length))fail(400,'Gain insuffisant : 20 % et 100 ko minimum.');const sha=hex(await crypto.subtle.digest('SHA-256',data)),key='optimized/'+uuid(),created=now();await assertUnrestrictedHash(env.DB,sha);const reserve=await exec(env.DB,"INSERT INTO media_copies(media_id,object_key,size,sha256,status,created_at) SELECT ?,?,?,?,'uploading',? WHERE (SELECT COALESCE(SUM(size),0) FROM media)+(SELECT COALESCE(SUM(size),0) FROM media_copies)+?<=? ON CONFLICT(media_id) DO NOTHING",id,key,data.length,sha,created,data.length,PILOT_MEDIA_LIMIT);if(!changed(reserve))fail(409,'Quota ou copie déjà présente.');try{await env.MEDIA.put(key,data,{httpMetadata:{contentType:'application/pdf'}})}catch(e){await exec(env.DB,"DELETE FROM media_copies WHERE media_id=? AND object_key=? AND status='uploading'",id,key);fail(503,'Stockage de la copie impossible.')}await exec(env.DB,"UPDATE media_copies SET status='pending' WHERE media_id=? AND object_key=? AND status='uploading'",id,key);await audit(env.DB,user.id,'pdf-copy:pending',id);return json({copy:copyView(await mediaCopy(env.DB,id))},201)}
async function approvePdfCopy(env,user,id){admin(user);const m=await copyOwner(env.DB,user,id),c=await mediaCopy(env.DB,id);if(await isRestrictedMedia(env.DB,id))fail(409,'Document retiré de la diffusion.');if(!c||c.status!=='pending'||!usefulPdfGain(m.size,c.size))fail(409,'Aucune copie en attente de validation.');const obj=await env.MEDIA.get(c.object_key);if(!obj||obj.size!==c.size)fail(409,'Copie indisponible ou incomplète.');const bytes=obj.arrayBuffer?await obj.arrayBuffer():obj.body;if(hex(await crypto.subtle.digest('SHA-256',bytes))!==c.sha256)fail(409,'Intégrité de la copie non vérifiée.');await assertUnrestrictedHash(env.DB,c.sha256);const done=await exec(env.DB,"UPDATE media_copies SET status='approved',approved_at=?,approved_by=? WHERE media_id=? AND status='pending' AND sha256=? AND media_id NOT IN ("+RESTRICTED_IDS+")",now(),user.id,id,c.sha256);if(!changed(done))fail(409,'Copie déjà traitée.');await audit(env.DB,user.id,'pdf-copy:approved',id);return json({copy:copyView(await mediaCopy(env.DB,id))})}
function earlyPdfRetention(before,after){return usefulPdfGain(before,after)&&before>3000000&&after*5<=before*2}
function retentionDue(created){const d=new Date(created);if(!created||!Number.isFinite(+d))return null;const y=d.getUTCFullYear()+2,m=d.getUTCMonth(),day=Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate());d.setUTCDate(1);d.setUTCFullYear(y);d.setUTCMonth(m);d.setUTCDate(day);return d.toISOString()}
function retentionRow(x,nowIso){const useful=usefulPdfGain(x.size,x.copy_size),early=useful&&earlyPdfRetention(x.size,x.copy_size),due=retentionDue(x.created_at),approved=x.copy_status==='approved',eligible=approved&&useful&&(early||!!due&&due<=nowIso);return {id:x.id,name:x.name,size:x.size,created_at:x.created_at,copy_size:x.copy_size,copy_status:x.copy_status,approved_at:x.approved_at,normalDue:due,gainPercent:useful?Math.round(1000*(1-x.copy_size/x.size))/10:null,early,eligible,reason:eligible?(early?'large-high-gain':'two-years'):null}}
function retentionTotals(items,totals){return {originalBytes:totals.original_bytes||0,copyBytes:items.reduce((n,x)=>n+x.copy_size,0),pdfCount:totals.pdf_count||0,copyCount:items.length,approvedCount:items.filter(x=>x.copy_status==='approved').length,pendingCount:items.filter(x=>x.copy_status==='pending').length,uploadingCount:items.filter(x=>x.copy_status==='uploading').length,eligibleCount:items.filter(x=>x.eligible).length,reclaimableBytes:items.filter(x=>x.eligible).reduce((n,x)=>n+x.size,0)}}
// F8.1A.6 — rules approved by the municipality, not inferred statutory periods.
const RETENTION_RULE_PREFIX='rgpd:retention-rule:';
const retentionScope=(k,c)=>JSON.stringify([k,c]);
// Suggestions de paramétrage, pas prescriptions CNIL par catégorie ni autorisations de purge.
export function retentionRecommendation(k,category){
 const c=String(category||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const official=new Set(['deliberations','conseil municipal','arretes','decisions','bulletins municipaux','budgets','comptes administratifs','comptes financiers uniques','proces-verbaux','registres','actes administratifs']);
 const communication={news:new Set(['information municipale','vie locale','associations','ecole','alerte']),events:new Set(['manifestation','culture','sport','vie associative'])};
 const cnil='https://www.cnil.fr/fr/comment-concilier-les-durees-de-conservation-et-les-archives';
 const archives='https://www.archives.ladrome.fr/page/reglementation-des-archives-communales';
 if(k==='docs'&&official.has(c))return {mode:'preserve',label:'Préserver l’original légal',reason:'Actes, registres ou publications patrimoniales potentiellement à conserver. Ne conserver sur le site une copie originale supplémentaire que si elle est nécessaire. Le sort final dépend du type exact et du tableau de gestion.',sources:[cnil,archives]};
 if(communication[k]?.has(c))return {mode:'web-redundant',label:'Limiter le site à la version finale',reason:'Minimiser les copies redondantes après validation de la version finale. Vérifier le sort archivistique et, si nécessaire, la présence de l’original légal ailleurs ; aucune destruction automatique.',sources:[cnil,'https://www.cnil.fr/fr/cnil-direct/question/dois-je-fixer-une-duree-de-conservation-des-donnees-dans-mon-fichier']};
 return {mode:'review',label:'Déterminer le sort légal',reason:'Catégorie hétérogène ou insuffisamment précise : appliquer le tableau de gestion validé et les durées utiles, sans supposer de durée réglementaire.',sources:[cnil]};
}
// Délai de réexamen administratif, et non durée légale ou autorisation de destruction.
export function provisionalReviewDate(created,months){
 if(typeof created!=='string'||!created||!Number.isInteger(months)||months<1||months>1200)return null;
 const d=new Date(created);if(!Number.isFinite(+d))return null;
 const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+months);
 if(!Number.isFinite(+d))return null;
 d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));
 return d.toISOString();
}
export function provisionalReview(row,scopes,rules,nowIso){
 const due=[];
 for(const scope of scopes){
  const rule=rules.get(JSON.stringify([scope.kind,scope.category]));
  if(rule?.mode!=='review')continue;
  const date=provisionalReviewDate(row.created_at,rule.reviewMonths);
  if(date)due.push({kind:scope.kind,category:scope.category,due:date});
 }
 // Review any expired scope; this never overrides a preservation requirement.
 due.sort((a,b)=>a.due.localeCompare(b.due));
 return {reviewDue:due[0]?.due||null,reviewOverdue:due.some(x=>x.due<=nowIso),reviewDates:due};
}
export function retentionAssessment(row,scopes,rules,restricted){
 if(restricted)return {state:'restricted',eligible:false};
 if(!scopes.length)return {state:'unclassified',eligible:false};
 const decisions=scopes.map(scope=>rules.get(JSON.stringify([scope.kind,scope.category])));
 if(decisions.some(x=>x?.mode==='preserve'))return {state:'preserve',eligible:false};
 if(decisions.some(x=>x?.mode!=='web-redundant'))return {state:'review',eligible:false};
 if(row.copy_status!=='approved'||!Number.isSafeInteger(row.copy_size)||row.copy_size<=0||row.copy_size>=row.size)return {state:'no-replacement',eligible:false};
 if(!scopes.some(x=>x.current>0))return {state:'history-only',eligible:false};
 return {state:'candidate',eligible:true};
}
async function retentionInventory(db){
 const media=await rows(db,"SELECT m.id,m.name,m.mime,m.size,m.sha256,m.created_at,c.size AS copy_size,c.sha256 AS copy_sha256,c.status AS copy_status,c.approved_at FROM media m LEFT JOIN media_copies c ON c.media_id=m.id ORDER BY m.id");
 const refs=await rows(db,`WITH records(kind,payload,source) AS (
 SELECT kind,payload,'current' FROM documents
 UNION ALL SELECT kind,payload,'history' FROM revisions
 UNION ALL SELECT kind,payload,'proposal' FROM proposals
 ) SELECT json_extract(a.value,'$.id') AS id,r.kind,COALESCE(NULLIF(json_extract(r.payload,'$.kind'),''),'(sans catégorie)') AS category,
 SUM(CASE WHEN source='current' AND COALESCE(json_extract(r.payload,'$.deleted'),0)=0 AND (r.kind IN ('pages','settings','alert') OR json_extract(r.payload,'$.published')=1) THEN 1 ELSE 0 END) AS current,
 COUNT(*) AS refs FROM records r,json_each(r.payload,'$.attachments') a
 WHERE json_type(a.value,'$.id')='text' GROUP BY json_extract(a.value,'$.id'),r.kind,category`);
 const rules=new Map((await rows(db,"SELECT key,value FROM metadata WHERE key LIKE 'rgpd:retention-rule:%'")).map(x=>[x.key.slice(RETENTION_RULE_PREFIX.length),JSON.parse(x.value)]));
 const byId=new Map(),groups=new Map(),known=new Set(media.map(m=>m.id));
 for(const x of refs){if(!known.has(x.id))continue;const scope={kind:x.kind,category:x.category,current:Number(x.current),refs:Number(x.refs)},key=retentionScope(x.kind,x.category);if(!byId.has(x.id))byId.set(x.id,[]);byId.get(x.id).push(scope);const g=groups.get(key)||{kind:x.kind,category:x.category,files:0,rule:rules.get(key)||null,recommendation:retentionRecommendation(x.kind,x.category)};g.files++;groups.set(key,g);}
 const restricted=await restrictedMediaSet(db);
 const stamp=now();const items=media.map(m=>{const scopes=byId.get(m.id)||[],a=retentionAssessment(m,scopes,rules,restricted.has(m.id));return {...m,...a,...provisionalReview(m,scopes,rules,stamp),scopes,gainPercent:m.copy_size?Math.round(1000*(1-m.copy_size/m.size))/10:null};});
 return {items,groups:[...groups.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.category.localeCompare(b.category))};
}
async function retentionDashboard(db){
 const {items,groups}=await retentionInventory(db);
 const summary={mediaCount:items.length,originalBytes:items.reduce((n,x)=>n+x.size,0),copyBytes:items.reduce((n,x)=>n+(x.copy_size||0),0),copyCount:items.filter(x=>x.copy_status).length,pendingCount:items.filter(x=>x.copy_status==='pending').length,eligibleCount:items.filter(x=>x.eligible).length,reclaimableBytes:items.filter(x=>x.eligible).reduce((n,x)=>n+x.size,0),unclassifiedCount:items.filter(x=>['unclassified','review','history-only'].includes(x.state)).length,reviewOverdueCount:items.filter(x=>x.reviewOverdue).length};
 return {simulation:true,automaticDeletion:false,summary,groups,items,policy:{mode:'legal-necessity',default:'review',minimumAge:null},note:'Liste préparatoire : aucune suppression. Les règles ne constituent pas une autorisation de détruire une archive publique.'};
}
function retentionGroupFamily(g){
 const c=String(g.category||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 if(g.kind==='docs'&&c==='vie pratique')return 'communication';
 if(g.kind==='assos')return 'communication';
 if(['news','events'].includes(g.kind)&&!/reunion|conseil|commission|assembl[eé]e|proces.verbal|deliberation|arrete|decision|budget|ccas|urbanisme|march[eé] public|tarif/.test(c))return 'communication';
 return null;
}
function retentionGroupSignature(g){
 const family=retentionGroupFamily(g);
 return JSON.stringify([family||[g.kind,g.category],g.recommendation?.mode,g.rule?.mode??null,g.rule?.reference??null,g.rule?.reviewMonths??null]);
}
async function setRetentionRule(db,user,b){
 admin(user);const mode=b.mode;
 const raw=Array.isArray(b.scopes)?b.scopes:(Array.isArray(b.categories)?b.categories:[b.category]).map(category=>({kind:b.kind,category}));
 if(!raw.length||raw.length>100||!['review','preserve','web-redundant'].includes(mode))fail(400,'Règle de conservation invalide.');
 const scopes=[...new Map(raw.map(x=>{const k=kind(x.kind),c=str(x.category,180);if(!c)fail(400,'Catégorie invalide.');return [retentionScope(k,c),{kind:k,category:c}]})).values()];
 const reference=str(b.reference??'',500),reviewMonths=mode==='review'?b.reviewMonths:null;
 if(mode==='review'&&(!Number.isInteger(reviewMonths)||reviewMonths<1||reviewMonths>1200))fail(400,'Délai provisoire : nombre entier de 1 à 1200 mois requis.');
 if(mode!=='review'&&reference.length<10)fail(400,'Indiquez la référence de la procédure validée par la commune et le service d’archives compétent.');
 if(reference.startsWith('SRM-RGPD-')&&mode!=='review'&&b.procedureApproved!==true)fail(400,'Confirmez la validation effective de la procédure avant enregistrement.');
 const {groups}=await retentionInventory(db);
 const selected=scopes.map(s=>groups.find(g=>g.kind===s.kind&&g.category===s.category));
 if(selected.some(g=>!g))fail(404,'Catégorie inconnue dans le corpus.');
 if(selected.length>1&&(!retentionGroupFamily(selected[0])||selected.some(g=>retentionGroupSignature(g)!==retentionGroupSignature(selected[0]))))fail(409,'Les règles de ces catégories diffèrent. Actualisez le tableau et traitez-les séparément.');
 if(Array.isArray(b.scopes)||b.expectedRules){
  if(!b.expectedRules||selected.some(g=>{const key=Array.isArray(b.scopes)?retentionScope(g.kind,g.category):g.category;return !Object.hasOwn(b.expectedRules,key)||JSON.stringify(g.rule)!==JSON.stringify(b.expectedRules[key])}))fail(409,'Une règle a été modifiée. Actualisez le tableau.');
 }
 const at=now(),value=JSON.stringify({mode,reference,reviewMonths,at,actor:user.id});
 await db.batch(scopes.flatMap(scope=>{
  const key=RETENTION_RULE_PREFIX+retentionScope(scope.kind,scope.category);
  return [query(db,"INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",key,value),query(db,'INSERT INTO audit VALUES(?,?,?,?,?)',uuid(),user.id,'rgpd:retention-rule:'+mode,key,at)];
 }));
 return json({ok:true});
}
// F8.1A.7 — précontrôle non destructif avant promotion d'une copie équivalente.
export function purgePreflightBlockers(item,original,copy,openProposals,duplicateCount){
 const blockers=[];
 if(!item||item.eligible!==true)blockers.push('retention-rule');
 if(!original||original.mime!=='application/pdf'||!/^originals\/[a-f0-9-]{36}$/.test(original.object_key)||!Number.isSafeInteger(original.size)||original.size<1||!/^[a-f0-9]{64}$/.test(original.sha256))blockers.push('original-invalid');
 if(!copy||copy.status!=='approved'||!/^optimized\/[a-f0-9-]{36}$/.test(copy.object_key)||!Number.isSafeInteger(copy.size)||copy.size<1||!original||copy.size>=original.size||!/^[a-f0-9]{64}$/.test(copy.sha256)||copy.sha256===original.sha256||!copy.approved_at||!copy.approved_by)blockers.push('copy-invalid');
 if(original&&item&&(item.sha256!==original.sha256||item.size!==original.size))blockers.push('original-changed');
 if(copy&&item&&(item.copy_sha256!==copy.sha256||item.copy_size!==copy.size))blockers.push('copy-changed');
 if(openProposals!==0)blockers.push('open-contribution');
 if(duplicateCount!==0)blockers.push('duplicate-original');
 return blockers;
}
async function promotionSnapshot(db,id){
 id=mediaId(id);
  const {items,groups}=await retentionInventory(db),item=items.find(x=>x.id===id);
  if(!item)fail(404,'Fichier inconnu.');
  const original=await first(db,'SELECT * FROM media WHERE id=?',id),copy=await mediaCopy(db,id);
  const open=await first(db,"SELECT count(*) AS n FROM proposals p WHERE p.status IN ('draft','pending') AND EXISTS (SELECT 1 FROM json_each(p.payload,'$.attachments') a WHERE json_extract(a.value,'$.id')=?)",id);
  const duplicates=await first(db,"SELECT count(*) AS n FROM media WHERE sha256=? AND id<>?",original?.sha256||'',id);
  const rules=item.scopes.map(scope=>({kind:scope.kind,category:scope.category,current:scope.current,refs:scope.refs,rule:groups.find(g=>g.kind===scope.kind&&g.category===scope.category)?.rule||null})).sort((a,b)=>a.kind.localeCompare(b.kind)||a.category.localeCompare(b.category));
  const blockers=purgePreflightBlockers(item,original,copy,Number(open?.n),Number(duplicates?.n));
  if(rules.some(r=>r.rule?.mode!=='web-redundant'||typeof r.rule.reference!=='string'||r.rule.reference.trim().length<10))blockers.push('retention-rule');
  if(await isRestrictedMedia(db,id))blockers.push('restricted');
  const fingerprint=await digest(JSON.stringify({version:1,id,original,copy,rules,blockers}));
  return {item,original,copy,rules,blockers,fingerprint};
}
async function purgePreflight(env,user,id){
 admin(user);id=mediaId(id);
 if(!env.MEDIA)fail(503,'Stockage indisponible.');
 const db=env.DB;
 const before=await promotionSnapshot(db,id),report={format:'srm-purge-preflight-v1',id,checkedAt:now(),simulation:true,automaticDeletion:false,blockers:[...new Set(before.blockers)],fingerprint:before.fingerprint,originalSha256:before.original?.sha256||null,copySha256:before.copy?.sha256||null,originalBytes:before.original?.size||0,copyBytes:before.copy?.size||0,rules:before.rules.map(({kind,category,rule})=>({kind,category,reference:rule?.reference||''})),integrityVerified:false};
 if(!report.blockers.length){
  try{
   // Lire et hacher les objets réels, séquentiellement, sans les renvoyer.
   async function verifyPdf(m){const bytes=await backupObject(env,m);if(fileType(bytes)!=='application/pdf')throw Error('format');}
   await verifyPdf(before.original);await verifyPdf(before.copy);
   report.integrityVerified=true;
  }catch{report.blockers.push('storage-integrity');}
  const after=await promotionSnapshot(db,id);
  if(after.fingerprint!==before.fingerprint)report.blockers.push('snapshot-changed');
 }
 report.technicallyReady=report.blockers.length===0&&report.integrityVerified;
 // Ces conditions sont indépendantes des contrôles binaires : ne jamais les déclarer satisfaites ici.
 report.activationRequirements=['archive-procedure-confirmed','backup-expiry-and-restore-guard','atomic-promotion-and-resume-tested'];
 return json(report);
}
// F8.1A.7g : primitives candidates, non exposées par route HTTP. Staging vérifié et recette requis.
export function buildPromotionBatch(p){
 const idRe=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/,hashRe=/^[0-9a-f]{64}$/;
 const validKey=(key,prefix)=>typeof key==='string'&&key.startsWith(prefix)&&idRe.test(key.slice(prefix.length));
 if(!p||!idRe.test(p.id)||!validKey(p.originalKey,'originals/')||!validKey(p.finalKey,'originals/')||!validKey(p.copyKey,'optimized/')||p.originalKey===p.finalKey||!hashRe.test(p.originalHash)||!hashRe.test(p.finalHash)||p.originalHash===p.finalHash||!Number.isSafeInteger(p.originalSize)||!Number.isSafeInteger(p.finalSize)||p.finalSize<1||p.finalSize>=p.originalSize||typeof p.actor!=='string'||!p.actor||!idRe.test(p.auditId)||!Number.isFinite(Date.parse(p.at))||!p.approvedAt||!p.approvedBy||!Array.isArray(p.rules)||!p.rules.length||p.rules.length>100)throw Error('Plan de promotion invalide.');
 const expected=new Map();
 for(const r of p.rules){
  if(typeof r.key!=='string'||!r.key.startsWith('rgpd:retention-rule:')||typeof r.value!=='string'||expected.has(r.key))throw Error('Règle invalide.');
  const v=JSON.parse(r.value);if(v.mode!=='web-redundant'||typeof v.reference!=='string'||v.reference.trim().length<10)throw Error('Règle non validée.');
  expected.set(r.key,r.value);
 }
 const journal={format:'srm-promotion-journal-v1',id:p.id,phase:'promoted-pending-object-cleanup',original:{key:p.originalKey,sha256:p.originalHash,size:p.originalSize},formerCopy:{key:p.copyKey,sha256:p.finalHash,size:p.finalSize},final:{key:p.finalKey,sha256:p.finalHash,size:p.finalSize},at:p.at};
 const jkey='rgpd:promotion:'+p.id,jvalue=JSON.stringify(journal),rkey=RETIRED_HASH_PREFIX+p.originalHash;
 const guard=`WITH records(kind,payload,source) AS (
 SELECT kind,payload,'current' FROM documents UNION ALL SELECT kind,payload,'history' FROM revisions UNION ALL SELECT kind,payload,'proposal' FROM proposals
 ), scopes(key) AS (
 SELECT DISTINCT 'rgpd:retention-rule:'||json_array(r.kind,COALESCE(NULLIF(json_extract(r.payload,'$.kind'),''),'(sans catégorie)'))
 FROM records r,json_each(r.payload,'$.attachments') a WHERE json_extract(a.value,'$.id')=?
 ), expected(key,value) AS (
 SELECT json_extract(value,'$.key'),json_extract(value,'$.value') FROM json_each(?)
 )
 INSERT INTO metadata(key,value) VALUES (?,CASE WHEN
 EXISTS(SELECT 1 FROM accounts WHERE id=? AND role='admin' AND status='active')
 AND EXISTS(SELECT 1 FROM media m JOIN media_copies c ON c.media_id=m.id WHERE m.id=? AND m.mime='application/pdf' AND m.object_key=? AND m.sha256=? AND m.size=? AND c.object_key=? AND c.sha256=? AND c.size=? AND c.status='approved' AND c.approved_at=? AND c.approved_by=?)
 AND NOT EXISTS(SELECT 1 FROM scopes s LEFT JOIN expected e ON e.key=s.key LEFT JOIN metadata m ON m.key=s.key WHERE e.key IS NULL OR m.value IS NULL OR m.value<>e.value)
 AND NOT EXISTS(SELECT 1 FROM expected e LEFT JOIN scopes s ON s.key=e.key WHERE s.key IS NULL)
 AND EXISTS(SELECT 1 FROM documents d,json_each(d.payload,'$.attachments') a WHERE json_extract(a.value,'$.id')=? AND COALESCE(json_extract(d.payload,'$.deleted'),0)=0 AND (d.kind IN ('pages','settings','alert') OR json_extract(d.payload,'$.published')=1))
 AND NOT EXISTS(SELECT 1 FROM proposals p,json_each(p.payload,'$.attachments') a WHERE p.status IN ('draft','pending') AND json_extract(a.value,'$.id')=?)
 AND NOT EXISTS(SELECT 1 FROM media WHERE (sha256=? AND id<>?) OR object_key=?)
 AND NOT EXISTS(SELECT 1 FROM media_copies WHERE sha256=? OR object_key=?)
 AND ? NOT IN (${RESTRICTED_IDS})
 AND NOT EXISTS(SELECT 1 FROM metadata WHERE key IN (?,?))
 THEN ? ELSE NULL END)`;
 const statements=[
 {sql:guard,args:[p.id,JSON.stringify(p.rules),jkey,p.actor,p.id,p.originalKey,p.originalHash,p.originalSize,p.copyKey,p.finalHash,p.finalSize,p.approvedAt,p.approvedBy,p.id,p.id,p.originalHash,p.id,p.finalKey,p.originalHash,p.finalKey,p.id,rkey,RETIRED_HASH_PREFIX+p.finalHash,jvalue]},
 {sql:"UPDATE media SET object_key=?,sha256=?,size=?,processing='ready' WHERE id=? AND object_key=? AND sha256=? AND size=?",args:[p.finalKey,p.finalHash,p.finalSize,p.id,p.originalKey,p.originalHash,p.originalSize]},
 {sql:"DELETE FROM media_copies WHERE media_id=? AND object_key=? AND sha256=? AND size=? AND status='approved'",args:[p.id,p.copyKey,p.finalHash,p.finalSize]},
 {sql:"INSERT INTO metadata(key,value) VALUES(?,?)",args:[rkey,JSON.stringify({retired:true})]},
 {sql:"INSERT INTO audit(id,actor,action,target,created_at) VALUES(?,?,'rgpd:promotion',?,?)",args:[p.auditId,p.actor,p.id,p.at]},
 {sql:"UPDATE metadata SET value=CASE WHEN EXISTS(SELECT 1 FROM media WHERE id=? AND object_key=? AND sha256=? AND size=? AND processing='ready') AND NOT EXISTS(SELECT 1 FROM media_copies WHERE media_id=?) AND EXISTS(SELECT 1 FROM metadata WHERE key=?) THEN value ELSE NULL END WHERE key=?",args:[p.id,p.finalKey,p.finalHash,p.finalSize,p.id,rkey,jkey]}
 ];
 return {journal,statements};
}
export async function executePromotionBatch(db,p,stageRaw=null){
 const {journal,statements}=buildPromotionBatch(p);
 if(stageRaw!==null){
  const key='rgpd:promotion-stage:'+p.id,stage=JSON.parse(stageRaw);
  if(stage.format!=='srm-promotion-stage-v1'||JSON.stringify(stage.plan)!==JSON.stringify(p))throw Error('Réservation incompatible.');
  // A missing reservation must also fail the batch, not merely affect zero rows.
  statements.unshift({sql:"INSERT INTO metadata(key,value) VALUES(?,CASE WHEN EXISTS(SELECT 1 FROM metadata WHERE key=? AND value=?) THEN 'reserved' ELSE NULL END)",args:['rgpd:promotion-guard:'+p.id,key,stageRaw]});
  statements.push({sql:"DELETE FROM metadata WHERE key IN (?,?)",args:[key,'rgpd:promotion-guard:'+p.id]});
 }
 const result=await db.batch(statements.map(x=>query(db,x.sql,...x.args)));
 if(!Array.isArray(result)||result.length!==statements.length||result.some(x=>x.success===false)||!changed(result[stageRaw===null?1:2])||!changed(result[stageRaw===null?2:3]))throw Error('Résultat de promotion non confirmé : vérifier le journal avant toute reprise.');
 return journal;
}
export function promotionCleanupPlan(m,j,retiredHashes,referencedKeys){
 if(!verifiedPromotion(m,j)||j.phase!=='promoted-pending-object-cleanup'||!(retiredHashes instanceof Set)||!(referencedKeys instanceof Set)||!retiredHashes.has(j.original.sha256)||retiredHashes.has(m.sha256))return {ready:false,keys:[]};
 const valid=(o,prefix)=>o&&typeof o.key==='string'&&o.key.startsWith(prefix)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(o.key.slice(prefix.length))&&/^[a-f0-9]{64}$/.test(o.sha256)&&Number.isSafeInteger(o.size)&&o.size>0;
 if(!valid(j.original,'originals/')||!valid(j.formerCopy,'optimized/')||j.formerCopy.sha256!==m.sha256||j.formerCopy.size!==m.size||j.original.size<=m.size)return {ready:false,keys:[]};
 const keys=[j.original.key,j.formerCopy.key];
 if(new Set(keys).size!==2||keys.includes(m.object_key)||keys.some(k=>referencedKeys.has(k)))return {ready:false,keys:[]};
 return {ready:true,keys,finalKey:m.object_key};
}
// Nettoyage reprenable, non raccordé aux routes ni aux tâches planifiées.
export async function runPromotionCleanupSteps(adapter){
 const first=await adapter.inspect();
 if(first.complete===true)return {complete:true,alreadyComplete:true,removed:0};
 if(first.ready!==true||!Array.isArray(first.keys)||first.keys.length!==2||new Set(first.keys).size!==2)throw Error('Nettoyage non autorisé par le contrôle technique.');
 let removed=0;
 for(const key of first.keys){
  const current=await adapter.inspect();
  if(current.ready!==true||current.token!==first.token||!current.keys.includes(key))throw Error('État modifié : nettoyage suspendu.');
  if(await adapter.authorize(current)!==true)throw Error('Preuves de conservation et de sauvegarde non validées.');
  const exists=await adapter.verifyOld(key,current);
  if(exists===true){await adapter.remove(key,current);removed++;}
  else if(exists!==false)throw Error('État de l’ancien objet inconnu.');
 }
 const last=await adapter.inspect();
 if(last.ready!==true||last.token!==first.token)throw Error('État final modifié.');
 if(await adapter.authorize(last)!==true)throw Error('Autorisation de clôture non confirmée.');
 for(const key of first.keys)if(await adapter.verifyOld(key,last)!==false)throw Error('Ancien objet encore présent.');
 await adapter.complete(last);
 return {complete:true,alreadyComplete:false,removed};
}
export async function inspectPromotionCleanup(env,id){
 id=mediaId(id);
 const db=env.DB;
 const m=await first(db,'SELECT * FROM media WHERE id=?',id),row=await first(db,'SELECT value FROM metadata WHERE key=?','rgpd:promotion:'+id);
 if(!row||!m)fail(409,'Journal de promotion indisponible.');
 const j=JSON.parse(row.value);
 if(!verifiedPromotion(m,j))fail(409,'Version finale ou journal incohérent.');
 if(j.phase==='complete')return {complete:true};
 if(!env.MEDIA||!env.RGPD_REGISTRY||env.MEDIA===env.RGPD_REGISTRY)fail(503,'Stockages indépendants non raccordés.');
 if(await isRestrictedMedia(db,id))fail(409,'Document devenu confidentiel : autre procédure nécessaire.');
 const refs=await rows(db,'SELECT object_key FROM media UNION SELECT object_key FROM media_copies');
 const local=await currentRestoreRegistry(db),union=await independentRegistryUnion(env,local);
 if(JSON.stringify(canonicalRegistry(local))!==JSON.stringify(canonicalRegistry(union)))fail(409,'Registre divergent.');
 const plan=promotionCleanupPlan(m,j,new Set(local.retiredHashes),new Set(refs.map(x=>x.object_key)));
 if(!plan.ready)fail(409,'Anciennes clés encore utilisées ou journal invalide.');
 const sync=await syncIndependentRegistry(env);
 if(!sync.synced)fail(503,'Registre indépendant non vérifié.');
 const bytes=await backupObject(env,m);
 if(fileType(bytes)!=='application/pdf')fail(409,'Version finale non vérifiée.');
 return {...plan,id,token:await digest(row.value),journalRaw:row.value,journal:j,registryHash:sync.hash,simulation:false};
}
export async function resumePromotionCleanup(env,id,authorize){
 if(typeof authorize!=='function')fail(403,'Validation indépendante requise.');
 return runPromotionCleanupSteps({
  inspect:()=>inspectPromotionCleanup(env,id),
  authorize,
  async verifyOld(key,state){
   const spec=[state.journal.original,state.journal.formerCopy].find(x=>x.key===key);
   if(!spec||key===state.finalKey)fail(409,'Clé de nettoyage invalide.');
   const head=await env.MEDIA.head(key);if(!head)return false;
   if(head.size!==spec.size)fail(409,'Ancien objet modifié.');
   const bytes=await backupObject(env,{object_key:key,sha256:spec.sha256,size:spec.size,mime:'application/pdf'});
   if(fileType(bytes)!=='application/pdf')fail(409,'Ancien objet non vérifié.');
   return true;
  },
  async remove(key,state){
   const refs=await first(env.DB,'SELECT object_key FROM media WHERE object_key=? UNION SELECT object_key FROM media_copies WHERE object_key=? LIMIT 1',key,key);
   if(refs||key===state.finalKey)fail(409,'Objet encore référencé.');
   await env.MEDIA.delete(key);
   if(await env.MEDIA.head(key))fail(503,'Suppression non confirmée.');
  },
  async complete(state){
   const j={...state.journal,phase:'complete',completedAt:now()};
   const result=await exec(env.DB,'UPDATE metadata SET value=? WHERE key=? AND value=?',JSON.stringify(j),'rgpd:promotion:'+id,state.journalRaw);
   if(!changed(result))fail(409,'Journal modifié : vérifier avant reprise.');
  }
 });
}
// F8.1A.7i — orchestration candidate. Aucun endpoint ni Cron ne l'appelle.
export function promotionPlanFromSnapshot(snapshot,actor,stageId,auditId,at,rawRules){
 if(!snapshot||snapshot.blockers.length||!snapshot.original||!snapshot.copy)throw Error('Document non admissible.');
 const m=snapshot.original,c=snapshot.copy;
 const p={id:m.id,originalKey:m.object_key,copyKey:c.object_key,finalKey:'originals/'+stageId,originalHash:m.sha256,finalHash:c.sha256,originalSize:m.size,finalSize:c.size,actor,auditId,at,approvedAt:c.approved_at,approvedBy:c.approved_by,rules:rawRules};
 buildPromotionBatch(p);
 return p;
}
export async function runPromotionOrchestration(adapter){
 // Le verrou doit couvrir TOUTES les opérations concurrentes sur le document
 // et les sauvegardes/restaurations. Il appartient à l'intégration hébergeur.
 return adapter.withExclusive(async()=>{
  let state=await adapter.inspect();
  if(state.phase==='complete')return {phase:'complete',alreadyComplete:true};
  if(state.phase==='promoted'){
   if(await adapter.authorize('cleanup',state)!==true)return {phase:'promoted',blocked:'authorization'};
   const result=await adapter.cleanup(state);
   if(result?.complete!==true)throw Error('Clôture non confirmée.');
   return {phase:'complete',alreadyComplete:false};
  }
  if(!['new','staged'].includes(state.phase)||await adapter.authorize('stage',state)!==true)return {phase:state.phase,blocked:'authorization'};
  if(state.phase==='new')state=await adapter.reserve(state);
  if(state.phase!=='staged')throw Error('Réservation non confirmée.');
  await adapter.stage(state);
  const current=await adapter.inspect();
  if(current.phase!=='staged'||current.token!==state.token)throw Error('Plan modifié pendant le staging.');
  if(await adapter.authorize('promote',current)!==true)return {phase:'staged',blocked:'authorization'};
  await adapter.promote(current);
  state=await adapter.inspect();
  if(state.phase!=='promoted')throw Error('Promotion non confirmée : inspecter le journal avant reprise.');
  if(await adapter.authorize('cleanup',state)!==true)return {phase:'promoted',blocked:'authorization'};
  const result=await adapter.cleanup(state);
  if(result?.complete!==true)throw Error('Clôture non confirmée.');
  return {phase:'complete',alreadyComplete:false};
 });
}
export async function promotionStageState(env,user,id){
 admin(user);id=mediaId(id);
 const db=env.DB,m=await first(db,'SELECT * FROM media WHERE id=?',id);
 const j=await first(db,'SELECT value FROM metadata WHERE key=?','rgpd:promotion:'+id);
 if(j){const journal=JSON.parse(j.value);if(!verifiedPromotion(m,journal))fail(409,'Journal incompatible.');return {phase:journal.phase==='complete'?'complete':'promoted',id,journal,token:await digest(j.value)};}
 const stage=await first(db,'SELECT value FROM metadata WHERE key=?','rgpd:promotion-stage:'+id);
 const snap=await promotionSnapshot(db,id);
 if(snap.blockers.length)fail(409,'Conditions de promotion non satisfaites.');
 if(stage){
  const record=JSON.parse(stage.value);
  if(record.format!=='srm-promotion-stage-v1'||record.fingerprint!==snap.fingerprint||record.plan?.id!==id||record.plan.actor!==user.id)fail(409,'Réservation obsolète ou non attribuée à cet administrateur.');
  buildPromotionBatch(record.plan);
  return {phase:'staged',id,plan:record.plan,fingerprint:snap.fingerprint,token:await digest(stage.value),raw:stage.value};
 }
 return {phase:'new',id,fingerprint:snap.fingerprint,token:snap.fingerprint};
}
export async function reservePromotionStage(env,user,state){
 if(state.phase!=='new')fail(409,'État de réservation invalide.');
 const db=env.DB,snap=await promotionSnapshot(db,state.id);
 if(snap.fingerprint!==state.fingerprint||snap.blockers.length)fail(409,'Périmètre modifié.');
 const rules=[];
 for(const scope of snap.rules){
  const key=RETENTION_RULE_PREFIX+retentionScope(scope.kind,scope.category),r=await first(db,'SELECT value FROM metadata WHERE key=?',key);
  if(!r||JSON.stringify(JSON.parse(r.value))!==JSON.stringify(scope.rule))fail(409,'Règle modifiée.');
  rules.push({key,value:r.value});
 }
 const plan=promotionPlanFromSnapshot(snap,user.id,uuid(),uuid(),now(),rules),record={format:'srm-promotion-stage-v1',fingerprint:snap.fingerprint,plan};
 await exec(db,'INSERT INTO metadata(key,value) VALUES(?,?)','rgpd:promotion-stage:'+state.id,JSON.stringify(record));
 return promotionStageState(env,user,state.id);
}
export async function verifyPromotionStage(env,state){
 const p=state.plan;
 if(state.phase!=='staged'||!env.MEDIA)fail(409,'Réservation indisponible.');
 buildPromotionBatch(p);
 const refs=await first(env.DB,'SELECT object_key FROM media WHERE object_key=? UNION SELECT object_key FROM media_copies WHERE object_key=? LIMIT 1',p.finalKey,p.finalKey);
 if(refs)fail(409,'Clé de préparation déjà référencée.');
 async function checkOriginal(){const old=await backupObject(env,{object_key:p.originalKey,size:p.originalSize,sha256:p.originalHash,mime:'application/pdf'});if(fileType(old)!=='application/pdf')fail(409,'Original invalide.');}
 await checkOriginal();
 const spec={object_key:p.finalKey,size:p.finalSize,sha256:p.finalHash,mime:'application/pdf'};
 const existing=await env.MEDIA.head(p.finalKey);
 async function verifyCopyAndStage(){
  const bytes=await backupObject(env,{...spec,object_key:p.copyKey});
  if(fileType(bytes)!=='application/pdf')fail(409,'Copie invalide.');
  if(!existing){
   // Ecriture conditionnelle : ne jamais écraser une clé préexistante.
   await env.MEDIA.put(p.finalKey,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/pdf'}});
  }
 }
 await verifyCopyAndStage();
 const final=await backupObject(env,spec);
 if(fileType(final)!=='application/pdf')fail(409,'Fichier préparé invalide.');
 return true;
}
export async function orchestratePromotionCandidate(env,user,id,controls){
 admin(user);id=mediaId(id);
 if(!controls||typeof controls.withExclusive!=='function'||typeof controls.authorize!=='function')fail(403,'Orchestration et autorisations indépendantes requises.');
 if(!env.MEDIA||!env.RGPD_REGISTRY||env.MEDIA===env.RGPD_REGISTRY)fail(503,'Stockages indépendants non raccordés.');
 // This is an internal integration seam, not an endpoint. The controls must
 // be provided by trusted server infrastructure, never by HTTP request data.
 return runPromotionOrchestration({
  withExclusive:work=>controls.withExclusive(id,work),
  inspect:()=>promotionStageState(env,user,id),
  authorize:async(phase,state)=>{
   if(await controls.authorize(phase,state)!==true)return false;
   if(phase==='promote'){
    const local=await currentRestoreRegistry(env.DB),union=await independentRegistryUnion(env,local);
    if(JSON.stringify(canonicalRegistry(local))!==JSON.stringify(canonicalRegistry(union)))return false;
    const sync=await syncIndependentRegistry(env);return sync.synced===true;
   }
   return true;
  },
  reserve:state=>reservePromotionStage(env,user,state),
  stage:state=>verifyPromotionStage(env,state),
  promote:state=>executePromotionBatch(env.DB,state.plan,state.raw),
  cleanup:()=>resumePromotionCleanup(env,id,async state=>controls.authorize('cleanup-object',state))
 });
}
async function revokePdfCopy(env,user,id){admin(user);const m=await copyOwner(env.DB,user,id),c=await mediaCopy(env.DB,id);if(!c||c.status!=='approved')fail(409,'Aucune copie validée.');const obj=await env.MEDIA.head(m.object_key);if(!obj||obj.size!==m.size)fail(409,'Original indisponible : retour impossible.');const done=await exec(env.DB,"UPDATE media_copies SET status='pending',approved_at=NULL,approved_by=NULL WHERE media_id=? AND status='approved' AND sha256=?",id,c.sha256);if(!changed(done))fail(409,'Copie déjà modifiée.');await audit(env.DB,user.id,'pdf-copy:reopened',id);return json({copy:copyView(await mediaCopy(env.DB,id))})}
function retentionCandidate(created,nowIso){const date=new Date(created),nowDate=new Date(nowIso);if(!Number.isFinite(+date)||!Number.isFinite(+nowDate))return false;const year=date.getUTCFullYear()+2,month=date.getUTCMonth(),day=Math.min(date.getUTCDate(),new Date(Date.UTC(year,month+1,0)).getUTCDate());date.setUTCDate(1);date.setUTCFullYear(year);date.setUTCMonth(month);date.setUTCDate(day);return nowDate>=date}
async function recordMediaDerivation(db,id,parent){if(parent)await exec(db,'INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)','rgpd:derived:'+id+':'+parent,'{}')}
async function uploadMedia(req,env,user){if(!env.MEDIA)fail(503,'Stockage des fichiers indisponible.');let name;try{name=decodeURIComponent(req.headers.get('X-File-Name')||'')}catch{fail(400,'Nom de fichier invalide.')}name=str(name,180).replace(/[\\\/]/g,'_');if(!name||req.headers.get('X-Publication-Rights')!=='confirmed')fail(400,'Confirmez les droits et la possibilité de publication.');let data=await readUpload(req,mediaLimit(req.headers.get('Content-Type')));const mime=fileType(data);if(!mime||mime!==req.headers.get('Content-Type'))fail(415,'Seuls les fichiers PDF, PNG, JPEG et WebP valides sont acceptés.');const parent=req.headers.get('X-Source-Pdf');if(parent){if(!mime.startsWith('image/'))fail(400,'Une couverture doit être une image.');await copyOwner(env.DB,user,parent);if(await isRestrictedMedia(env.DB,parent))fail(409,'PDF source retiré de la diffusion.');}const rawSha=hex(await crypto.subtle.digest('SHA-256',data));await assertUnrestrictedHash(env.DB,rawSha);if(mime.startsWith('image/'))data=stripImageMetadata(data,mime);const sha=hex(await crypto.subtle.digest('SHA-256',data));if(sha!==rawSha)await assertUnrestrictedHash(env.DB,sha);const duplicate=await first(env.DB,'SELECT * FROM media WHERE owner_id=? AND sha256=?',user.id,sha);if(duplicate){if(await isRestrictedMedia(env.DB,duplicate.id))fail(409,'Fichier retiré de la diffusion.');await recordMediaDerivation(env.DB,duplicate.id,parent);if(parent&&await isRestrictedMedia(env.DB,duplicate.id))fail(409,'PDF source retiré de la diffusion.');return json(mediaView(duplicate));}const id=uuid(),key='originals/'+id,created=now();const record={id,owner_id:user.id,object_key:key,name,mime,size:data.length,sha256:sha,created_at:created,processing:'original'};const reserve=await exec(env.DB,'INSERT INTO media(id,owner_id,object_key,name,mime,size,sha256,created_at) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(size),0) FROM media)+(SELECT COALESCE(SUM(size),0) FROM media_copies)+?<=?',id,user.id,key,name,mime,data.length,sha,created,data.length,PILOT_MEDIA_LIMIT);if(!changed(reserve))fail(507,'Quota global de 1 Gio atteint.');try{await env.MEDIA.put(key,data,{httpMetadata:{contentType:mime}})}catch(e){await exec(env.DB,'DELETE FROM media WHERE id=?',id);fail(503,'Échec du stockage du fichier.')}await recordMediaDerivation(env.DB,id,parent);if(parent&&await isRestrictedMedia(env.DB,id))fail(409,'PDF source retiré de la diffusion.');return json(mediaView(record),201)}
const LEGACY_IMAGES=[{"id":"pat-001","page":"eglise","name":"HISTOIRE-cache_2411829095.jpg","url":"https://static.neopse.com/medias/p/5038/site/ad/f3/7e/adf37e18f0138cbdbb77098426b50d35ca6c2c95.jpg?v=v1"},{"id":"pat-002","page":"eglise","name":"HISTOIRE-cache_2411829235.jpg","url":"https://static.neopse.com/medias/p/5038/site/9e/33/7b/9e337b2e32c644576a76b5e72292da0ca7583578.jpg?v=v1"},{"id":"pat-003","page":"chateaux","name":"CHATEAU DE LA MOTTE-cache_2460694023.jpg","url":"https://static.neopse.com/medias/p/5038/site/01/8d/ff/018dffd85ec5bc8c5b7507558c66edb7977e6e1f.jpg?v=v1"},{"id":"pat-004","page":"chateaux","name":"LA MOTTE.jpg","url":"https://static.neopse.com/medias/p/5038/site/2c/18/0e/2c180e68735f5638240edb1691e94e7571b043fd.jpg?v=v1"},{"id":"pat-005","page":"chateaux","name":"MOTTE DE LA FOREST-cache_2460693691.jpg","url":"https://static.neopse.com/medias/p/5038/site/33/da/5a/33da5a9d002022a3c0d1629c847dd49827f2728a.jpg?v=v1"},{"id":"pat-006","page":"chateaux","name":"CHAMARANDE-cache_2460693588.jpg","url":"https://static.neopse.com/medias/p/5038/site/86/37/44/86374420716977360e367d790d26baa9c3570781.jpg?v=v1"},{"id":"pat-007","page":"chateaux","name":"HAUTE MAISON-cache_2460693853.jpg","url":"https://static.neopse.com/medias/p/5038/site/cf/ef/f9/cfeff9f2056324c177872b2bb5c43d0bfc13a37f.jpg?v=v1"},{"id":"pat-008","page":"chateaux","name":"HAUTE MAISON-cache_2460693898.jpg","url":"https://static.neopse.com/medias/p/5038/site/cd/15/ae/cd15ae1e971e237cd67b68c4e18889636b349b7e.jpg?v=v1"},{"id":"pat-009","page":"chateaux","name":"HAUTE MAISON-cache_2460693897.jpg","url":"https://static.neopse.com/medias/p/5038/site/84/e8/48/84e848438c00f56bd09c1e9f3aeba6b2a0734c29.jpg?v=v1"},{"id":"pat-010","page":"chateaux","name":"582-saint-romain-le-motte-chateau-grand-mareuil.jpg","url":"https://static.neopse.com/medias/p/5038/site/ad/e3/ca/ade3ca2b25f86d7a90be913878ad651fce10cc17.jpg?v=v1"},{"id":"pat-011","page":"chateaux","name":"LA BROSSE-cache_2460693581.jpg","url":"https://static.neopse.com/medias/p/5038/site/94/2f/85/942f8586b20dbfd907bddf0fa3cc2425349968bf.jpg?v=v1"},{"id":"pat-012","page":"chateaux","name":"LE TEMPLE-cache_2460694165.jpg","url":"https://static.neopse.com/medias/p/5038/site/10/bf/c9/10bfc9c85a07723135f5a70bfe9ff7d1c68b1965.jpg?v=v1"},{"id":"pat-013","page":"chateaux","name":"SENOUCE-cache_2460694652.jpg","url":"https://static.neopse.com/medias/p/5038/site/48/3e/eb/483eeb7b40c29b2d8e1c5c641654083bebaa44c8.jpg?v=v1"},{"id":"pat-014","page":"chateaux","name":"SENOUCHE-ANCIEN DESSIN.jpg","url":"https://static.neopse.com/medias/p/5038/site/8f/57/b7/8f57b7bd6dda3f927f8639d2b186211b49d80d40.jpg?v=v1"},{"id":"pat-015","page":"chateaux","name":"TREBANDE-cache_2460694755.jpg","url":"https://static.neopse.com/medias/p/5038/site/eb/1a/f4/eb1af4c4b3a953722c82ac0244cf492cf5958aa6.jpg?v=v1"},{"id":"pat-016","page":"chateaux","name":"VAUX-cache_2460694843.jpg","url":"https://static.neopse.com/medias/p/5038/site/59/5f/c7/595fc72929a96ca922bf6f792508fb6ad76ec43e.jpg?v=v1"}];
function attachmentLimit(kind){return kind==='pages'?60:6}
function legacyImageSpec(id,page){return LEGACY_IMAGES.find(x=>x.id===id&&x.page===page)||null}
async function legacyImageDownload(item,fetcher=fetch){if(!item||!/^https:\/\/static\.neopse\.com\/medias\/p\/5038\/site\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{40}\.jpg\?v=v1$/.test(item.url))fail(400,'Illustration non répertoriée.');const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);try{const res=await fetcher(item.url,{method:'GET',redirect:'error',signal:controller.signal,headers:{Accept:'image/jpeg,image/png,image/webp'}});if(!res.ok||res.redirected)fail(502,'Image indisponible chez l’ancien hébergeur.');const length=Number(res.headers.get('Content-Length'));if(length>MEDIA_LIMIT)fail(413,'Image supérieure à 5 Mio.');const bytes=await readUpload(res),mime=fileType(bytes);if(!['image/jpeg','image/png','image/webp'].includes(mime)||res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()!==mime)fail(415,'L’ancienne adresse ne renvoie pas une image valide.');return {bytes,mime}}catch(e){if(e.status)throw e;fail(502,'Téléchargement de l’ancienne image impossible.')}finally{clearTimeout(timeout)}}
async function importLegacyImage(req,env,user){admin(user);const b=await body(req);if(b.rights!==true)fail(400,'Confirmez les droits de diffusion.');const item=legacyImageSpec(b.id,b.page);if(!item)fail(404,'Illustration non répertoriée pour cette page.');if(!env.MEDIA)fail(503,'Stockage indisponible.');const {bytes,mime}=await legacyImageDownload(item);const name=item.name.replace(/\.[^.]+$/,mime==='image/png'?'.png':mime==='image/webp'?'.webp':'.jpg');const upload=new Request(new URL('/api/media',req.url),{method:'POST',headers:{'Content-Type':mime,'X-File-Name':encodeURIComponent(name),'X-Publication-Rights':'confirmed'},body:bytes});const result=await uploadMedia(upload,env,user);await audit(env.DB,user.id,'legacy-image:import',item.id);return result}
async function allowedAttachments(db,user,attachments,old=[],draft=false,limit=6){if(!Array.isArray(attachments)||attachments.length>limit)fail(400,limit+' pièces jointes au maximum.');const ids=[...new Set(attachments.map(a=>mediaId(a?.id)))],out=[],seen=new Set();if(!ids.length)return out;const restricted=await restrictedMediaSet(db);const placeholders=ids.map(()=>'?').join(',');const media=new Map((await rows(db,'SELECT * FROM media WHERE id IN ('+placeholders+')',...ids)).map(x=>[x.id,x]));const pdfIds=[...media.values()].filter(x=>x.mime==='application/pdf').map(x=>x.id);const copies=new Map(pdfIds.length?(await rows(db,'SELECT * FROM media_copies WHERE media_id IN ('+pdfIds.map(()=>'?').join(',')+')',...pdfIds)).map(x=>[x.media_id,x]):[]);for(const a of attachments){const id=mediaId(a?.id);if(seen.has(id))continue;seen.add(id);const m=media.get(id);if(!m||user.role!=='admin'&&m.owner_id!==user.id&&!old.some(x=>x.id===id))fail(403,'Pièce jointe non autorisée.');const alt=str(a.alt??'',500),caption=str(a.caption??'',500),credit=str(a.credit??'',500),analysis=m.mime==='application/pdf'?cleanPdfAnalysis(a.pdfAnalysis):null;if(restricted.has(id)&&(!draft||user.role!=='admin'))fail(409,'Fichier confidentiel ou en quarantaine.');if(!draft&&m.mime.startsWith('image/')&&(!alt||!credit))fail(400,'Texte alternatif et crédit requis pour chaque image.');const crop=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,Math.round(v))):50;const optimized=m.mime==='application/pdf'?copyView(copies.get(id)):null,finalized=!optimized&&m.processing==='ready'&&!!(await promotedMediaEntry(db,m));out.push({...mediaView(m),...(finalized?{finalized:true}:{}),...(optimized?{optimized}:{}),alt,caption,credit,...(analysis?{pdfAnalysis:analysis}:{}),...(m.mime.startsWith('image/')?{cropX:crop(a.cropX),cropY:crop(a.cropY),cropZoom:typeof a.cropZoom==='number'&&Number.isFinite(a.cropZoom)?Math.max(100,Math.min(300,Math.round(a.cropZoom))):100,...(['contain','cover'].includes(a.cropMode)?{cropMode:a.cropMode}:{})}:{})})}if(out.reduce((n,a)=>n+encoder.encode(a.pdfAnalysis?.text||'').length,0)>42000)fail(400,'Le texte extrait cumulé dépasse 42 ko : réduire les extraits avant enregistrement.');return out}
async function serveMedia(req,env,id){if(!env.MEDIA)fail(503,'Stockage indisponible.');id=mediaId(id);const m=await first(env.DB,'SELECT * FROM media WHERE id=?',id);if(!m)fail(404,'Fichier introuvable.');const user=(await gate(req,env))?null:await session(req,env.DB);const restricted=await isRestrictedMedia(env.DB,id);if(restricted&&user?.role!=='admin')fail(404,'Fichier introuvable.');const {value:cms}=await cmsRecord(env.DB),visible=JSON.stringify(cmsVisibleNodes(cms.config).filter(x=>CMS_CUSTOM.test(x.id)).map(x=>x.id));const published=await first(env.DB,"SELECT 1 AS yes FROM documents d, json_each(d.payload,'$.attachments') a WHERE coalesce(json_extract(d.payload,'$.deleted'),0)=0 AND ((d.kind='pages' AND (d.item_id NOT LIKE 'page-%' OR d.item_id IN (SELECT value FROM json_each(?)))) OR (d.kind IN ('news','events','docs','assos') AND json_extract(d.payload,'$.published')=1)) AND json_extract(a.value,'$.id')=? LIMIT 1",visible,id);if(!published&&(!user||user.role!=='admin'&&user.id!==m.owner_id))fail(404,'Fichier introuvable.');const params=new URL(req.url).searchParams,copy=m.mime==='application/pdf'?await mediaCopy(env.DB,id):null,privileged=!!user&&(user.role==='admin'||user.id===m.owner_id),explicit=params.get('copy')==='1';const finalized=!copy&&m.processing==='ready'&&!!(await promotedMediaEntry(env.DB,m));if(explicit&&!finalized&&(!copy||copy.status==='uploading'||copy.status!=='approved'&&!privileged))fail(404,'Copie indisponible.');const useCopy=!finalized&&(explicit||params.get('original')!=='1'&&copy?.status==='approved');let key=useCopy?copy.object_key:m.object_key,size=useCopy?copy.size:m.size,name=useCopy?m.name.replace(/\.pdf$/i,'')+'-consultation.pdf':m.name;let obj=req.method==='HEAD'?await env.MEDIA.head(key):await env.MEDIA.get(key);if(!obj&&useCopy&&!explicit){key=m.object_key;size=m.size;name=m.name;obj=req.method==='HEAD'?await env.MEDIA.head(key):await env.MEDIA.get(key)}if(!obj)fail(404,'Fichier indisponible.');return response(req.method==='HEAD'?null:obj.body,200,{'Content-Type':m.mime,'Content-Length':String(size),'Content-Disposition':(m.mime==='application/pdf'?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(name),'X-Content-Type-Options':'nosniff'})}

// ZIP32 sans compression additionnelle : lecture d'un fichier à la fois, sans dépendance.
const ZIP_CRC=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
function zipCrc(data){let c=0xffffffff;for(const b of data)c=ZIP_CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
function zipHeader(length,values){const b=new Uint8Array(length),v=new DataView(b.buffer);for(const [off,size,n] of values)size===2?v.setUint16(off,n,true):v.setUint32(off,n,true);return b}
function backupPath(name){return typeof name==='string'&&name.length<=180&&/^[a-zA-Z0-9._/-]+$/.test(name)&&!name.startsWith('/')&&name.split('/').every(x=>x&&x!=='.'&&x!=='..')}
export async function* backupZip(entries){const central=[],manifest=[],seen=new Set();let offset=0;const max=0xffffffff;async function* append(name,data,hash=true){if(!backupPath(name)||seen.has(name)||!(data instanceof Uint8Array)||central.length>=65534||offset+data.length+1024>max)throw Error('Entrée ZIP invalide');seen.add(name);const n=encoder.encode(name),crc=zipCrc(data),size=data.length,at=offset,flags=0x800;const head=zipHeader(30,[[0,4,0x04034b50],[4,2,20],[6,2,flags],[12,2,33],[14,4,crc],[18,4,size],[22,4,size],[26,2,n.length]]);const dir=zipHeader(46,[[0,4,0x02014b50],[4,2,20],[6,2,20],[8,2,flags],[14,2,33],[16,4,crc],[20,4,size],[24,4,size],[28,2,n.length],[42,4,at]]);central.push([dir,n]);offset+=head.length+n.length+size;if(hash)manifest.push({path:name,size,sha256:hex(await crypto.subtle.digest('SHA-256',data))});yield head;yield n;yield data}for await(const e of entries){if(e.name==='manifest.json')throw Error('Nom réservé');yield* append(e.name,e.data)}yield* append('manifest.json',encoder.encode(JSON.stringify({format:'srm-backup-v1',files:manifest},null,2)),false);const start=offset;let count=0;for(const [h,n] of central){yield h;yield n;count+=h.length+n.length}if(start+count+22>max)throw Error('Archive ZIP trop volumineuse');yield zipHeader(22,[[0,4,0x06054b50],[8,2,central.length],[10,2,central.length],[12,4,count],[16,4,start]])}
function generatorStream(iterator){return new ReadableStream({async pull(controller){try{const next=await iterator.next();if(next.done)controller.close();else controller.enqueue(next.value)}catch(e){controller.error(e)}},async cancel(){await iterator.return?.()}})}
const BACKUP_TABLES=['accounts','documents','revisions','proposals','audit','metadata','media','media_copies'];

const BACKUP_ORDER={accounts:'id',documents:'kind,item_id',revisions:'kind,item_id,revision',proposals:'id',audit:'id',metadata:'key',media:'id',media_copies:'media_id'};
const COVER_KEY=/^bulletin-cover-[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.jpg$/;
async function backupCovers(env){if(!env.MEDIA||!env.MEDIA.list)fail(503,'Inventaire du stockage indisponible.');let cursor,all=[];do{const page=await env.MEDIA.list({prefix:'bulletin-cover-',limit:1000,...(cursor?{cursor}:{})});for(const o of page.objects){if(!COVER_KEY.test(o.key)||!Number.isSafeInteger(o.size)||o.size<1||o.size>5*1024*1024)fail(409,'Couverture de bulletin invalide.');all.push({key:o.key,size:o.size,etag:o.etag||''})}cursor=page.truncated?page.cursor:null;if(page.truncated&&!cursor)fail(503,'Inventaire incomplet.')}while(cursor);return all.sort((a,b)=>a.key.localeCompare(b.key))}
function backupTextAssets(assets){if(!assets.backupFiles||!['worker.mjs','schema.sql','server.mjs','restore.mjs','LISEZ-MOI.txt','vendor/ocr/manifest.json'].every(k=>typeof assets.backupFiles[k]==='string'))fail(503,'Paquet logiciel indisponible.');return {...assets.backupFiles,'site.html':assets.site,'gestion.html':assets.admin}}
async function backupCatalog(env,assets){const software=[];for(const [path,value] of Object.entries(backupTextAssets(assets))){const data=encoder.encode(value);software.push({path,size:data.length,sha256:hex(await crypto.subtle.digest('SHA-256',data))})}for(const [name,git] of Object.entries(PDF_VENDOR))software.push({path:'vendor/pdfjs/'+name,git});for(const [name,[,size,git]] of Object.entries(OCR_ASSETS))software.push({path:'vendor/ocr/'+name,size,git});return {format:'srm-backup-v1',tables:BACKUP_TABLES,software,covers:await backupCovers(env)}}
async function backupPage(db,u){const table=u.searchParams.get('table'),offset=Number(u.searchParams.get('offset')||0);if(!Object.hasOwn(BACKUP_ORDER,table)||!Number.isSafeInteger(offset)||offset<0||offset>10000000)fail(400,'Page de sauvegarde invalide.');return json({rows:await rows(db,'SELECT * FROM '+table+' ORDER BY '+BACKUP_ORDER[table]+' LIMIT 20 OFFSET ?',offset)})}
async function backupAsset(req,env,assets,u){
 const path=u.searchParams.get('path')||'',texts=backupTextAssets(assets);
 if(Object.hasOwn(texts,path))return response(texts[path],200,{'Content-Type':'application/octet-stream'});
 if(path.startsWith('vendor/pdfjs/'))return pdfVendor(req,assets,path.slice(13));
 if(path.startsWith('vendor/ocr/'))return serveOcr(req,env,assets,path.slice(11));
 if(!path.startsWith('media/')||!env.MEDIA)fail(404,'Ressource de sauvegarde inconnue.');
 const key=path.slice(6);let expected;
 if(/^originals\/[0-9a-f-]{36}$/.test(key))expected=await first(env.DB,'SELECT size FROM media WHERE object_key=?',key);
 else if(/^optimized\/[0-9a-f-]{36}$/.test(key))expected=await first(env.DB,"SELECT size FROM media WHERE object_key=? UNION ALL SELECT size FROM media_copies WHERE object_key=? AND status<>'uploading' LIMIT 1",key,key);
 else if(COVER_KEY.test(key)){const id=key.slice(15,-4);if(!await first(env.DB,"SELECT id FROM media WHERE id=? AND mime='application/pdf'",id))fail(404,'Couverture inconnue.');const o=await env.MEDIA.get(key);if(!o||o.size>5*1024*1024||o.etag!==(u.searchParams.get('etag')||''))fail(409,'Couverture modifiée ou indisponible.');return response(o.body,200,{'Content-Type':'application/octet-stream','Content-Length':String(o.size)})}
 if(!expected)fail(404,'Fichier inconnu.');const o=await env.MEDIA.get(key);if(!o||o.size!==expected.size)fail(409,'Fichier modifié ou indisponible.');return response(o.body,200,{'Content-Type':'application/octet-stream','Content-Length':String(o.size)})
}

// F8.1A.8 — politique de rotation, simulation uniquement. Inventaire de confiance fourni par l'hébergeur.
export function backupRotationPolicy(input={}){
 const p={dailyDays:input.dailyDays??7,weeklyWeeks:input.weeklyWeeks??4,maxDays:input.maxDays??30,minVerified:input.minVerified??2};
 for(const [k,min,max] of [['dailyDays',1,30],['weeklyWeeks',0,12],['maxDays',7,90],['minVerified',2,10]])if(!Number.isInteger(p[k])||p[k]<min||p[k]>max)throw Error('Paramètre de sauvegarde invalide : '+k);
 if(p.dailyDays>p.maxDays||p.weeklyWeeks*7>p.maxDays)throw Error('La durée maximale doit couvrir les périodes journalière et hebdomadaire.');
 return p;
}
export function planBackupRotation(inventory,policy,at){
 const p=backupRotationPolicy(policy),t=Date.parse(at),day=86400000;
 if(!Number.isFinite(t)||!inventory||inventory.complete!==true||inventory.authenticated!==true||!Array.isArray(inventory.items)||inventory.items.length>10000)throw Error('Inventaire de sauvegardes incomplet ou non authentifié.');
 const ids=new Set(),verified=[],protectedItems=[],unknown=[];
 for(const a of inventory.items){
  if(!a||typeof a.id!=='string'||!a.id||a.id.length>200||ids.has(a.id))throw Error('Identifiant de sauvegarde invalide ou dupliqué.');ids.add(a.id);
  const ts=Date.parse(a.createdAt);
  if(a.hold===true){protectedItems.push({id:a.id,reason:'hold'});continue;}
  if(a.managed!==true||a.complete!==true||a.encrypted!==true||a.integrityVerified!==true||!Number.isFinite(ts)||ts>t||!/^[a-f0-9]{64}$/.test(a.manifestHash||'')){unknown.push({id:a.id,reason:'unverified'});continue;}
  verified.push({id:a.id,ts,manifestHash:a.manifestHash,ageDays:(t-ts)/day,restoreVerified:a.restoreVerified===true});
 }
 verified.sort((a,b)=>b.ts-a.ts||a.id.localeCompare(b.id));
 const keep=new Map(),restorable=verified.filter(a=>a.restoreVerified);
 // Always retain a floor of independently restoration-tested recovery points.
 for(const a of restorable.slice(0,p.minVerified))keep.set(a.id,'recovery-floor');
 if(verified.length)keep.set(verified[0].id,'latest');
 const days=new Set(),weeks=new Set();
 for(const a of verified){
  if(a.ageDays>p.maxDays)continue;
  const utcDay=Math.floor(a.ts/day),week=Math.floor((utcDay+3)/7);
  if(a.ageDays<p.dailyDays&&!days.has(utcDay)){days.add(utcDay);keep.set(a.id,keep.get(a.id)||'daily');}
  else if(a.ageDays>=p.dailyDays&&a.ageDays<p.weeklyWeeks*7&&!weeks.has(week)){weeks.add(week);keep.set(a.id,keep.get(a.id)||'weekly');}
 }
 const blockers=[];
 if(restorable.length<p.minVerified)blockers.push('insufficient-restore-tested-points');
 if(!verified.length||verified[0].ageDays>2)blockers.push('no-recent-verified-backup');
 if(unknown.length)blockers.push('unverified-inventory-items');
 const kept=verified.filter(a=>keep.has(a.id)).map(a=>({id:a.id,reason:keep.get(a.id),overMaxAge:a.ageDays>p.maxDays}));
 if(kept.some(a=>a.overMaxAge))blockers.push('recovery-floor-exceeds-retention');
 const candidates=verified.filter(a=>!keep.has(a.id)).map(a=>({id:a.id,manifestHash:a.manifestHash,reason:a.ageDays>p.maxDays?'expired':'redundant'}));
 return {format:'srm-backup-rotation-plan-v1',simulation:true,automaticDeletion:false,at,policy:p,blockers,kept,protected:protectedItems,unknown,candidates,eligibleForReview:blockers.length===0};
}
const BACKUP_POLICY_KEY='rgpd:backup-policy:v1',BACKUP_ROTATION_STATUS='rgpd:backup-rotation-status:v1';
export async function simulateScheduledBackupRotation(env){
 if(!env.BACKUP_INVENTORY||typeof env.BACKUP_INVENTORY.fetch!=='function')return {configured:false,simulation:true};
 const db=env.DB;
 const row=await first(db,'SELECT value FROM metadata WHERE key=?',BACKUP_POLICY_KEY);
 // Defaults are illustrative, not an approved policy.
 if(!row)return {configured:true,simulation:true,blocked:'policy-not-saved'};
 let result,policy=null;
 try{
  policy=backupRotationPolicy(JSON.parse(row.value).policy);const at=now();
  // Trusted private service binding only; never use a URL supplied by a user.
  const response=await env.BACKUP_INVENTORY.fetch('https://backup-inventory.internal/inventory',{method:'GET',headers:{Accept:'application/json'}});
  if(!response.ok)throw Error('Inventaire indisponible.');
  const raw=await response.text();if(raw.length>4000000)throw Error('Inventaire trop volumineux.');
  const inventory=JSON.parse(raw),stamp=Date.parse(inventory.generatedAt),time=Date.parse(at);
  if(!Number.isFinite(stamp)||stamp>time+60000||time-stamp>900000)throw Error('Inventaire périmé.');
  const plan=planBackupRotation(inventory,policy,at);
  result={configured:true,simulation:true,at,policy,blockers:plan.blockers,kept:plan.kept.length,protected:plan.protected.length,unknown:plan.unknown.length,candidates:plan.candidates.length,automaticDeletion:false};
 }catch{result={configured:true,simulation:true,at:now(),policy,blockers:['inventory-unavailable-or-invalid'],automaticDeletion:false};}
 const saved=await first(db,'SELECT value FROM metadata WHERE key=?',BACKUP_POLICY_KEY);if(!saved||saved.value!==row.value)return {...result,blocked:'policy-changed'};
 await exec(db,"INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",BACKUP_ROTATION_STATUS,JSON.stringify(result));
 return result;
}
async function backupPolicyStatus(env,user){
 admin(user);const db=env.DB,row=await first(db,'SELECT value FROM metadata WHERE key=?',BACKUP_POLICY_KEY),status=await first(db,'SELECT value FROM metadata WHERE key=?',BACKUP_ROTATION_STATUS);
 const policy=backupRotationPolicy(row?JSON.parse(row.value).policy:{});
 const last=status?JSON.parse(status.value):null;
 return json({policy,saved:!!row,simulation:true,automaticDeletion:false,inventoryConnected:!!env.BACKUP_INVENTORY,lastPlan:last&&JSON.stringify(last.policy)===JSON.stringify(policy)?last:null,note:'Rotation en simulation ; aucun fichier supprimé.'});
}
async function setBackupPolicy(db,user,b){
 admin(user);let policy;try{policy=backupRotationPolicy(b)}catch(e){fail(400,e.message)}
 const value=JSON.stringify({policy,at:now(),actor:user.id});
 await db.batch([query(db,"INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",BACKUP_POLICY_KEY,value),query(db,'INSERT INTO audit VALUES(?,?,?,?,?)',uuid(),user.id,'rgpd:backup-policy',BACKUP_POLICY_KEY,now())]);
 return json({ok:true,policy,automaticDeletion:false});
}
async function backupSnapshot(db){const result=await db.batch(BACKUP_TABLES.map(t=>query(db,'SELECT * FROM '+t)));if(result.length!==BACKUP_TABLES.length||result.some(r=>!Array.isArray(r.results)))fail(503,'Instantané de sauvegarde indisponible.');const tables=Object.fromEntries(BACKUP_TABLES.map((t,i)=>[t,result[i].results]));if(tables.media_copies.some(c=>c.status==='uploading'))fail(409,'Une copie PDF est en cours de dépôt. Réessayez après sa fin.');return {format:'srm-backup-v1',exportedAt:now(),tables}}
async function backupObject(env,m){if(!/^(?:originals|optimized)\/[0-9a-f-]{36}$/.test(m.object_key)||!Number.isSafeInteger(m.size)||m.size<1||m.size>mediaLimit(m.object_key.startsWith('optimized/')?'application/pdf':m.mime)||!env.MEDIA)throw Error('Média invalide ou stockage indisponible');const o=await env.MEDIA.get(m.object_key);if(!o||o.size!==m.size)throw Error('Média manquant');const bytes=o.arrayBuffer?new Uint8Array(await o.arrayBuffer()):new Uint8Array(o.body);if(bytes.length!==m.size||hex(await crypto.subtle.digest('SHA-256',bytes))!==m.sha256)throw Error('Intégrité média non vérifiée');return bytes}
async function* backupEntries(req,env,assets,snapshot,data){yield {name:'backup.json',data};for(const [name,value] of Object.entries(assets.backupFiles)){if(typeof value!=='string')throw Error('Ressource de sauvegarde invalide');yield {name,data:encoder.encode(value)}}yield {name:'site.html',data:encoder.encode(assets.site)};yield {name:'gestion.html',data:encoder.encode(assets.admin)};for(const name of Object.keys(PDF_VENDOR)){const res=await pdfVendor(req,assets,name);yield {name:'vendor/pdfjs/'+name,data:new Uint8Array(await res.arrayBuffer())}}for(const name of Object.keys(OCR_ASSETS)){const res=await serveOcr(req,env,assets,name);yield {name:'vendor/ocr/'+name,data:new Uint8Array(await res.arrayBuffer())}}for(const m of [...snapshot.tables.media,...snapshot.tables.media_copies])yield {name:'media/'+m.object_key,data:await backupObject(env,m)};for(const c of snapshot.covers||[]){const o=await env.MEDIA.get(c.key);if(!o||o.size!==c.size||o.etag!==c.etag)throw Error('Couverture modifiée');yield {name:'media/'+c.key,data:o.arrayBuffer?new Uint8Array(await o.arrayBuffer()):new Uint8Array(o.body)}}}
async function exportBackup(req,env,assets,user){admin(user);if(!assets.backupFiles||!['worker.mjs','schema.sql','server.mjs','restore.mjs','LISEZ-MOI.txt'].every(k=>typeof assets.backupFiles[k]==='string'))fail(503,'Le paquet logiciel de sauvegarde est indisponible.');const snapshot=await backupSnapshot(env.DB);snapshot.covers=await backupCovers(env);const data=encoder.encode(JSON.stringify(snapshot));if(data.length>32*1024*1024)fail(413,'Données trop volumineuses pour cet export pilote.');return response(generatorStream(backupZip(backupEntries(req,env,assets,snapshot,data))),200,{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="srm-sauvegarde-'+now().slice(0,10)+'.zip"'})}

const feedbackKeys=["design","navigation","contenus","gestion","secretariat","communal","associations","global"];
const FEEDBACK_NOTICE_VERSION='2026-12-09-v1';
const FEEDBACK_WITHDRAW_PREFIX='rgpd:feedback-withdrawn:';
const feedbackIdOk=id=>typeof id==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
const feedbackSecretOk=secret=>typeof secret==='string'&&/^[a-f0-9]{64}$/.test(secret);
function validFeedbackDay(day){return typeof day==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+'T00:00:00Z'))&&new Date(day+'T00:00:00Z').toISOString().slice(0,10)===day;}
const feedbackHash=async(id,secret)=>digest('srm-feedback-withdraw-v1:'+id+':'+secret);
function validateFeedback(b){
 if(b.consent!==true||b.noticeVersion!==FEEDBACK_NOTICE_VERSION||!feedbackIdOk(b.submissionId)||!feedbackSecretOk(b.withdrawSecret))fail(400,'Consentement, version du formulaire et code de retrait requis. Rechargez le formulaire.');
 if(!b.ratings||typeof b.ratings!=='object'||Array.isArray(b.ratings)||Object.keys(b.ratings).some(k=>!feedbackKeys.includes(k)))fail(400,'Notes invalides.');
 const ratings=Object.fromEntries(feedbackKeys.map(k=>[k,b.ratings[k]??null]));
 if(Object.values(ratings).some(n=>n!==null&&(!Number.isInteger(n)||n<1||n>5))||!Object.values(ratings).some(Number.isInteger))fail(400,'Choisissez au moins une note valide.');
 return {id:b.submissionId,ratings,comment:str(b.comment??'',2000),date:now(),version:'3.14',consent:{accepted:true,version:FEEDBACK_NOTICE_VERSION}};
}
async function saveFeedback(req,db){
 const b=await body(req),x=validateFeedback(b),key='feedback:'+x.id,marker=FEEDBACK_WITHDRAW_PREFIX+x.id;
 x.withdrawHash=await feedbackHash(x.id,b.withdrawSecret);
 const result=await exec(db,"INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE NOT EXISTS(SELECT 1 FROM metadata WHERE key=?) AND (SELECT count(*) FROM metadata WHERE key LIKE 'feedback:%')<500 AND ((SELECT count(*) FROM metadata WHERE key LIKE 'feedback:%' AND substr(json_extract(value,'$.date'),1,10)=?)+(SELECT count(*) FROM metadata WHERE key LIKE 'rgpd:feedback-withdrawn:%' AND json_extract(value,'$.submittedDay')=?))<100",key,JSON.stringify(x),marker,x.date.slice(0,10),x.date.slice(0,10));
 if(changed(result))return json({ok:true,reference:x.id},201);
 const existing=await first(db,'SELECT value FROM metadata WHERE key=?',key);
 if(existing){const prev=JSON.parse(existing.value);if(eq(prev.withdrawHash,x.withdrawHash)&&JSON.stringify(prev.ratings)===JSON.stringify(x.ratings)&&prev.comment===x.comment&&prev.consent?.version===x.consent.version)return json({ok:true,reference:x.id});fail(409,'Référence déjà utilisée.');}
 if(await first(db,'SELECT key FROM metadata WHERE key=?',marker))fail(409,'Avis déjà retiré. Utilisez un nouveau formulaire.');
 fail(429,'Limite de retours atteinte. Contactez le secrétariat.');
}
async function listFeedback(db){
 const list=await rows(db,"SELECT value FROM metadata WHERE key LIKE 'feedback:%' ORDER BY json_extract(value,'$.date') DESC LIMIT 500");
 return json({items:list.map(x=>{const {withdrawHash,...item}=JSON.parse(x.value);return {...item,selfWithdrawal:typeof withdrawHash==='string'};})});
}
async function withdrawFeedback(req,env){
 const b=await body(req),id=b.reference,secret=b.withdrawSecret;
 if(!feedbackIdOk(id)||!feedbackSecretOk(secret))fail(400,'Référence ou code de retrait invalide.');
 const db=env.DB,key='feedback:'+id,hash=await feedbackHash(id,secret);
 const row=await first(db,'SELECT value FROM metadata WHERE key=?',key);
 if(!row||!eq(JSON.parse(row.value).withdrawHash,hash))fail(404,'Avis introuvable ou code de retrait incorrect. Si vous avez perdu votre code, contactez le responsable du site.');
 return removeFeedbackRecord(env,id,row);
}
async function removeFeedbackRecord(env,id,row){
 const db=env.DB,key='feedback:'+id,marker=FEEDBACK_WITHDRAW_PREFIX+id;
 const day=JSON.parse(row.value).date?.slice(0,10),mark={withdrawn:true,...(validFeedbackDay(day)?{submittedDay:day}:{})};
 const result=await db.batch([
  query(db,"INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM metadata WHERE key=? AND value=?)",marker,JSON.stringify(mark),key,row.value),
  query(db,"DELETE FROM metadata WHERE key=? AND value=? AND EXISTS(SELECT 1 FROM metadata WHERE key=?)",key,row.value,marker)
 ]);
 if(!changed(result[1]))fail(409,'Avis modifié ou déjà retiré. Contactez le responsable du site si nécessaire.');
 let registrySynced=false;try{registrySynced=(await syncIndependentRegistry(env)).synced===true}catch{}
 return json({ok:true,registrySynced});
}
async function withdrawFeedbackAdmin(req,env,user){
 admin(user);const b=await body(req),id=b.reference;
 if(!feedbackIdOk(id)||b.verified!==true)fail(400,'Référence et vérification de la demande requises.');
 const row=await first(env.DB,'SELECT value FROM metadata WHERE key=?','feedback:'+id);if(!row)fail(404,'Avis introuvable.');
 // The verification is an explicit human attestation, not automatic identity proof.
 return removeFeedbackRecord(env,id,row);
}
export function feedbackRetentionPreview(items,days,at){
 if(!Number.isInteger(days)||days<1||days>730||!Number.isFinite(Date.parse(at)))throw Error('Durée de simulation invalide.');
 const cutoff=Date.parse(at)-days*86400000;let due=0,unknown=0,retained=0;
 for(const x of items){const date=Date.parse(x?.date);if(!Number.isFinite(date)||date>Date.parse(at))unknown++;else if(date<=cutoff)due++;else retained++;}
 return {simulation:true,days,due,unknown,retained};
}
async function previewFeedbackRetention(req,db,user){
 admin(user);const b=await body(req),days=b.days;if(!Number.isInteger(days)||days<1||days>730)fail(400,'Durée : 1 à 730 jours.');
 const list=await rows(db,"SELECT value FROM metadata WHERE key LIKE 'feedback:%' LIMIT 501");if(list.length>500)fail(409,'Inventaire incomplet.');
 return json(feedbackRetentionPreview(list.map(x=>JSON.parse(x.value)),days,now()));
}



const protectedEditorialPages=new Set(["accueil","horaires","demarches","enfance","ecole","mentions","confidentialite","accessibilite","quotidien","mairie","actualites","agenda","associations","village","documents","plan-site","recherche","conseil","ccas","cme"]);
function deletableContent(k,id){return ['news','events','docs','assos'].includes(k)||k==='pages'&&!protectedEditorialPages.has(id)}
async function deleteContent(db,user,b){
 admin(user);
 const k=kind(b.kind),id=ident(b.id),base=b.base_revision;
 if(!deletableContent(k,id))fail(400,'Cette rubrique structurelle ou ces paramètres sont protégés.');
 if(!Number.isInteger(base)||base<1)fail(400,'Version invalide.');
 const old=await current(db,k,id);
 if(!old||old.revision!==base)fail(409,'Contenu introuvable ou modifié. Actualisez la liste.');
 const payload=JSON.parse(old.payload);
 if(payload.deleted===true)fail(409,'Ce contenu est déjà dans la corbeille.');
 const stamp=now(),next=JSON.stringify({...payload,published:false,deleted:true,deletedAt:stamp});
 const result=await exec(db,'UPDATE documents SET payload=?,revision=revision+1,modified_at=?,actor=? WHERE kind=? AND item_id=? AND revision=?',next,stamp,user.id,k,id,base);
 if(!changed(result))fail(409,'Contenu modifié. Actualisez la liste.');
 await audit(db,user.id,'delete:soft',k+':'+id);
 return json({ok:true,revision:base+1});
}

async function route(req,env,assets){
 const u=new URL(req.url),p=u.pathname,method=req.method;
 // A dedicated read-only backup capability, never an administrative session.
 // Disabled without a high-entropy secret, usable only over HTTPS.
 if(p.startsWith('/api/backup/')&&/^Bearer /i.test(req.headers.get('Authorization')||'')){
  const secret=env.BACKUP_READ_TOKEN,provided=req.headers.get('Authorization').slice(7);
  if(method!=='GET'||u.protocol!=='https:'||typeof secret!=='string'||!/^[a-f0-9]{64}$/.test(secret)||!eq(provided,secret))fail(403,'Accès sauvegarde refusé.');
  const db=env.DB;if(!db)fail(503,'Base non raccordée.');
  if(p==='/api/backup/catalog')return json(await backupCatalog(env,assets));
  if(p==='/api/backup/page')return backupPage(db,u);
  if(p==='/api/backup/asset')return backupAsset(req,env,assets,u);
  if(p==='/api/backup/registry')return json(await independentRegistryUnion(env,await currentRestoreRegistry(db)));
  fail(403,'Action hors périmètre de sauvegarde.');
 }
 // Only published read routes bypass the shared password; all other routes remain gated.
 const bulletinCover=(method==='GET'||method==='HEAD')&&p.match(/^\/bulletin-covers\/([a-z0-9_-]{1,100})\/([a-f0-9-]{36})\.jpg$/);
 const publicRead=!!bulletinCover||((method==='GET'||method==='HEAD')&&(p==='/'||p==='/site'||p.startsWith('/media/')))||(method==='GET'&&['/api/public','/api/editor-access'].includes(p))||(method==='POST'&&['/api/feedback','/api/feedback/withdraw'].includes(p));
 if(!publicRead){const blocked=await gate(req,env);if(blocked)return blocked;}
 const db=env.DB;if(!db)fail(503,'Base non raccordée.');
 if(!['GET','HEAD','POST'].includes(method))fail(405,'Méthode non autorisée.');
 if(method==='POST'&&req.headers.get('Origin')!==u.origin)fail(403,'Origine non autorisée.');
 if(method==='GET'||method==='HEAD'){
  if(p==='/'||p==='/site')return response(method==='HEAD'?null:assets.site,200,{'Content-Type':'text/html; charset=utf-8'});
  if(bulletinCover){
   const [,issueId,media]=bulletinCover;
   if(await isRestrictedMedia(db,media))fail(404,'Couverture indisponible.');
   const published=await first(db,"SELECT 1 AS yes FROM documents d, json_each(d.payload,'$.attachments') a WHERE d.kind='docs' AND d.item_id=? AND json_extract(d.payload,'$.kind')='Bulletins municipaux' AND json_extract(d.payload,'$.published')=1 AND coalesce(json_extract(d.payload,'$.deleted'),0)=0 AND json_extract(a.value,'$.id')=? AND json_extract(a.value,'$.type')='pdf' LIMIT 1",issueId,media);
   if(!published||!env.MEDIA)fail(404,'Couverture indisponible.');
   const key='bulletin-cover-'+media+'.jpg';
   const cover=method==='HEAD'?await env.MEDIA.head(key):await env.MEDIA.get(key);
   if(!cover)fail(404,'Couverture indisponible.');
   return response(method==='HEAD'?null:cover.body,200,{'Content-Type':'image/jpeg','Content-Length':String(cover.size),'Cache-Control':'private, no-store'});
  }
  if(p==='/gestion')return response(method==='HEAD'?null:assets.admin,200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':headers['Content-Security-Policy'].replace("script-src 'unsafe-inline'","script-src 'unsafe-inline' 'self'; worker-src 'self'")});
 }
 if(p.startsWith('/vendor/ocr/')&&['GET','HEAD'].includes(method)){requireUser(await session(req,db));return serveOcr(req,env,assets,p.slice('/vendor/ocr/'.length))}
 if(p.startsWith('/vendor/pdfjs/')&&['GET','HEAD'].includes(method)){requireUser(await session(req,db));return pdfVendor(req,assets,p.slice('/vendor/pdfjs/'.length))}
 if(p.startsWith('/media/')&&['GET','HEAD'].includes(method))return serveMedia(req,env,p.slice(7));
 if(p==='/api/public'&&method==='GET')return json(await publicData(db));
 if(p==='/api/editor-access'&&method==='GET'){const a=await session(req,db);return json({canEdit:await canEditTarget(db,a,u.searchParams.get('kind'),u.searchParams.get('id'))},200,{'Cache-Control':'private, no-store','Vary':'Cookie'});}
 if(p==='/api/feedback'&&method==='POST')return saveFeedback(req,db);
 if(p==='/api/feedback/withdraw'&&method==='POST')return withdrawFeedback(req,env);
 if(p==='/api/status'&&method==='GET'){const a=await session(req,db),n=await first(db,"SELECT count(*) AS n FROM accounts WHERE role='admin'");const categories=await rows(db,"SELECT DISTINCT kind,json_extract(payload,'$.kind') AS label FROM documents WHERE kind IN ('news','events','docs','assos') AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.kind') IS NOT NULL ORDER BY label");const {value:cms}=await cmsRecord(db);return json({initialized:n.n>0,user:a,associationOptions:await associations(db),categoryOptions:categories,cmsCategories:cms.config.categories,structure:a?.role==='admin'?cmsView(cms):null})}
 if(method==='POST'&&['/api/bootstrap','/api/register','/api/login'].includes(p)){
  const b=await body(req),name=username(b.username);
  if(p==='/api/login'){
   const t=Date.now(),attempt=await exec(db,"INSERT INTO login_attempts VALUES(?,?,1) ON CONFLICT(username) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END WHERE window_start<? OR attempts<8",name,t,t-900000,t-900000,t-900000);
   if(!changed(attempt))fail(429,'Trop de tentatives. Réessayez dans 15 minutes.');
   const a=await first(db,'SELECT * FROM accounts WHERE username=?',name);const pass=typeof b.password==='string'&&b.password.length<=200?b.password:'';const actual=await passwordHash(pass,a?.salt||'00000000000000000000000000000000',a?.iterations||100000);
   if(!a||!eq(actual,a.password_hash)||a.status!=='active')fail(401,'Identifiants invalides ou compte non actif.');
   const token=hex(crypto.getRandomValues(new Uint8Array(32)));await db.batch([query(db,'DELETE FROM login_attempts WHERE username=? OR window_start<?',name,t-86400000),query(db,'DELETE FROM sessions WHERE expires_at<?',t),query(db,'INSERT INTO sessions VALUES(?,?,?)',await digest(token),a.id,t+28800000)]);
   return json({ok:true},200,{'Set-Cookie':'__Host-srm_session='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=28800'});
  }
  const boot=p==='/api/bootstrap';if(boot&&(await first(db,"SELECT count(*) AS n FROM accounts WHERE role='admin'")).n)fail(409,'Le secrétariat est déjà initialisé.');
  if(!boot&&!(await first(db,"SELECT count(*) AS n FROM accounts WHERE role='admin'")).n)fail(403,'Initialisez d’abord le secrétariat.');
  const role=boot?'admin':b.role;if(!['admin','team','association'].includes(role)||!boot&&role==='admin')fail(400,'Rôle interdit.');
  const association=role==='association'?ident(b.association_id):null;if(association&&!(await associations(db)).some(x=>x.id===association))fail(400,'Association inconnue.');
  const display=str(b.display_name,100);if(!display)fail(400,'Nom affiché obligatoire.');
  const c=await credential(b.password);const id=uuid();let result;
  try{result=await exec(db,"INSERT INTO accounts(id,username,display_name,role,association_id,status,salt,password_hash,iterations,created_at) SELECT ?,?,?,?,?,?,?,?,?,? WHERE ?=0 OR NOT EXISTS(SELECT 1 FROM accounts WHERE role='admin')",id,name,display,role,association,boot?'active':'pending',c.salt,c.hash,c.iterations,now(),boot?1:0)}catch(e){if(/UNIQUE/i.test(String(e)))fail(409,'Identifiant indisponible.');throw e}
  if(!changed(result))fail(409,'Initialisation déjà réalisée.');await audit(db,id,boot?'bootstrap':'register',id);return json({ok:true,status:boot?'active':'pending'},201)
 }
 const user=await session(req,db);requireUser(user);
 if(p==='/api/structure'&&method==='GET'){admin(user);return json(cmsView((await cmsRecord(db)).value))}
 if(p==='/api/structure'&&method==='POST')return cmsChange(db,user,await body(req));
 if(p==='/api/feedback'&&method==='GET'){admin(user);return listFeedback(db)}
 if(p==='/api/feedback/admin-withdraw'&&method==='POST')return withdrawFeedbackAdmin(req,env,user);
 if(p==='/api/feedback/retention-preview'&&method==='POST')return previewFeedbackRetention(req,db,user);
 if(p==='/api/media-copy'&&method==='GET'){const m=await copyOwner(db,user,u.searchParams.get('id'));return json({copy:copyView(await mediaCopy(db,m.id))})}
 if(p==='/api/media-copy'&&method==='POST')return uploadPdfCopy(req,env,user,u.searchParams.get('id'));
 if(p==='/api/media-copy/approve'&&method==='POST'){const v=await body(req);return approvePdfCopy(env,user,v.id)}
 if(p==='/api/rgpd/review-check'&&method==='GET'){
  admin(user);const id=ident(u.searchParams.get('id'));
  if(u.searchParams.get('kind')){
   const k=kind(u.searchParams.get('kind')),rev=Number(u.searchParams.get('revision'));
   if(!Number.isSafeInteger(rev)||rev<1)fail(400,'Révision invalide.');
   const x=await first(db,'SELECT payload FROM revisions WHERE kind=? AND item_id=? AND revision=?',k,id,rev);
   if(!x)fail(404,'Version introuvable.');
   return json(await rgpdReviewContext(x.payload,['restore',k,id,rev]));
  }
  const x=await first(db,"SELECT payload,modified_at FROM proposals WHERE id=? AND status='pending'",id);
  if(!x)fail(409,'Contribution déjà traitée ou inconnue.');
  return json({...await rgpdReviewContext(x.payload,['review',id,x.modified_at]),modified_at:x.modified_at});
 }
 if(p==='/api/rgpd/audit'&&method==='GET'){
  admin(user);
  const raw=u.searchParams.get('offset')||'0';
  if(!/^\d{1,6}$/.test(raw))fail(400,'Offset invalide.');
  const offset=Number(raw),limit=10;
  const where="coalesce(json_extract(payload,'$.deleted'),0)=0 AND (kind IN ('pages','settings','alert') OR json_extract(payload,'$.published')=1)";
  const records=await rows(db,"SELECT kind,item_id,revision,payload FROM documents WHERE "+where+" ORDER BY kind,item_id LIMIT ? OFFSET ?",limit+1,offset);
  const items=records.slice(0,limit).map(r=>({kind:r.kind,id:r.item_id,revision:r.revision,...rgpdInspectPayload(JSON.parse(r.payload))}));
  return json({scope:'stored-published-payloads',readOnly:true,items,next:records.length>limit?offset+limit:null});
 }
 if(p==='/api/rgpd/restricted-media'&&method==='GET'){admin(user);const ids=await restrictedMediaSet(db);const items=await rows(db,"SELECT key,value FROM metadata WHERE key LIKE 'rgpd:private-media:%' ORDER BY key");const explicit=new Map(items.map(x=>[x.key.slice(PRIVATE_MEDIA_PREFIX.length),JSON.parse(x.value)]));return json({items:[...ids].sort().map(id=>({id,...(explicit.get(id)||{reason:'duplicate-or-derived'})}))})}
 if(p==='/api/rgpd/restore-registry'&&method==='GET')return exportRestoreRegistry(env,user);
 if(p==='/api/rgpd/registry-status'&&method==='GET')return registrySyncStatus(env,user);
 if(p==='/api/rgpd/purge-preflight'&&method==='GET')return purgePreflight(env,user,u.searchParams.get('id'));
 if(p==='/api/media-retention'&&method==='GET'){admin(user);return json(await retentionDashboard(db))}
 if(p==='/api/media-copy/revoke'&&method==='POST'){const v=await body(req);return revokePdfCopy(env,user,v.id)}
 if(p==='/api/legacy-image'&&method==='POST')return importLegacyImage(req,env,user);
 if(p==='/api/media'&&method==='POST')return uploadMedia(req,env,user);
 if(p==='/api/media'&&method==='GET'){const m=await rows(db,'SELECT * FROM media WHERE id NOT IN ('+RESTRICTED_IDS+')'+(user.role==='admin'?'':' AND owner_id=?')+' ORDER BY created_at DESC LIMIT 200',...(user.role==='admin'?[]:[user.id]));const promoted=await loadPromotedMedia(db);return json({enabled:!!env.MEDIA,items:m.map(x=>({...mediaView(x),...(promoted.has(x.id)?{finalized:true}:{})})),limit:MEDIA_LIMIT,pdfLimit:PDF_MEDIA_LIMIT,totalLimit:PILOT_MEDIA_LIMIT})}
 if(p==='/api/logout'&&method==='POST'){const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-srm_session=([a-f0-9]{64})/)?.[1];if(token)await exec(db,'DELETE FROM sessions WHERE token_hash=?',await digest(token));return json({ok:true},200,{'Set-Cookie':'__Host-srm_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'})}
 if(p==='/api/contributions'&&method==='GET'){
  const group=u.searchParams.get('group')||'all',size=Number(u.searchParams.get('size')||25),requested=Number(u.searchParams.get('page')||1),sort=u.searchParams.get('sort')||'date-desc';
  const filters={all:'1=1',pending:"status='pending'",draft:"status='draft'",'my-drafts':"status='draft'",submitted:"status IN ('pending','published','refused')",history:"status IN ('published','refused')"};
  if(!Object.hasOwn(filters,group)||![10,25,50].includes(size)||!Number.isSafeInteger(requested)||requested<1)fail(400,'Pagination invalide.');
  const ownOnly=group==='my-drafts'||user.role!=='admin';let where=filters[group]+(ownOnly?' AND author_id=?':'');const params=ownOnly?[user.id]:[];
  const query=(u.searchParams.get('q')||'').trim().slice(0,120).toLowerCase().replace(/’/g,"'");
  if(query){where+=" AND instr(lower(replace(coalesce(json_extract(payload,'$.title'),'')||' '||coalesce(json_extract(payload,'$.body'),'')||' '||coalesce(json_extract(payload,'$.kind'),'')||' '||replace(coalesce(item_id,''),'-',' '),char(8217),char(39))),?)>0";params.push(query)}
  const total=(await first(db,'SELECT count(*) AS n FROM proposals WHERE '+where,...params)).n,pages=Math.max(1,Math.ceil(total/size)),page=Math.min(requested,pages);
  const orders={'date-desc':'display_date IS NULL,display_date DESC,modified_at DESC,id DESC','date-asc':'display_date IS NULL,display_date ASC,modified_at DESC,id DESC','modified':'modified_at DESC,id DESC'};if(!Object.hasOwn(orders,sort))fail(400,'Tri invalide.');
  const dateExpression="CASE WHEN length(json_extract(payload,'$.date'))=10 AND date(json_extract(payload,'$.date'))=json_extract(payload,'$.date') THEN json_extract(payload,'$.date') WHEN kind='docs' AND json_extract(payload,'$.kind')='Bulletins municipaux' AND lower(coalesce(json_extract(payload,'$.title'),'')) LIKE 'p’tit curieux – %' AND substr(lower(coalesce(json_extract(payload,'$.title'),'')),-4) GLOB '[0-9][0-9][0-9][0-9]' THEN substr(lower(coalesce(json_extract(payload,'$.title'),'')),-4)||'-'||(CASE WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'janvier ')>0 THEN '01' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'février ')>0 THEN '02' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'mars ')>0 THEN '03' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'avril ')>0 THEN '04' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'mai ')>0 THEN '05' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'juin ')>0 THEN '06' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'juillet ')>0 THEN '07' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'août ')>0 THEN '08' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'septembre ')>0 THEN '09' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'octobre ')>0 THEN '10' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'novembre ')>0 THEN '11' WHEN instr(lower(coalesce(json_extract(payload,'$.title'),'')),'décembre ')>0 THEN '12' END) END";
  const items=await rows(db,'SELECT *,'+dateExpression+' AS display_date FROM proposals WHERE '+where+' ORDER BY '+orders[sort]+' LIMIT ? OFFSET ?',...params,size,(page-1)*size);
  const promoted=await loadPromotedMedia(db);return json({items:items.map(x=>{const originalPayload=JSON.parse(x.payload),payload=canonicalPromotedPayload(originalPayload,promoted);return {...x,payload,...(user.role==='admin'&&x.status==='pending'?{rgpd:rgpdInspectPayload(originalPayload)}:{})}}),total,page,pages,size,sort});
 }
 if(p==='/api/proposal'&&method==='GET'){const id=ident(u.searchParams.get('id')),x=await first(db,'SELECT * FROM proposals WHERE id=?'+(user.role==='admin'?'':' AND author_id=?'),id,...(user.role==='admin'?[]:[user.id]));if(!x)fail(404,'Contribution introuvable.');return json({...x,payload:canonicalPromotedPayload(JSON.parse(x.payload),await loadPromotedMedia(db))})}
 if(p==='/api/workspace'&&method==='GET'){
  const scope=user.role==='admin'?'1=1':'author_id=?',params=user.role==='admin'?[]:[user.id];
  const counts={draft:0,pending:0,published:0,refused:0};for(const x of await rows(db,'SELECT status,count(*) AS n FROM proposals WHERE '+scope+' GROUP BY status',...params))counts[x.status]=x.n;
  const ownDraftCount=(await first(db,"SELECT count(*) AS n FROM proposals WHERE author_id=? AND status='draft'",user.id)).n;
  const summary=u.searchParams.get('summary')==='1';
  const proposalScope=summary?scope+" AND kind IN ('news','events') AND status IN ('draft','pending') AND (status<>'draft' OR author_id=?)":scope;
  const proposals=await rows(db,'SELECT * FROM proposals WHERE '+proposalScope+' ORDER BY modified_at DESC,id DESC LIMIT 200',...params,...(summary?[user.id]:[]));
  const accounts=user.role==='admin'?await rows(db,'SELECT id,username,display_name,role,association_id,status,created_at FROM accounts ORDER BY created_at DESC LIMIT 200'):[];
  const promoted=await loadPromotedMedia(db);return json({user,counts,ownDraftCount,proposals:proposals.map(x=>({...x,payload:canonicalPromotedPayload(JSON.parse(x.payload),promoted)})),accounts,associations:await associations(db)})
 }
 if(p==='/api/catalog'&&method==='GET'){const k=kind(u.searchParams.get('kind'));if(user.role!=='admin'&&!(k==='assos'&&user.role==='association'))fail(403,'Accès interdit.');const result=await rows(db,"SELECT item_id,revision,payload,modified_at FROM documents WHERE kind=? "+(user.role==='association'?'AND item_id=? ':'')+"ORDER BY modified_at DESC,item_id",k,...(user.role==='association'?[user.association_id]:[]));const promoted=await loadPromotedMedia(db);return json(result.map(x=>({id:x.item_id,revision:x.revision,payload:canonicalPromotedPayload(JSON.parse(x.payload),promoted),modified_at:x.modified_at})))}
 if(p==='/api/history'&&method==='GET'){admin(user);const k=kind(u.searchParams.get('kind')),id=ident(u.searchParams.get('id'));const promoted=await loadPromotedMedia(db);return json((await rows(db,'SELECT * FROM revisions WHERE kind=? AND item_id=? ORDER BY revision DESC LIMIT 200',k,id)).map(x=>({...x,payload:canonicalPromotedPayload(JSON.parse(x.payload),promoted)})))}
 if(p==='/api/backup/policy'&&method==='GET')return backupPolicyStatus(env,user);
 if(p==='/api/backup/catalog'&&method==='GET'){admin(user);return json(await backupCatalog(env,assets))}
 if(p==='/api/backup/page'&&method==='GET'){admin(user);return backupPage(db,u)}
 if(p==='/api/backup/asset'&&method==='GET'){admin(user);return backupAsset(req,env,assets,u)}
 if(p==='/api/backup.zip'&&method==='GET')return exportBackup(req,env,assets,user);
 if(p==='/api/export'&&method==='GET'){admin(user);const [documents,revisions,proposals,accounts,auditRows]=await Promise.all([rows(db,'SELECT * FROM documents ORDER BY kind,item_id'),rows(db,'SELECT * FROM revisions ORDER BY kind,item_id,revision'),rows(db,'SELECT * FROM proposals'),rows(db,'SELECT id,username,display_name,role,association_id,status,created_at FROM accounts'),rows(db,'SELECT * FROM audit')]);return json({format:'srm-portable-v1',exportedAt:now(),documents:documents.map(x=>({...x,payload:JSON.parse(x.payload)})),revisions:revisions.map(x=>({...x,payload:JSON.parse(x.payload)})),proposals:proposals.map(x=>({...x,payload:JSON.parse(x.payload)})),accounts,audit:auditRows,media:{mode:env.MEDIA?'originals-with-manifest':'original-links-only',items:(await rows(db,'SELECT * FROM media ORDER BY created_at')).map(mediaView),copies:(await rows(db,"SELECT media_id,size,sha256,status,created_at,approved_at FROM media_copies WHERE status<>'uploading'")).map(x=>({...x,url:'/media/'+x.media_id+'?copy=1',originalUrl:'/media/'+x.media_id+'?original=1'})),note:'Télécharger les originaux via ?original=1 ; copies de consultation séparées. Aucune purge automatique.'}},200,{'Content-Disposition':'attachment; filename="srm-export.json"'})}
 if(method!=='POST')fail(404,'Page introuvable.');
 const b=await body(req);
 if(p==='/api/account'){admin(user);const id=ident(b.id);if(!['active','suspended','refused'].includes(b.status))fail(400,'Statut invalide.');const r=await exec(db,"UPDATE accounts SET status=? WHERE id=? AND role<>'admin'",b.status,id);if(!changed(r))fail(404,'Compte introuvable ou protégé.');if(b.status!=='active')await exec(db,'DELETE FROM sessions WHERE account_id=?',id);await audit(db,user.id,'account:'+b.status,id);return json({ok:true})}
 if(p==='/api/rgpd/retention-rule')return setRetentionRule(db,user,b);
 if(p==='/api/backup/policy'&&method==='POST')return setBackupPolicy(db,user,b);
 if(p==='/api/backup/rotation-preview'&&method==='POST'){admin(user);return json(await simulateScheduledBackupRotation(env));}
 if(p==='/api/rgpd/restrict-media')return restrictMedia(env,user,b);
 if(p==='/api/rgpd/registry-sync'){admin(user);return json(await syncIndependentRegistry(env));}
 if(p==='/api/delete-draft')return deleteDraft(db,user,b);
 if(p==='/api/proposal'){
  const k=kind(b.kind),existing=b.proposal_id?await first(db,'SELECT * FROM proposals WHERE id=?',ident(b.proposal_id)):null;
  if(b.proposal_id&&(!existing||existing.author_id!==user.id||(!['draft','refused'].includes(existing.status)||existing.reason===DRAFT_REMOVED)))fail(403,'Proposition non modifiable.');
  if(existing&&existing.kind!==k)fail(400,'Type de proposition inchangé requis.');
  const id=existing?.item_id||(b.item_id?ident(b.item_id):uuid()),old=await current(db,k,id),rev=old?.revision||0;
  if(!allowed(user,k,id,!!old))fail(403,'Modification non autorisée.');
  if(['pages','settings','alert'].includes(k)&&!old&&!(k==='pages'&&user.role==='admin'&&await cmsKnownPage(db,id)))fail(400,'Rubrique inconnue.');
  if(!['draft','pending'].includes(b.status))fail(400,'Statut invalide.');const draft=b.status==='draft',baseRev=Number(b.base_revision);if(!Number.isInteger(baseRev)||baseRev<0||baseRev>rev)fail(400,'Version de départ invalide.');if(!draft&&baseRev!==rev)fail(409,'Le contenu a changé. Votre brouillon est conservé. Rechargez sa version actuelle avant de soumettre.');
  const previous=old?JSON.parse(old.payload):{};if(previous.deleted===true)fail(409,'Contenu dans la corbeille. Demandez sa restauration au secrétariat.');const payload=cleanPayload(k,id,b.payload,previous,draft);if(!draft&&CMS_LISTS.includes(k)&&payload.kind!==previous.kind){const {value:c}=await cmsRecord(db);if(c.config.categories.some(x=>x.kind===k&&x.key===payload.kind&&x.archived))fail(400,'Cette catégorie est archivée. Choisissez une catégorie active.');}if(['pages','news','events','docs','assos'].includes(k)&&b.payload.attachments!==undefined)payload.attachments=await allowedAttachments(db,user,b.payload.attachments,previous.attachments||[],draft,attachmentLimit(k));
  if(['pages','news','events','docs','assos'].includes(k))normalizePageBlocks(payload,b.payload,previous,draft);
  if(user.role!=='admin'&&k==='assos'&&old)payload.kind=JSON.parse(old.payload).kind;
  if(!draft)await assertPublishableMedia(db,payload);
  const proposal=existing?.id||uuid();
  if(existing){const r=await exec(db,"UPDATE proposals SET base_revision=?,payload=?,status=?,modified_at=?,reviewer_id=NULL,reason=NULL WHERE id=? AND author_id=? AND status IN ('draft','refused') AND coalesce(reason,'')<>?",baseRev,JSON.stringify(payload),b.status,now(),proposal,user.id,DRAFT_REMOVED);if(!changed(r))fail(409,'Proposition modifiée.')}
  else await exec(db,'INSERT INTO proposals(id,author_id,kind,item_id,base_revision,payload,status,created_at,modified_at) VALUES(?,?,?,?,?,?,?,?,?)',proposal,user.id,k,id,baseRev,JSON.stringify(payload),b.status,now(),now());
  return json({ok:true,id:proposal,item_id:id,base_revision:baseRev,status:b.status},201)
 }
 if(p==='/api/review'){
  admin(user);const id=ident(b.id),decision=b.decision;if(!['published','refused'].includes(decision))fail(400,'Décision invalide.');
  let reason=str(b.reason??'',1000),proposal=null,ack=null;
  if(decision==='refused'&&!reason)fail(400,'Motif obligatoire.');
  if(decision==='published'){
   proposal=await first(db,"SELECT payload,modified_at FROM proposals WHERE id=? AND status='pending'",id);
   if(!proposal||b.modified_at!==proposal.modified_at)fail(409,'Contribution modifiée ou déjà traitée. Actualisez la liste.');
   await assertPublishableMedia(db,JSON.parse(proposal.payload));
   const ctx=await rgpdReviewContext(proposal.payload,['review',id,proposal.modified_at]);
   ack=rgpdReviewDecision(ctx,b.rgpd,ctx.token);
   reason=ack?'Contrôle RGPD : '+ack.reason:'';
  }
  let r;try{
   const where="id=? AND status='pending'"+(proposal?" AND modified_at=? AND payload=? AND NOT EXISTS (SELECT 1 FROM json_each(proposals.payload,'$.attachments') a WHERE json_extract(a.value,'$.id') IN ("+RESTRICTED_IDS+"))":"");
   const args=[decision,user.id,reason,now(),id,...(proposal?[proposal.modified_at,proposal.payload]:[])];
   r=await exec(db,"UPDATE proposals SET status=?,reviewer_id=?,reason=?,modified_at=? WHERE "+where,...args);
  }catch(e){if(String(e).includes('revision_conflict'))fail(409,'Une version plus récente existe. Refusez la proposition et demandez une nouvelle rédaction.');throw e}
  if(!changed(r))fail(409,'Proposition modifiée ou déjà traitée. Actualisez la liste.');
  await audit(db,user.id,ack?'review:published:rgpd-reviewed':'review:'+decision,id);return json({ok:true});
 }
 if(p==='/api/delete-content')return deleteContent(db,user,b);
 if(p==='/api/restore'){admin(user);const k=kind(b.kind),id=ident(b.id),rev=Number(b.revision),base=Number(b.base_revision);if(!Number.isInteger(rev)||!Number.isInteger(base))fail(400,'Version invalide.');const target=await first(db,'SELECT payload FROM revisions WHERE kind=? AND item_id=? AND revision=?',k,id,rev);if(!target)fail(409,'Version introuvable.');await assertPublishableMedia(db,JSON.parse(target.payload));const ctx=await rgpdReviewContext(target.payload,['restore',k,id,rev]);const ack=rgpdReviewDecision(ctx,b.rgpd,ctx.token);const r=await exec(db,'UPDATE documents SET payload=(SELECT payload FROM revisions WHERE kind=? AND item_id=? AND revision=?),revision=revision+1,modified_at=?,actor=? WHERE kind=? AND item_id=? AND revision=? AND EXISTS(SELECT 1 FROM revisions WHERE kind=? AND item_id=? AND revision=?) AND NOT EXISTS (SELECT 1 FROM revisions v,json_each(v.payload,\'$.attachments\') a WHERE v.kind=? AND v.item_id=? AND v.revision=? AND json_extract(a.value,\'$.id\') IN ('+RESTRICTED_IDS+'))',k,id,rev,now(),user.id,k,id,base,k,id,rev,k,id,rev);if(!changed(r))fail(409,'Version introuvable ou contenu modifié.');await audit(db,user.id,ack?'restore:rgpd-reviewed':'restore',k+':'+id);return json({ok:true})}
 fail(404,'Action inconnue.')
}
export function createWorker(assets){return {async scheduled(event,env,ctx){ctx.waitUntil(Promise.all([syncIndependentRegistry(env),simulateScheduledBackupRotation(env)]));},async fetch(req,env){try{return await route(req,env,assets)}catch(e){if(e.status)return json({error:e.message},e.status);console.error('Pilot request failed');return json({error:'Erreur du pilote. Réessayez ou contactez le responsable.'},500)}}}}
