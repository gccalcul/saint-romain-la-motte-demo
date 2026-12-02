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
async function gate(req,env){if(typeof env.PILOT_PASSWORD!=='string'||env.PILOT_PASSWORD.length<20)return response('Pilote fermé : le propriétaire doit configurer le secret PILOT_PASSWORD (20 caractères minimum). La démonstration V1.8 reste indépendante.',503,{'Content-Type':'text/plain; charset=utf-8'});let a='';const raw=req.headers.get('Authorization')||'';if(raw.length<4096&&/^Basic /i.test(raw))try{a=new TextDecoder().decode(Uint8Array.from(atob(raw.slice(6)),c=>c.charCodeAt(0)))}catch{}if(!eq(await digest(a),await digest('mairie:'+env.PILOT_PASSWORD)))return response('Pilote communal privé.',401,{'WWW-Authenticate':'Basic realm="Pilote communal distinct", charset="UTF-8"','Content-Type':'text/plain; charset=utf-8'});return null}
async function session(req,db){const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-srm_session=([a-f0-9]{64})(?:;|$)/)?.[1];if(!token)return null;return first(db,"SELECT a.id,a.username,a.display_name,a.role,a.association_id,a.status FROM sessions s JOIN accounts a ON a.id=s.account_id WHERE s.token_hash=? AND s.expires_at>? AND a.status='active'",await digest(token),Date.now())}
function requireUser(u){if(!u)fail(401,'Connexion individuelle requise.');return u}
function admin(u){requireUser(u);if(u.role!=='admin')fail(403,'Réservé au secrétariat.');return u}
async function audit(db,u,action,target){await exec(db,'INSERT INTO audit VALUES(?,?,?,?,?)',uuid(),u,action,target,now())}
async function publicData(db){const result={pages:{},news:[],events:[],docs:[],assos:[],settings:{},alert:{},version:1};for(const r of await rows(db,"SELECT kind,item_id,payload FROM documents WHERE kind IN ('pages','settings','alert') OR json_extract(payload,'$.published')=1 ORDER BY kind,item_id")){const p=JSON.parse(r.payload);if(r.kind==='pages')result.pages[r.item_id]=p;else if(lists.includes(r.kind))result[r.kind].push(p);else result[r.kind]=p}return result}
async function associations(db){return (await rows(db,"SELECT item_id,payload FROM documents WHERE kind='assos' AND json_extract(payload,'$.published')=1")).map(r=>({id:r.item_id,...JSON.parse(r.payload)})).filter(x=>/^Association(?:$| · )/.test(x.kind||'')).map(x=>({id:x.id,title:x.title}))}
async function current(db,k,id){return first(db,'SELECT kind,item_id,revision,payload,modified_at FROM documents WHERE kind=? AND item_id=?',k,id)}
function allowed(u,k,id,exists){if(u.role==='admin')return true;if(u.role==='team')return ['news','events','docs'].includes(k)&&!exists;if(u.role==='association')return k==='assos'?id===u.association_id:['news','events'].includes(k)&&!exists;return false}
function cleanPayload(k,id,p,old={},draft=false){if(!p||typeof p!=='object'||Array.isArray(p))fail(400,'Contenu invalide.');let out={...old};const linkValue=v=>draft?str(v??'',2000):url(v??'');const dateValue=v=>draft?str(v??'',100):date(v);
 if(k==='pages'){out.body=str(p.body??'',60000);out.url=linkValue(p.url);return out}
 if(k==='settings'){for(const f of ['name','tagline','headline','intro','address','phone','email','hours'])out[f]=str(p[f]??'',f==='intro'||f==='hours'?10000:500);if(!draft&&(!out.name||!out.headline))fail(400,'Nom et titre requis.');return out}
 if(k==='alert')return {title:str(p.title??'',180),body:str(p.body??'',10000),active:p.active===true};
 out.id=id;out.title=str(p.title??'',180);if(!draft&&!out.title)fail(400,'Titre obligatoire.');out.body=str(p.body??'',60000);out.kind=str(p.kind??'',180);out.url=linkValue(p.url);out.place=str(p.place??'',500);out.phone=str(p.phone??'',80);out.email=str(p.email??'',200);if(!draft&&out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))fail(400,'Courriel invalide.');out.date=dateValue(p.date);out.end=dateValue(p.end);if(!draft&&k==='events'&&!out.date)fail(400,'Date requise.');if(!draft&&out.end&&out.date&&out.end<out.date)fail(400,'Date de fin avant le début.');out.allDay=p.allDay===true;if(!draft&&k==='events'&&out.allDay){out.date=out.date.slice(0,10);out.end=out.end.slice(0,10)}out.published=p.published!==false;out.updated=now();return out
}

const MEDIA_LIMIT=5*1024*1024, PILOT_MEDIA_LIMIT=256*1024*1024;
const mediaId=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v))fail(400,'Référence média invalide.');return v};
function fileType(b){if(b.length>=5&&String.fromCharCode(...b.slice(0,5))==='%PDF-')return 'application/pdf';if(b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return 'image/png';if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return 'image/jpeg';if(b.length>=12&&String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP')return 'image/webp';return ''}
async function readUpload(req){if(!req.body)fail(400,'Fichier absent.');const reader=req.body.getReader(),chunks=[];let n=0;while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>MEDIA_LIMIT){await reader.cancel();fail(413,'Fichier supérieur à 5 Mio.')}chunks.push(value)}if(!n)fail(400,'Fichier vide.');const b=new Uint8Array(n);let offset=0;for(const x of chunks){b.set(x,offset);offset+=x.length}return b}
const mediaView=m=>({id:m.id,name:m.name,type:m.mime.startsWith('image/')?'image':'pdf',mime:m.mime,size:m.size,sha256:m.sha256,processing:m.processing,url:'/media/'+m.id});
async function uploadMedia(req,env,user){if(!env.MEDIA)fail(503,'Stockage des fichiers indisponible.');let name;try{name=decodeURIComponent(req.headers.get('X-File-Name')||'')}catch{fail(400,'Nom de fichier invalide.')}name=str(name,180).replace(/[\\\/]/g,'_');if(!name||req.headers.get('X-Publication-Rights')!=='confirmed')fail(400,'Confirmez les droits et la possibilité de publication.');const data=await readUpload(req),mime=fileType(data);if(!mime||mime!==req.headers.get('Content-Type'))fail(415,'Seuls les fichiers PDF, PNG, JPEG et WebP valides sont acceptés.');const sha=hex(await crypto.subtle.digest('SHA-256',data));const duplicate=await first(env.DB,'SELECT * FROM media WHERE owner_id=? AND sha256=?',user.id,sha);if(duplicate)return json(mediaView(duplicate));const id=uuid(),key='originals/'+id,created=now();const record={id,owner_id:user.id,object_key:key,name,mime,size:data.length,sha256:sha,created_at:created,processing:'original'};const reserve=await exec(env.DB,'INSERT INTO media(id,owner_id,object_key,name,mime,size,sha256,created_at) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COALESCE(SUM(size),0) FROM media)+?<=?',id,user.id,key,name,mime,data.length,sha,created,data.length,PILOT_MEDIA_LIMIT);if(!changed(reserve))fail(507,'Quota de test de 256 Mio atteint.');try{await env.MEDIA.put(key,data,{httpMetadata:{contentType:mime}})}catch(e){await exec(env.DB,'DELETE FROM media WHERE id=?',id);fail(503,'Échec du stockage du fichier.')}return json(mediaView(record),201)}
async function allowedAttachments(db,user,attachments,old=[],draft=false){if(!Array.isArray(attachments)||attachments.length>6)fail(400,'Six pièces jointes au maximum.');const out=[],seen=new Set();for(const a of attachments){const id=mediaId(a?.id);if(seen.has(id))continue;seen.add(id);const m=await first(db,'SELECT * FROM media WHERE id=?',id);if(!m||user.role!=='admin'&&m.owner_id!==user.id&&!old.some(x=>x.id===id))fail(403,'Pièce jointe non autorisée.');const alt=str(a.alt??'',500),caption=str(a.caption??'',500),credit=str(a.credit??'',500);if(!draft&&m.mime.startsWith('image/')&&(!alt||!credit))fail(400,'Texte alternatif et crédit requis pour chaque image.');const crop=v=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,Math.min(100,Math.round(v))):50;out.push({...mediaView(m),alt,caption,credit,...(m.mime.startsWith('image/')?{cropX:crop(a.cropX),cropY:crop(a.cropY),cropZoom:typeof a.cropZoom==='number'&&Number.isFinite(a.cropZoom)?Math.max(100,Math.min(300,Math.round(a.cropZoom))):100,...(['contain','cover'].includes(a.cropMode)?{cropMode:a.cropMode}:{})}:{})})}return out}
async function serveMedia(req,env,id){if(!env.MEDIA)fail(503,'Stockage indisponible.');id=mediaId(id);const m=await first(env.DB,'SELECT * FROM media WHERE id=?',id);if(!m)fail(404,'Fichier introuvable.');const user=await session(req,env.DB);const published=await first(env.DB,"SELECT 1 AS yes FROM documents d, json_each(d.payload,'$.attachments') a WHERE (d.kind='pages' OR (d.kind IN ('news','events','docs','assos') AND json_extract(d.payload,'$.published')=1)) AND json_extract(a.value,'$.id')=? LIMIT 1",id);if(!published&&(!user||user.role!=='admin'&&user.id!==m.owner_id))fail(404,'Fichier introuvable.');const obj=req.method==='HEAD'?await env.MEDIA.head(m.object_key):await env.MEDIA.get(m.object_key);if(!obj)fail(404,'Fichier indisponible.');return response(req.method==='HEAD'?null:obj.body,200,{'Content-Type':m.mime,'Content-Length':String(m.size),'Content-Disposition':(m.mime==='application/pdf'?'attachment':'inline')+"; filename*=UTF-8''"+encodeURIComponent(m.name),'X-Content-Type-Options':'nosniff'})}

async function route(req,env,assets){
 const blocked=await gate(req,env);if(blocked)return blocked;
 const db=env.DB;if(!db)fail(503,'Base non raccordée.');
 const u=new URL(req.url),p=u.pathname,method=req.method;
 if(!['GET','HEAD','POST'].includes(method))fail(405,'Méthode non autorisée.');
 if(method==='POST'&&req.headers.get('Origin')!==u.origin)fail(403,'Origine non autorisée.');
 if(method==='GET'||method==='HEAD'){
  if(p==='/'||p==='/site')return response(method==='HEAD'?null:assets.site,200,{'Content-Type':'text/html; charset=utf-8'});
  if(p==='/gestion')return response(method==='HEAD'?null:assets.admin,200,{'Content-Type':'text/html; charset=utf-8'});
 }
 if(p.startsWith('/media/')&&['GET','HEAD'].includes(method))return serveMedia(req,env,p.slice(7));
 if(p==='/api/public'&&method==='GET')return json(await publicData(db));
 if(p==='/api/status'&&method==='GET'){const a=await session(req,db),n=await first(db,"SELECT count(*) AS n FROM accounts WHERE role='admin'");const categories=await rows(db,"SELECT DISTINCT kind,json_extract(payload,'$.kind') AS label FROM documents WHERE kind IN ('news','events','docs','assos') AND json_extract(payload,'$.published')=1 AND json_extract(payload,'$.kind') IS NOT NULL ORDER BY label");return json({initialized:n.n>0,user:a,associationOptions:await associations(db),categoryOptions:categories})}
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
 if(p==='/api/media'&&method==='POST')return uploadMedia(req,env,user);
 if(p==='/api/media'&&method==='GET'){const m=await rows(db,user.role==='admin'?'SELECT * FROM media ORDER BY created_at DESC LIMIT 200':'SELECT * FROM media WHERE owner_id=? ORDER BY created_at DESC LIMIT 200',...(user.role==='admin'?[]:[user.id]));return json({enabled:!!env.MEDIA,items:m.map(mediaView),limit:MEDIA_LIMIT,totalLimit:PILOT_MEDIA_LIMIT})}
 if(p==='/api/logout'&&method==='POST'){const token=(req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-srm_session=([a-f0-9]{64})/)?.[1];if(token)await exec(db,'DELETE FROM sessions WHERE token_hash=?',await digest(token));return json({ok:true},200,{'Set-Cookie':'__Host-srm_session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'})}
 if(p==='/api/workspace'&&method==='GET'){
  const proposals=await rows(db,user.role==='admin'?"SELECT * FROM proposals ORDER BY modified_at DESC LIMIT 200":"SELECT * FROM proposals WHERE author_id=? ORDER BY modified_at DESC LIMIT 200",...(user.role==='admin'?[]:[user.id]));
  const accounts=user.role==='admin'?await rows(db,'SELECT id,username,display_name,role,association_id,status,created_at FROM accounts ORDER BY created_at DESC LIMIT 200'):[];
  return json({user,proposals:proposals.map(x=>({...x,payload:JSON.parse(x.payload)})),accounts,associations:await associations(db)})
 }
 if(p==='/api/catalog'&&method==='GET'){const k=kind(u.searchParams.get('kind'));if(user.role!=='admin'&&!(k==='assos'&&user.role==='association'))fail(403,'Accès interdit.');const result=await rows(db,"SELECT item_id,revision,payload,modified_at FROM documents WHERE kind=? "+(user.role==='association'?'AND item_id=? ':'')+"ORDER BY modified_at DESC,item_id",k,...(user.role==='association'?[user.association_id]:[]));return json(result.map(x=>({id:x.item_id,revision:x.revision,payload:JSON.parse(x.payload),modified_at:x.modified_at})))}
 if(p==='/api/history'&&method==='GET'){admin(user);const k=kind(u.searchParams.get('kind')),id=ident(u.searchParams.get('id'));return json((await rows(db,'SELECT * FROM revisions WHERE kind=? AND item_id=? ORDER BY revision DESC LIMIT 200',k,id)).map(x=>({...x,payload:JSON.parse(x.payload)})))}
 if(p==='/api/export'&&method==='GET'){admin(user);const [documents,revisions,proposals,accounts,auditRows]=await Promise.all([rows(db,'SELECT * FROM documents ORDER BY kind,item_id'),rows(db,'SELECT * FROM revisions ORDER BY kind,item_id,revision'),rows(db,'SELECT * FROM proposals'),rows(db,'SELECT id,username,display_name,role,association_id,status,created_at FROM accounts'),rows(db,'SELECT * FROM audit')]);return json({format:'srm-portable-v1',exportedAt:now(),documents:documents.map(x=>({...x,payload:JSON.parse(x.payload)})),revisions:revisions.map(x=>({...x,payload:JSON.parse(x.payload)})),proposals:proposals.map(x=>({...x,payload:JSON.parse(x.payload)})),accounts,audit:auditRows,media:{mode:env.MEDIA?'originals-with-manifest':'original-links-only',items:(await rows(db,'SELECT * FROM media ORDER BY created_at')).map(mediaView),note:'Télécharger les originaux séparément via les URL de ce manifeste. Aucun traitement OCR ou compression encore actif.'}},200,{'Content-Disposition':'attachment; filename="srm-export.json"'})}
 if(method!=='POST')fail(404,'Page introuvable.');
 const b=await body(req);
 if(p==='/api/account'){admin(user);const id=ident(b.id);if(!['active','suspended','refused'].includes(b.status))fail(400,'Statut invalide.');const r=await exec(db,"UPDATE accounts SET status=? WHERE id=? AND role<>'admin'",b.status,id);if(!changed(r))fail(404,'Compte introuvable ou protégé.');if(b.status!=='active')await exec(db,'DELETE FROM sessions WHERE account_id=?',id);await audit(db,user.id,'account:'+b.status,id);return json({ok:true})}
 if(p==='/api/proposal'){
  const k=kind(b.kind),existing=b.proposal_id?await first(db,'SELECT * FROM proposals WHERE id=?',ident(b.proposal_id)):null;
  if(b.proposal_id&&(!existing||existing.author_id!==user.id||!['draft','refused'].includes(existing.status)))fail(403,'Proposition non modifiable.');
  if(existing&&existing.kind!==k)fail(400,'Type de proposition inchangé requis.');
  const id=existing?.item_id||(b.item_id?ident(b.item_id):uuid()),old=await current(db,k,id),rev=old?.revision||0;
  if(!allowed(user,k,id,!!old))fail(403,'Modification non autorisée.');
  if(['pages','settings','alert'].includes(k)&&!old)fail(400,'Rubrique inconnue.');
  if(!['draft','pending'].includes(b.status))fail(400,'Statut invalide.');const draft=b.status==='draft',baseRev=Number(b.base_revision);if(!Number.isInteger(baseRev)||baseRev<0||baseRev>rev)fail(400,'Version de départ invalide.');if(!draft&&baseRev!==rev)fail(409,'Le contenu a changé. Votre brouillon est conservé. Rechargez sa version actuelle avant de soumettre.');
  const previous=old?JSON.parse(old.payload):{};const payload=cleanPayload(k,id,b.payload,previous,draft);if(['pages','news','events','docs','assos'].includes(k)&&b.payload.attachments!==undefined)payload.attachments=await allowedAttachments(db,user,b.payload.attachments,previous.attachments||[],draft);
  if(user.role!=='admin'&&k==='assos'&&old)payload.kind=JSON.parse(old.payload).kind;
  const proposal=existing?.id||uuid();
  if(existing){const r=await exec(db,"UPDATE proposals SET base_revision=?,payload=?,status=?,modified_at=?,reviewer_id=NULL,reason=NULL WHERE id=? AND author_id=? AND status IN ('draft','refused')",baseRev,JSON.stringify(payload),b.status,now(),proposal,user.id);if(!changed(r))fail(409,'Proposition modifiée.')}
  else await exec(db,'INSERT INTO proposals(id,author_id,kind,item_id,base_revision,payload,status,created_at,modified_at) VALUES(?,?,?,?,?,?,?,?,?)',proposal,user.id,k,id,baseRev,JSON.stringify(payload),b.status,now(),now());
  return json({ok:true,id:proposal,item_id:id,base_revision:baseRev,status:b.status},201)
 }
 if(p==='/api/review'){admin(user);const id=ident(b.id),decision=b.decision;if(!['published','refused'].includes(decision))fail(400,'Décision invalide.');const reason=str(b.reason??'',1000);if(decision==='refused'&&!reason)fail(400,'Motif obligatoire.');let r;try{r=await exec(db,"UPDATE proposals SET status=?,reviewer_id=?,reason=?,modified_at=? WHERE id=? AND status='pending'",decision,user.id,reason,now(),id)}catch(e){if(String(e).includes('revision_conflict'))fail(409,'Une version plus récente existe. Refusez la proposition et demandez une nouvelle rédaction.');throw e}if(!changed(r))fail(409,'Proposition déjà traitée ou inconnue.');await audit(db,user.id,'review:'+decision,id);return json({ok:true})}
 if(p==='/api/restore'){admin(user);const k=kind(b.kind),id=ident(b.id),rev=Number(b.revision),base=Number(b.base_revision);if(!Number.isInteger(rev)||!Number.isInteger(base))fail(400,'Version invalide.');const r=await exec(db,'UPDATE documents SET payload=(SELECT payload FROM revisions WHERE kind=? AND item_id=? AND revision=?),revision=revision+1,modified_at=?,actor=? WHERE kind=? AND item_id=? AND revision=? AND EXISTS(SELECT 1 FROM revisions WHERE kind=? AND item_id=? AND revision=?)',k,id,rev,now(),user.id,k,id,base,k,id,rev);if(!changed(r))fail(409,'Version introuvable ou contenu modifié.');await audit(db,user.id,'restore',k+':'+id);return json({ok:true})}
 fail(404,'Action inconnue.')
}
export function createWorker(assets){return {async fetch(req,env){try{return await route(req,env,assets)}catch(e){if(e.status)return json({error:e.message},e.status);console.error('Pilot request failed');return json({error:'Erreur du pilote. Réessayez ou contactez le responsable.'},500)}}}}
