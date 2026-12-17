import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash, pbkdf2Sync } from 'node:crypto';
import { createWorker } from '../pilot/worker.mjs';

const origin='https://pilot.invalid';
const secret='fixture-only-general-password-not-production';
const password='fixture-only-account-password';
const general='Basic '+Buffer.from('mairie:'+secret).toString('base64');
const digest=s=>createHash('sha256').update(s).digest('hex');
const salt='11'.repeat(16);
const hash=pbkdf2Sync(password,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');
const ids={pub:'11111111-1111-4111-8111-111111111111',priv:'22222222-2222-4222-8222-222222222222'};
const tokens={admin:'a'.repeat(64),team:'b'.repeat(64),association:'c'.repeat(64),expired:'d'.repeat(64),suspended:'e'.repeat(64)};
function fixture(t){
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 sql.exec(readFileSync(new URL('../pilot/schema.sql',import.meta.url),'utf8'));
 class Statement{
  constructor(q,args=[]){this.q=q;this.args=args}
  bind(...args){return new Statement(this.q,args)}
  async first(){return sql.prepare(this.q).get(...this.args)||null}
  async all(){return {results:sql.prepare(this.q).all(...this.args)}}
  async run(){return {meta:{changes:Number(sql.prepare(this.q).run(...this.args).changes)}}}
 }
 const DB={prepare:q=>new Statement(q),async batch(stmts){
  sql.exec('BEGIN IMMEDIATE');
  try{const r=[];for(const s of stmts)r.push(/^\s*SELECT\b/i.test(s.q)?await s.all():await s.run());sql.exec('COMMIT');return r}
  catch(e){sql.exec('ROLLBACK');throw e}
 }};
 const stamp='2026-01-01T00:00:00.000Z';
 const insertAccount=sql.prepare('INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?)');
 for(const [id,role,status,association] of [['admin','admin','active',null],['team','team','active',null],['association','association','active','club'],['suspended','team','suspended',null]])insertAccount.run(id,id,id,role,association,status,salt,hash,100000,stamp);
 for(const [name,token] of Object.entries(tokens))sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),name==='expired'?'admin':name,Date.now()+(name==='expired'?-60000:3600000));
 const insertDoc=sql.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)');
 function doc(kind,id,payload){insertDoc.run(kind,id,1,JSON.stringify(payload),stamp,'admin')}
 doc('pages','accueil',{body:'Fixture publique'});
 doc('docs','public',{title:'Publié',published:true,attachments:[{id:ids.pub,type:'image',pdfAnalysis:{index:false,text:'PRIVE'},optimized:{internal:true}}]});
 doc('docs','private',{title:'Non publié',published:false,attachments:[{id:ids.priv,type:'image'}]});
 doc('assos','club',{title:'Club A',kind:'Association',published:true});
 doc('assos','other',{title:'Club B',kind:'Association',published:true});
 const media=sql.prepare('INSERT INTO media VALUES(?,?,?,?,?,?,?,?,?)');
 for(const id of Object.values(ids))media.run(id,'admin','originals/'+id,'fixture.png','image/png',3,'0'.repeat(64),stamp,'original');
 const MEDIA={async get(){return {body:new Uint8Array([1,2,3]),size:3}},async head(){return {size:3}}};
 const worker=createWorker({site:'<h1>Public</h1>',admin:'<h1>Administration</h1>'});
 const env={DB,MEDIA,PILOT_PASSWORD:secret};
 function req(path,{auth=false,role,method='GET',body,from=origin,overrides={}}={}){
  const headers=new Headers();
  if(auth)headers.set('Authorization',general);
  if(role)headers.set('Cookie','__Host-srm_session='+tokens[role]);
  if(method==='POST')headers.set('Origin',from);
  if(body!==undefined)headers.set('Content-Type','application/json');
  return worker.fetch(new Request(origin+path,{method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})}),{...env,...overrides});
 }
 return {req,sql};
}

test('pilote: accueil public et HEAD',async t=>{
 const {req}=fixture(t);const r=await req('/');
 assert.equal(r.status,200);assert.match(await r.text(),/Public/);
 assert.equal(r.headers.get('X-Content-Type-Options'),'nosniff');
 assert.match(r.headers.get('X-Robots-Tag'),/noindex/);
 const h=await req('/site',{method:'HEAD'});assert.equal(h.status,200);assert.equal(await h.text(),'');
});
test('pilote: absence de secret ferme les routes privées',async t=>{
 const {req}=fixture(t);assert.equal((await req('/gestion',{overrides:{PILOT_PASSWORD:undefined}})).status,503);
 assert.equal((await req('/',{overrides:{PILOT_PASSWORD:undefined}})).status,200);
});
test('pilote: routes privées refusées sans accès général',async t=>{
 const {req}=fixture(t);
 for(const p of ['/gestion','/api/status','/api/export','/api/backup.zip','/api/backup/catalog','/api/backup/page','/api/backup/asset','/vendor/pdfjs/pdf.min.mjs','/vendor/ocr/worker.min.js']){
  const r=await req(p);assert.equal(r.status,401,p);assert.match(r.headers.get('WWW-Authenticate'),/^Basic/);
 }
});
test('pilote: accès général seul ne donne pas une session individuelle',async t=>{
 const {req}=fixture(t);assert.equal((await req('/gestion',{auth:true})).status,200);
 for(const p of ['/api/export','/api/backup.zip','/api/workspace','/api/history?kind=pages&id=accueil','/vendor/pdfjs/pdf.min.mjs'])assert.equal((await req(p,{auth:true})).status,401,p);
});
test('pilote: sessions expirées et comptes suspendus refusés',async t=>{
 const {req}=fixture(t);
 for(const role of ['expired','suspended'])assert.equal((await req('/api/workspace',{auth:true,role})).status,401,role);
});
test('pilote: équipe et association ne peuvent exporter ou administrer',async t=>{
 const {req}=fixture(t);
 for(const role of ['team','association']){
  for(const p of ['/api/export','/api/backup.zip','/api/backup/catalog','/api/history?kind=pages&id=accueil','/api/feedback','/api/media-retention'])assert.equal((await req(p,{auth:true,role})).status,403,role+' '+p);
  assert.equal((await req('/api/account',{auth:true,role,method:'POST',body:{id:'team',status:'suspended'}})).status,403);
 }
});
test('pilote: catalogue association limité à sa fiche',async t=>{
 const {req}=fixture(t);const r=await req('/api/catalog?kind=assos',{auth:true,role:'association'});
 assert.equal(r.status,200);assert.deepEqual((await r.json()).map(x=>x.id),['club']);
 assert.equal((await req('/api/catalog?kind=docs',{auth:true,role:'association'})).status,403);
 assert.equal((await req('/api/catalog?kind=assos',{auth:true,role:'team'})).status,403);
});
test('pilote: API publique filtre contenu non publié et analyse non indexée',async t=>{
 const {req}=fixture(t);const r=await req('/api/public');assert.equal(r.status,200);
 const j=await r.json();assert.equal(j.pages.accueil.body,'Fixture publique');
 assert.deepEqual(j.docs.map(d=>d.title),['Publié']);assert.equal(j.docs[0].attachments[0].pdfAnalysis,undefined);assert.equal(j.docs[0].attachments[0].optimized,undefined);
});
test('pilote: accès aux médias selon publication et propriétaire',async t=>{
 const {req}=fixture(t);
 assert.equal((await req('/media/'+ids.pub)).status,200);
 assert.equal((await req('/media/'+ids.pub,{method:'HEAD'})).status,200);
 assert.equal((await req('/media/'+ids.priv)).status,404);
 assert.equal((await req('/media/'+ids.priv,{auth:true,role:'team'})).status,404);
 assert.equal((await req('/media/'+ids.priv,{auth:true,role:'admin'})).status,200);
});
test('pilote: refus des écritures cross-origin, y compris avis public',async t=>{
 const {req}=fixture(t);
 for(const p of ['/api/feedback','/api/account','/api/logout'])assert.equal((await req(p,{auth:true,role:'admin',method:'POST',from:'https://foreign.invalid',body:{}})).status,403,p);
});
test('pilote: connexion réelle, cookie sécurisé, révocation au logout',async t=>{
 const {req,sql}=fixture(t);const r=await req('/api/login',{auth:true,method:'POST',body:{username:'admin',password}});
 assert.equal(r.status,200);const cookie=r.headers.get('Set-Cookie');
 for(const flag of ['Secure','HttpOnly','SameSite=Strict','Path=/','Max-Age=28800'])assert.ok(cookie.includes(flag),flag);
 assert.ok(sql.prepare('SELECT count(*) AS n FROM sessions WHERE account_id=?').get('admin').n>=2);
 const logout=await req('/api/logout',{auth:true,role:'team',method:'POST',body:{}});
 assert.equal(logout.status,200);assert.equal((await req('/api/workspace',{auth:true,role:'team'})).status,401);
});
test('pilote: administrateur déjà initialisé et inscription admin refusée',async t=>{
 const {req}=fixture(t);
 assert.equal((await req('/api/bootstrap',{auth:true,method:'POST',body:{username:'newadmin',password}})).status,409);
 assert.equal((await req('/api/register',{auth:true,method:'POST',body:{username:'newadmin',password,role:'admin'}})).status,400);
});
test('pilote: accès administrateur et publication atomique SQLite',async t=>{
 const {req,sql}=fixture(t);assert.equal((await req('/api/history?kind=pages&id=accueil',{auth:true,role:'admin'})).status,200);
 const stamp='2026-01-01T00:00:00.000Z';
 sql.prepare('INSERT INTO proposals(id,author_id,kind,item_id,base_revision,payload,status,created_at,modified_at) VALUES(?,?,?,?,?,?,?,?,?)').run('prop','team','news','fixture-news',0,JSON.stringify({title:'Nouvelle',published:true}),'pending',stamp,stamp);
 // The deployed RGPD review requires a version-bound acknowledgement for incomplete inspection.
 assert.equal((await req('/api/review',{auth:true,role:'admin',method:'POST',body:{id:'prop',decision:'published'}})).status,409);
 const check=await req('/api/rgpd/review-check?id=prop',{auth:true,role:'admin'});
 assert.equal(check.status,200);const report=await check.json();assert.equal(report.modified_at,stamp);assert.ok(report.token);
 const r=await req('/api/review',{auth:true,role:'admin',method:'POST',body:{id:'prop',decision:'published',modified_at:report.modified_at,rgpd:{token:report.token,checked:true,reason:'Contrôle de la contribution fictive'}}});
 assert.equal(r.status,200,await r.text());assert.equal(sql.prepare("SELECT revision FROM documents WHERE kind='news' AND item_id='fixture-news'").get().revision,1);
 assert.equal(sql.prepare("SELECT count(*) AS n FROM revisions WHERE kind='news' AND item_id='fixture-news'").get().n,1);
 assert.equal((await req('/api/review',{auth:true,role:'admin',method:'POST',body:{id:'prop',decision:'published'}})).status,409);
});

test('pilote: droits du raccourci contrôlés par la session réelle et sa cible',async t=>{
 const {req}=fixture(t);const access=async(role,kind,id)=>{const r=await req('/api/editor-access?kind='+kind+'&id='+id,{role});assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'private, no-store');assert.equal(r.headers.get('WWW-Authenticate'),null);return (await r.json()).canEdit};
 for(const role of [undefined,'team','association','expired','suspended'])assert.equal(await access(role,'pages','seances'),false);
 assert.equal(await access('admin','pages','seances'),true);
 assert.equal(await access('admin','pages','seance-cm-2026-04-07'),true);
 assert.equal(await access('admin','pages','seance-cm-2026-02-31'),false);
 assert.equal(await access('association','assos','club'),true);
 assert.equal(await access('association','assos','other'),false);
});
test('pilote: nouvelle page dynamique et date de séance dans le circuit de publication',async t=>{
 const {req,sql}=fixture(t);
 const save=(role,kind,item_id,payload)=>req('/api/proposal',{auth:true,role,method:'POST',body:{kind,item_id,base_revision:0,status:'pending',payload}});
 const payload={editorialTitle:'Séances fictives',intro:'Présentation',body:'Complément'};
 assert.equal((await save('team','pages','seances',payload)).status,403);
 assert.equal((await save('admin','pages','rubrique-inexistante',payload)).status,400);
 const saved=await save('admin','pages','seances',payload);assert.equal(saved.status,201,await saved.clone().text());const prop=await saved.json();
 assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE kind='pages' AND item_id='seances'").get().n,0);
 const checked=await req('/api/rgpd/review-check?id='+prop.id,{auth:true,role:'admin'});assert.equal(checked.status,200);const report=await checked.json();
 const published=await req('/api/review',{auth:true,role:'admin',method:'POST',body:{id:prop.id,decision:'published',modified_at:report.modified_at,rgpd:{token:report.token,checked:true,reason:'Contrôle de la contribution fictive'}}});assert.equal(published.status,200,await published.clone().text());
 const pub=await (await req('/api/public')).json();assert.equal(pub.pages.seances.editorialTitle,'Séances fictives');assert.equal(pub.pages.seances.intro,'Présentation');
 const doc={title:'PV fictif',kind:'Conseil municipal',date:'2026-04-06',sessionDate:'2026-04-07',body:'Texte fictif'};
 assert.equal((await save('admin','docs','new-doc-invalid',{...doc,sessionDate:'2026-02-31'})).status,400);
 const d=await save('admin','docs','new-doc',doc);assert.equal(d.status,201,await d.clone().text());assert.equal(JSON.parse(sql.prepare("SELECT payload FROM proposals WHERE item_id='new-doc'").get().payload).sessionDate,'2026-04-07');
});

test('pilote: suppression éditoriale réversible, accès et médias',async t=>{
 const {req,sql}=fixture(t);const stamp='2026-01-01T00:00:00.000Z';
 const insert=sql.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)');
 insert.run('pages','seances',1,JSON.stringify({body:'Présentation fictive',attachments:[{id:ids.pub,type:'image'}]}),stamp,'admin');
 // Remove the other public reference from the fixture, preserving the media itself.
 sql.prepare("UPDATE documents SET payload=?,revision=2 WHERE kind='docs' AND item_id='public'").run(JSON.stringify({title:'Publié',published:true,attachments:[]}));
 const del=(role,kind,id,base_revision=1)=>req('/api/delete-content',{auth:true,role,method:'POST',body:{kind,id,base_revision}});
 assert.equal((await del('team','pages','seances')).status,403);
 assert.equal((await del('admin','pages','accueil')).status,400);
 assert.equal((await del('admin','settings','main')).status,400);
 assert.equal((await del('admin','pages','seances',2)).status,409);
 assert.equal((await del('admin','pages','seances')).status,200);
 assert.equal((await (await req('/api/public')).json()).pages.seances,undefined);
 assert.equal((await req('/media/'+ids.pub)).status,404);
 assert.equal((await req('/media/'+ids.pub,{auth:true,role:'admin'})).status,200);
 assert.equal(sql.prepare("SELECT count(*) n FROM revisions WHERE kind='pages' AND item_id='seances'").get().n,2);
 const report=await (await req('/api/rgpd/review-check?kind=pages&id=seances&revision=1',{auth:true,role:'admin'})).json();
 const restored=await req('/api/restore',{auth:true,role:'admin',method:'POST',body:{kind:'pages',id:'seances',revision:1,base_revision:2,rgpd:{token:report.token,checked:true,reason:'Contrôle de la contribution fictive'}}});
 assert.equal(restored.status,200,await restored.clone().text());
 assert.equal((await (await req('/api/public')).json()).pages.seances.body,'Présentation fictive');
 assert.equal((await req('/media/'+ids.pub)).status,200);
});

test('CMS: protected hierarchy, stable categories, hidden pages, revision conflicts and restore',async t=>{
 const {req,sql}=fixture(t),get=()=>req('/api/structure',{auth:true,role:'admin'}),post=(role,b)=>req('/api/structure',{auth:true,role,method:'POST',body:b});
 let r=await get(),v=await r.json();assert.equal(v.revision,0);assert.equal(v.config.nodes.filter(x=>x.model!=='group').length,64);
 assert.equal((await post('team',{action:'add-page',base_revision:0,title:'Non',model:'free',parent:''})).status,403);
 assert.equal((await post('admin',{action:'add-category',base_revision:0,kind:'docs',title:'Conseil municipal'})).status,409);
 r=await post('admin',{action:'add-category',base_revision:0,kind:'news',title:'Jardins partagés'});assert.equal(r.status,200,await r.clone().text());v=await r.json();assert.equal(v.config.categories[0].key,'Jardins partagés');
 r=await post('admin',{action:'add-page',base_revision:1,title:'Jardins partagés',model:'news',parent:'quotidien',filter:'Jardins partagés'});assert.equal(r.status,200,await r.clone().text());v=await r.json();const page=v.config.nodes.find(x=>x.id==='page-jardins-partages');assert.equal(page.hidden,true);
 assert.equal((await post('admin',{action:'visibility',base_revision:1,id:page.id,hidden:false})).status,409);
 assert.equal((await post('admin',{action:'edit-page',base_revision:2,id:page.id,title:'Boucle',parent:page.id,model:'free'})).status,400);
 assert.equal((await post('admin',{action:'visibility',base_revision:2,id:'mentions',hidden:true})).status,400);
 sql.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)').run('pages',page.id,1,JSON.stringify({body:'Préparation privée',attachments:[{id:ids.priv,type:'image'}]}),'2026-01-01','admin');
 let pub=await (await req('/api/public')).json();assert.equal(pub.pages[page.id],undefined);assert.equal(pub.structure.nodes.some(x=>x.id===page.id),false);assert.equal((await req('/media/'+ids.priv)).status,404);
 assert.equal((await (await req('/api/editor-access?kind=pages&id='+page.id,{auth:true,role:'admin'})).json()).canEdit,true);
 r=await post('admin',{action:'visibility',base_revision:2,id:page.id,hidden:false});assert.equal(r.status,200,await r.clone().text());pub=await (await req('/api/public')).json();assert.equal(pub.pages[page.id].body,'Préparation privée');assert.equal(pub.structure.nodes.find(x=>x.id===page.id).parent,'quotidien');assert.equal((await req('/media/'+ids.priv)).status,200);
 r=await post('admin',{action:'edit-category',base_revision:3,kind:'news',key:'Jardins partagés',title:'Jardins communaux',archived:true});assert.equal(r.status,200,await r.clone().text());v=await r.json();assert.equal(v.config.categories[0].key,'Jardins partagés');assert.equal(v.config.categories[0].archived,true);
 r=await post('admin',{action:'restore',base_revision:4,revision:0});assert.equal(r.status,200,await r.clone().text());v=await r.json();assert.equal(v.config.nodes.find(x=>x.id===page.id).hidden,true);assert.equal(v.config.categories[0].archived,true);assert.equal(sql.prepare("SELECT count(*) n FROM documents WHERE item_id=?").get(page.id).n,1);
});

test('CMS appearance validates published images, theme, links and historical restore',async t=>{
 const {req,sql}=fixture(t),post=b=>req('/api/structure',{auth:true,role:'admin',method:'POST',body:b});
 const appearance={action:'appearance',base_revision:0,theme:'blue',homeLinks:['enfance','documents'],footerLinks:['horaires'],sectionOrder:['updates','services','municipal'],social:{facebook:'https://example.org/commune'},logoMediaId:ids.pub,heroMediaId:ids.pub};
 assert.equal((await post({...appearance,heroMediaId:ids.priv})).status,400);
 assert.equal((await post({...appearance,theme:'unsafe'})).status,400);
 assert.equal((await post({...appearance,homeLinks:['enfance','enfance']})).status,400);
 assert.equal((await post({...appearance,social:{facebook:'http://example.org'}})).status,400);
 let r=await post(appearance);assert.equal(r.status,200,await r.clone().text());
 let data=await (await req('/api/public')).json();assert.deepEqual(data.structure.appearance.homeLinks,['enfance','documents']);assert.equal(data.structure.appearance.heroMediaId,ids.pub);
 sql.prepare("UPDATE documents SET payload=?,revision=2 WHERE kind='docs' AND item_id='public'").run(JSON.stringify({title:'Dépublié',published:false,attachments:[]}));
 data=await (await req('/api/public')).json();assert.equal(data.structure.appearance.logoMediaId,'');assert.equal(data.structure.appearance.heroMediaId,'');
 r=await post({action:'restore',base_revision:1,revision:0});assert.equal(r.status,200);data=await (await req('/api/public')).json();assert.equal(data.structure.appearance,null);
});

test('CMS archives and restores custom branches without deleting contents',async t=>{
 const {req,sql}=fixture(t),post=b=>req('/api/structure',{auth:true,role:'admin',method:'POST',body:b});
 let r=await post({action:'add-page',base_revision:0,title:'Rubrique témoin',model:'portal',parent:'mairie'});assert.equal(r.status,200);
 r=await post({action:'visibility',base_revision:1,id:'page-rubrique-temoin',hidden:false});assert.equal(r.status,200);
 r=await post({action:'add-page',base_revision:2,title:'Sous-page témoin',model:'free',parent:'page-rubrique-temoin'});assert.equal(r.status,200);
 r=await post({action:'visibility',base_revision:3,id:'page-sous-page-temoin',hidden:false});assert.equal(r.status,200);
 sql.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)').run('pages','page-sous-page-temoin',1,JSON.stringify({body:'Texte témoin'}),'2026-01-01','admin');
 r=await post({action:'archive-page',base_revision:4,id:'page-rubrique-temoin',archived:true});assert.equal(r.status,200,await r.clone().text());
 let data=await (await req('/api/public')).json();assert.equal(data.pages['page-sous-page-temoin'],undefined);assert.equal(data.structure.nodes.some(x=>x.id==='page-rubrique-temoin'||x.id==='page-sous-page-temoin'),false);
 assert.equal((await post({action:'archive-page',base_revision:5,id:'mentions',archived:true})).status,400);
 assert.equal((await post({action:'visibility',base_revision:5,id:'page-rubrique-temoin',hidden:false})).status,400);
 r=await post({action:'archive-page',base_revision:5,id:'page-rubrique-temoin',archived:false});assert.equal(r.status,200);r=await post({action:'visibility',base_revision:6,id:'page-rubrique-temoin',hidden:false});assert.equal(r.status,200);data=await (await req('/api/public')).json();assert.equal(data.pages['page-sous-page-temoin'].body,'Texte témoin');
});
