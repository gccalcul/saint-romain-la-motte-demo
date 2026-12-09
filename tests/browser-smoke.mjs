// Real Chromium + Worker + SQLite, isolated in memory. All identities and content synthetic.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createHash} from 'node:crypto';
import {createWorker} from '../pilot/worker.mjs';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.SRM_PLAYWRIGHT_MODULE).href);
const read=p=>readFileSync(new URL('../pilot/'+p,import.meta.url),'utf8');
const site=read('site.html'),admin=read('gestion.html'),db=new DatabaseSync(':memory:');
db.exec(read('schema.sql'));
const pass='Synthetic-local-test-password-2026',auth='Basic '+Buffer.from('mairie:'+pass).toString('base64');
const stamp=new Date().toISOString();
const add=(k,id,p)=>db.prepare('INSERT INTO documents VALUES(?,?,1,?,?,?)').run(k,id,JSON.stringify(p),stamp,'fixture');
const pages=JSON.parse(site.match(/const pages=(\[\[.*?\]\]);/)[1]);
for(const [id,title] of pages)if(id!=='mediatheque')add('pages',id,{title,body:'Information de recette : '+title,attachments:[]});
add('settings','main',{name:'Commune fictive',headline:'Bienvenue dans la commune fictive',intro:'Site de recette',tagline:'Recette',address:'Adresse de test',phone:'',email:'',hours:'Lundi'});
add('alert','main',{active:false,title:'',body:''});
add('news','fixture-news',{id:'fixture-news',title:'Actualité témoin',body:'Information témoin',kind:'Vie municipale',published:true,date:'2026-12-09',attachments:[]});
add('assos','fixture-association',{id:'fixture-association',title:'Association témoin',body:'Activité fictive',kind:'Association',published:true,attachments:[]});
add('events','fixture-event',{id:'fixture-event',title:'Événement témoin',body:'Programme fictif',kind:'Animation',published:true,date:'2099-01-01',allDay:true,attachments:[]});
class Statement{constructor(sql,args=[]){this.sql=sql;this.args=args}bind(...args){return new Statement(this.sql,args)}async first(){return db.prepare(this.sql).get(...this.args)??null}async all(){return {results:db.prepare(this.sql).all(...this.args)}}async run(){return {meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}}}}
const DB={prepare(sql){return new Statement(sql)},async batch(qs){db.exec('BEGIN IMMEDIATE');try{const results=[];for(const q of qs)results.push(/^\s*(SELECT|WITH.*SELECT)\b/i.test(q.sql)&&!/^\s*WITH[\s\S]*\b(INSERT|UPDATE|DELETE)\b/i.test(q.sql)?await q.all():await q.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}};
const objects=new Map();
const MEDIA={async get(k){const b=objects.get(k);return b?{body:b,size:b.length,etag:'fixture-'+createHash('sha256').update(b).digest('hex'),arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}:null},async head(k){return this.get(k)},async put(k,b){if(objects.has(k))throw Error('duplicate object');objects.set(k,Buffer.from(b))},async list({prefix}){return {objects:[...objects].filter(([k])=>k.startsWith(prefix)).map(([key,b])=>({key,size:b.length,etag:'fixture-'+createHash('sha256').update(b).digest('hex')})),truncated:false}}};
const assets={site,admin,pdfVendor:name=>readFileSync(new URL('../pilot/vendor/pdfjs/'+name,import.meta.url)),backupFiles:Object.fromEntries([['worker.mjs','worker.mjs'],['schema.sql','schema.sql'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json'],['PROMPTS-TRANSFERT.txt','PROMPTS-TRANSFERT.txt']].map(([k,p])=>[k,read(p)]))};
const worker=createWorker(assets),env={DB,MEDIA,PILOT_PASSWORD:pass};
const server=createServer(async(req,res)=>{try{const request=new Request('http://'+req.headers.host+req.url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Readable.toWeb(req),duplex:'half'})});const r=await worker.fetch(request,env);res.writeHead(r.status,Object.fromEntries(r.headers));if(req.method==='HEAD'||!r.body)res.end();else Readable.fromWeb(r.body).on('error',()=>res.destroy()).pipe(res)}catch(e){console.error('fixture HTTP error',e.message);res.writeHead(500);res.end('fixture error')}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true}),errors=[],results=[];
async function context(width=1280,height=900){
 const c=await browser.newContext({viewport:{width,height},httpCredentials:{username:'mairie',password:pass},acceptDownloads:true});
 await c.route('**/*',r=>{const url=r.request().url();return url.startsWith(origin+'/')||url.startsWith('data:')||url.startsWith('blob:')?r.continue():r.abort()});
 await c.addInitScript(()=>sessionStorage.setItem('srm-guide-v315-seen','1'));
 const page=await c.newPage();page.setDefaultTimeout(5000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());return {c,page};
}
const wait=async(p,selector)=>p.locator(selector).first().waitFor({state:'visible'});
const tab=async(p,t)=>p.locator('[data-act="tab"][data-value="'+t+'"]').click();
const fillAuth=async(p,type,name)=>{const f=p.locator('form[data-form="'+type+'"]');await f.locator('[name=username]').fill(name);await f.locator('[name=password]').fill(pass);if(type!=='login')await f.locator('[name=display_name]').fill('Recette '+name);await f.locator('button').click();};
const check=async(name,fn)=>{const before=errors.length;try{await fn();assert.equal(errors.length,before,'Uncaught browser errors: '+errors.slice(before).join('; '));results.push({name,ok:true});console.log('PASS '+name)}catch(e){results.push({name,ok:false,error:String(e.message).slice(0,2000)});console.log('FAIL '+name+' : '+e.message)}};
let pub,desk,team,reference,secret;
try{
 pub=await context();
 await check('Public homepage and 12 internal routes',async()=>{
  const p=pub.page;await p.goto(origin+'/');await wait(p,'.service-grid');
  assert.match(await p.locator('main h1').innerText(),/commune fictive/);
  for(const [route,title] of [['quotidien','Vie quotidienne'],['mairie','Votre mairie'],['actualites','Actualités'],['agenda','Agenda'],['agenda?periode=calendrier','Agenda'],['documents','Documents municipaux'],['associations','Annuaire'],...['mentions','confidentialite','accessibilite','mediatheque'].map(id=>[id,pages.find(x=>x[0]===id)[1]]),['plan-site','Plan du site']]){
   await p.goto(origin+'/#/'+route);await p.waitForFunction(title=>document.querySelector('main h1')?.textContent?.includes(title),title);
   assert.doesNotMatch(await p.locator('main h1').innerText(),/introuvable|indisponible/);
  }
 });
 await check('Search works when a permanent page is missing',async()=>{
  const p=pub.page;await p.goto(origin+'/#/recherche?q=témoin');await p.getByRole('heading',{name:'Recherche',exact:true}).waitFor();assert.ok(await p.getByRole('link',{name:'Actualité témoin',exact:true}).count());
 });
 await check('Mobile navigation without horizontal overflow',async()=>{
  const {c,page:p}=await context(390,844);try{await p.goto(origin+'/');await wait(p,'.service-grid');await p.locator('#menu').click();assert.equal(await p.locator('#menu').getAttribute('aria-expanded'),'true');await p.locator('#nav a[href="#/agenda"]').click();await p.getByRole('heading',{name:'Agenda',exact:true}).waitFor();assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}finally{await c.close()}
 });
 await check('Public feedback creation with reference and private withdrawal code',async()=>{
  const p=pub.page;await p.goto(origin+'/#/accueil');await wait(p,'footer [data-srm-guide="feedback"]');await p.locator('footer [data-srm-guide="feedback"]').click();
  const dialog=p.locator('#srm-guide');await dialog.locator('[name=global]').selectOption('4');await dialog.locator('[name=comment]').fill('Avis de recette fictif');await dialog.locator('[name=consent]').check();await dialog.getByRole('button',{name:'Envoyer mon avis'}).click();await dialog.getByRole('heading',{name:'Merci pour votre avis'}).waitFor();
  reference=(await dialog.getByText(/^Référence : /).innerText()).slice(12).trim();secret=(await dialog.getByText(/^Code secret : /).innerText()).slice(14).trim();assert.match(reference,/^[a-f0-9-]{36}$/);assert.match(secret,/^[a-f0-9]{64}$/);assert.equal(db.prepare("SELECT count(*) n FROM metadata WHERE key LIKE 'feedback:%'").get().n,1);
  await dialog.getByRole('button',{name:'Revenir au site'}).click();
 });
 desk=await context();
 await check('Bootstrap and individual administrator login',async()=>{
  const p=desk.page;await p.goto(origin+'/gestion');await wait(p,'form[data-form=bootstrap]');await fillAuth(p,'bootstrap','admin-qa');await wait(p,'form[data-form=login]');await fillAuth(p,'login','admin-qa');await p.getByRole('heading',{name:'Tableau de bord',exact:true}).waitFor();assert.equal(db.prepare("SELECT count(*) n FROM accounts WHERE role='admin'").get().n,1);
 });
 await check('Administrator reviews and feedback removal',async()=>{
  const p=desk.page;await tab(p,'reviews');await p.getByText('Avis de recette fictif',{exact:true}).first().waitFor({state:'attached'});
  assert.ok(reference&&secret,'feedback creation prerequisite failed');const q=pub.page;await q.locator('footer [data-srm-guide="feedback-withdraw"]').click();const d=q.locator('#srm-guide');await d.locator('input').nth(0).fill(reference);await d.locator('input').nth(1).fill('0'.repeat(64));await d.getByRole('button',{name:'Confirmer le retrait'}).click();await d.getByText(/introuvable ou code de retrait incorrect/).waitFor();await d.locator('input').nth(1).fill(secret);await d.getByRole('button',{name:'Confirmer le retrait'}).click();await d.getByRole('heading',{name:'Avis retiré'}).waitFor();await d.getByRole('button',{name:'Fermer',exact:true}).click();
  await p.locator('[data-act=reviews-refresh]').click();await p.getByText('Aucun avis enregistré pour le moment.').waitFor();
 });
 await check('Admin retention audit and backup policy navigation',async()=>{
  const p=desk.page;await tab(p,'retention');await wait(p,'[data-act=rgpd-audit-run]');await p.locator('[data-act=rgpd-audit-run]').click();await p.getByText('Parcours terminé (lecture non transactionnelle).').waitFor();await tab(p,'backup');await wait(p,'#backup-policy-dailyDays');assert.equal(await p.locator('#backup-policy-dailyDays').inputValue(),'7');await p.locator('[data-act=backup-rotation-preview]').click();
 });
 team=await context();
 await check('Team registration, approval, role isolation',async()=>{
  const q=team.page;await q.goto(origin+'/gestion');await wait(q,'form[data-form=register]');await fillAuth(q,'register','team-qa');await q.getByText(/Demande envoyée/).waitFor();const p=desk.page;await tab(p,'accounts');const entry=p.locator('.entry').filter({hasText:'Recette team-qa'});await entry.getByRole('button',{name:'Activer',exact:true}).click();await entry.getByText(/Actif/).first().waitFor();await fillAuth(q,'login','team-qa');await q.getByRole('heading',{name:'Tableau de bord',exact:true}).waitFor();assert.equal(await q.locator('[data-act=tab][data-value=accounts]').count(),0);
  for(const path of ['/api/feedback','/api/rgpd/audit?offset=0','/api/backup/catalog','/api/catalog?kind=pages']){const r=await q.request.get(origin+path,{headers:{Authorization:auth}});assert.equal(r.status(),403,path)}
 });
 await check('Team creates proposal and admin publishes it',async()=>{
  const q=team.page;await q.locator('[data-act=quick-new][data-value=news]').click();await wait(q,'#editor');const f=q.locator('[data-form=proposal]');await f.locator('[name=title]').fill('Actualité créée en recette');await f.locator('textarea[data-pb-field=text]').first().fill('Information de recette sans donnée personnelle.');const kind=f.locator('[name=kind]');const option=await kind.locator('option').nth(1).getAttribute('value');await kind.selectOption(option);await f.locator('button[value=pending]').click();await q.getByText(/Contribution transmise à validation/).waitFor();assert.equal(db.prepare("SELECT count(*) n FROM proposals WHERE status='pending'").get().n,1);
  const p=desk.page;await tab(p,'mine');const card=p.locator('article.entry').filter({hasText:'Actualité créée en recette'});await card.getByRole('button',{name:'Valider et publier'}).click();await p.getByText('Décision enregistrée.').waitFor();assert.equal(db.prepare("SELECT count(*) n FROM proposals WHERE status='published'").get().n,1);
  await pub.page.goto(origin+'/#/actualites');await pub.page.reload();await pub.page.getByRole('link',{name:'Actualité créée en recette',exact:true}).first().waitFor();
 });
 await check('Logout revokes individual session',async()=>{
  const p=desk.page;await p.locator('[data-act=logout]').click();await wait(p,'form[data-form=login]');const r=await p.request.get(origin+'/api/feedback',{headers:{Authorization:auth}});assert.equal(r.status(),401);
 });
}finally{
 for(const c of [pub,desk,team])if(c)await c.c.close();await browser.close();await new Promise(r=>server.close(r));db.close();
 console.log('BROWSER_RESULT '+JSON.stringify({results,errors}));
}
if(results.some(r=>!r.ok)||errors.length)process.exitCode=1;
