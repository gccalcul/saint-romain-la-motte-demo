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
add('assos','fixture-other-association',{id:'fixture-other-association',title:'Autre association témoin',body:'Activité fictive',kind:'Association',published:true,attachments:[]});
add('events','fixture-event',{id:'fixture-event',title:'Événement témoin',body:'Programme fictif',kind:'Animation',published:true,date:'2099-01-01',allDay:true,attachments:[]});
class Statement{constructor(sql,args=[]){this.sql=sql;this.args=args}bind(...args){return new Statement(this.sql,args)}async first(){return db.prepare(this.sql).get(...this.args)??null}async all(){return {results:db.prepare(this.sql).all(...this.args)}}async run(){return {meta:{changes:Number(db.prepare(this.sql).run(...this.args).changes)}}}}
const DB={prepare(sql){return new Statement(sql)},async batch(qs){db.exec('BEGIN IMMEDIATE');try{const results=[];for(const q of qs)results.push(/^\s*(SELECT|WITH.*SELECT)\b/i.test(q.sql)&&!/^\s*WITH[\s\S]*\b(INSERT|UPDATE|DELETE)\b/i.test(q.sql)?await q.all():await q.run());db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}}};
const objects=new Map();
const MEDIA={async get(k){const b=objects.get(k);return b?{body:b,size:b.length,etag:'fixture-'+createHash('sha256').update(b).digest('hex'),arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}:null},async head(k){return this.get(k)},async put(k,b){if(objects.has(k))throw Error('duplicate object');objects.set(k,Buffer.from(b))},async list({prefix}){return {objects:[...objects].filter(([k])=>k.startsWith(prefix)).map(([key,b])=>({key,size:b.length,etag:'fixture-'+createHash('sha256').update(b).digest('hex')})),truncated:false}}};
const assets={site,admin,pdfVendor:name=>readFileSync(new URL('../pilot/vendor/pdfjs/'+name,import.meta.url)),backupFiles:Object.fromEntries([['worker.mjs','worker.mjs'],['schema.sql','schema.sql'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json'],['PROMPTS-TRANSFERT.txt','PROMPTS-TRANSFERT.txt']].map(([k,p])=>[k,read(p)]))};
assets.ocrVendor=name=>readFileSync(new URL('../pilot/vendor/ocr/'+name,import.meta.url));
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
function samplePdf(){
 const stream='BT /F1 14 Tf 20 100 Td (Confidential fixture text for redaction) Tj ET';
 const bodies=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 360 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Length '+Buffer.byteLength(stream)+' >>\nstream\n'+stream+'\nendstream'];
 let pdf='%PDF-1.4\n',offsets=[0];for(const [i,b] of bodies.entries()){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+b+'\nendobj\n'}const xref=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';return Buffer.from(pdf);
}
async function freshEditor(p,k){await tab(p,'home');await p.locator('[data-act=quick-new][data-value='+k+']').click();await wait(p,'#editor');}
async function upload(p,name,mimeType,buffer){await p.locator('#media-rights').check();await p.locator('#media-file').setInputFiles({name,mimeType,buffer});await p.locator('#media-pending').getByText(/fichier\(s\) traité\(s\)/).waitFor({timeout:90000});}
async function drawMask(p,canvas){await canvas.scrollIntoViewIfNeeded();const box=await canvas.boundingBox();assert.ok(box);const x=box.x+box.width*.18,y=box.y+box.height*.22;await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(box.x+box.width*.8,box.y+box.height*.65,{steps:5});await p.mouse.up();}
let pub,desk,team,assoc,reference,secret;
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
  const p=desk.page;await tab(p,'retention');await p.locator('[data-act=retention-view][data-value=audit]').click();await wait(p,'[data-act=rgpd-audit-run]');await p.locator('[data-act=rgpd-audit-run]').click();await p.getByText('Parcours terminé (lecture non transactionnelle).').waitFor();await tab(p,'backup');await wait(p,'#backup-policy-dailyDays');assert.equal(await p.locator('#backup-policy-dailyDays').inputValue(),'7');await p.locator('[data-act=backup-rotation-preview]').click();
 });
 team=await context();
 await check('Team registration, approval, role isolation',async()=>{
  const q=team.page;await q.goto(origin+'/gestion');await wait(q,'form[data-form=register]');await fillAuth(q,'register','team-qa');await q.getByText(/Demande envoyée/).waitFor();const p=desk.page;await tab(p,'accounts');const entry=p.locator('.entry').filter({hasText:'Recette team-qa'});await entry.getByRole('button',{name:'Activer',exact:true}).click();await entry.getByText(/Actif/).first().waitFor();await fillAuth(q,'login','team-qa');await q.getByRole('heading',{name:'Tableau de bord',exact:true}).waitFor();assert.equal(await q.locator('[data-act=tab][data-value=accounts]').count(),0);
  for(const path of ['/api/feedback','/api/rgpd/audit?offset=0','/api/backup/catalog','/api/catalog?kind=pages']){const status=await q.evaluate(async path=>(await fetch(path,{credentials:'same-origin'})).status,path);assert.equal(status,403,path)}
 });
 await check('Team creates proposal and admin publishes it',async()=>{
  const q=team.page;await q.locator('[data-act=quick-new][data-value=news]').click();await wait(q,'#editor');const f=q.locator('[data-form=proposal]');await f.locator('[name=title]').fill('Actualité créée en recette');await f.locator('textarea[data-pb-field=text]').first().fill('Information de recette sans donnée personnelle.');const kind=f.locator('[name=kind]');const option=await kind.locator('option').nth(1).getAttribute('value');await kind.selectOption(option);await f.locator('button[value=pending]').click();await q.getByText(/Contribution transmise à validation/).waitFor();assert.equal(db.prepare("SELECT count(*) n FROM proposals WHERE status='pending'").get().n,1);
  const p=desk.page;await tab(p,'mine');const card=p.locator('article.entry').filter({hasText:'Actualité créée en recette'});await card.getByRole('button',{name:'Valider et publier'}).click();await p.getByText('Décision enregistrée.').waitFor();assert.equal(db.prepare("SELECT count(*) n FROM proposals WHERE status='published'").get().n,1);
  await pub.page.goto(origin+'/#/actualites');await pub.page.reload();await pub.page.getByRole('link',{name:'Actualité créée en recette',exact:true}).first().waitFor();
 });
 await check('Image upload and real pixel redaction',async()=>{
  const p=desk.page;await freshEditor(p,'news');
  const png=Buffer.from(await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=400;canvas.height=200;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,400,200);ctx.fillStyle='red';ctx.fillRect(80,40,240,100);return canvas.toDataURL('image/png').split(',')[1]}),'base64');
  await upload(p,'fixture-image.png','image/png',png);
  const old=await p.locator('[data-act=rgpd-redact-image]').getAttribute('data-value');assert.ok(old);
  await p.locator('[data-act=rgpd-redact-image]').click();const canvas=p.locator('canvas[data-red-image]');await wait(p,'canvas[data-red-image]');await drawMask(p,canvas);await p.locator('[data-ri=finish]').click();
  await p.getByText(/Image anonymisée jointe/).waitFor({timeout:15000});
  const replacement=await p.locator('[data-act=rgpd-redact-image]').getAttribute('data-value');assert.notEqual(replacement,old);
  assert.ok(db.prepare('SELECT key FROM metadata WHERE key=?').get('rgpd:private-media:'+old));
  const result=await p.evaluate(async id=>{const r=await fetch('/media/'+id);if(!r.ok)throw Error('missing image');const bitmap=await createImageBitmap(await r.blob()),c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0);return {masked:[...ctx.getImageData(200,85,1,1).data],outside:[...ctx.getImageData(10,10,1,1).data]}},replacement);
  assert.deepEqual(result.masked,[0,0,0,255]);assert.deepEqual(result.outside,[255,255,255,255]);
  assert.equal((await pub.page.request.get(origin+'/media/'+old)).status(),404);
 });
 await check('Real PDF extraction and irreversible raster redaction',async()=>{
  const p=desk.page;await freshEditor(p,'docs');await upload(p,'fixture-text.pdf','application/pdf',samplePdf());
  const textField=p.locator('textarea[name=media-pdf-text-0]');await textField.waitFor();assert.match(await textField.inputValue(),/Confidential fixture text/);
  const old=await p.locator('[data-act=rgpd-redact-pdf]').getAttribute('data-value');
  await p.locator('[data-act=rgpd-redact-pdf]').click();const canvas=p.locator('canvas[data-red=canvas]');await wait(p,'canvas[data-red=canvas]');await p.getByText('Tracez les masques nécessaires, puis vérifiez la page.').waitFor({timeout:15000});await drawMask(p,canvas);await p.locator('[data-red=approve]').click();await p.locator('[data-red=finish]').click();
  await p.getByText(/Copie anonymisée jointe/).waitFor({timeout:20000});
  const replacement=await p.locator('[data-act=rgpd-redact-pdf]').getAttribute('data-value');assert.notEqual(replacement,old);assert.ok(db.prepare('SELECT key FROM metadata WHERE key=?').get('rgpd:private-media:'+old));
  const m=db.prepare('SELECT object_key FROM media WHERE id=?').get(replacement);assert.ok(objects.get(m.object_key));assert.equal(objects.get(m.object_key).includes(Buffer.from('Confidential fixture text')),false);
  const inspected=await p.evaluate(async id=>{const engine=await import('/vendor/pdfjs/pdf.min.mjs?v=31');engine.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.min.mjs?v=31';const r=await fetch('/media/'+id);const task=engine.getDocument({data:new Uint8Array(await r.arrayBuffer()),isEvalSupported:false,useWasm:false,disableFontFace:true,useSystemFonts:false});try{const doc=await task.promise;const page=await doc.getPage(1),v=page.getViewport({scale:1}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;const ctx=c.getContext('2d');await page.render({canvasContext:ctx,canvas:c,viewport:v}).promise;return {text:(await page.getTextContent()).items.length,mask:[...ctx.getImageData(180,80,1,1).data]}}finally{await task.destroy()}},replacement);
  assert.equal(inspected.text,0);assert.ok(inspected.mask.slice(0,3).every(x=>x<12));
 });
 await check('Real French OCR on a scanned PDF',async()=>{
  const p=desk.page;await freshEditor(p,'docs');
  const bytes=await p.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=600;const c=canvas.getContext('2d');c.fillStyle='white';c.fillRect(0,0,1200,600);c.fillStyle='black';c.font='48px sans-serif';c.fillText('CONSEIL MUNICIPAL',80,120);c.fillText('Document fictif de recette',80,220);c.fillText('Réunion du 9 décembre 2026',80,320);const jpeg=Uint8Array.from(atob(canvas.toDataURL('image/jpeg',.95).split(',')[1]),x=>x.charCodeAt(0));return Array.from(scanPdfBytes([{width:600,height:300,px:1200,py:600,jpeg}]))});
  await upload(p,'fixture-scan.pdf','application/pdf',Buffer.from(bytes));const textField=p.locator('textarea[name=media-pdf-text-0]');await textField.waitFor();assert.match(await textField.inputValue(),/CONSEIL MUNICIPAL/i);
 });
 await check('Association can only access its own administrative catalogue',async()=>{
  assoc=await context();const q=assoc.page;await q.goto(origin+'/gestion');await wait(q,'form[data-form=register]');const f=q.locator('form[data-form=register]');await f.locator('[name=role]').selectOption('association');await f.locator('[name=association_id]').selectOption('fixture-association');await fillAuth(q,'register','assoc-qa');await q.getByText(/Demande envoyée/).waitFor();
  const p=desk.page;await tab(p,'accounts');const e=p.locator('.entry').filter({hasText:'Recette assoc-qa'});await e.getByRole('button',{name:'Activer',exact:true}).click();await e.getByText(/Actif/).first().waitFor();await fillAuth(q,'login','assoc-qa');await q.getByRole('heading',{name:'Tableau de bord',exact:true}).waitFor();
  const data=await q.evaluate(async()=>{const r=await fetch('/api/catalog?kind=assos');return {status:r.status,body:await r.json()}});assert.equal(data.status,200);assert.equal(data.body.length,1);assert.equal(data.body[0].id,'fixture-association');
  const denied=await q.evaluate(async()=>{const r=await fetch('/api/proposal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'assos',item_id:'fixture-other-association',base_revision:1,status:'draft',payload:{title:'Forbidden test'}})});return r.status});assert.equal(denied,403);
 });
 await check('Calendar event editor prefills selected date',async()=>{
  const p=desk.page;await tab(p,'calendar');const cell=p.locator('[data-act=calendar-new]').first();await cell.waitFor();const date=await cell.getAttribute('data-value');await cell.click();await wait(p,'#editor');assert.equal(await p.locator('#editor input[name=date]').inputValue(),date);
 });
 await check('Failed network save preserves contributor draft',async()=>{
  const q=team.page;await freshEditor(q,'news');const f=q.locator('[data-form=proposal]');await f.locator('[name=title]').fill('Brouillon hors connexion');await f.locator('textarea[data-pb-field=text]').first().fill('Texte à conserver en cas de panne.');
  const pattern='**/api/proposal';await q.route(pattern,r=>r.abort());try{await f.locator('button[value=draft]').click();await wait(q,'#editor-error');assert.equal(await f.locator('[name=title]').inputValue(),'Brouillon hors connexion');assert.ok(await q.evaluate(()=>Object.keys(localStorage).some(k=>k.startsWith('srm-pilot-drafts-v22:')&&localStorage.getItem(k).includes('Brouillon hors connexion'))));}finally{await q.unroute(pattern)}
 });

 await check('Editorial tree, session creation, publication and shortcut permissions',async()=>{
  const p=desk.page;await tab(p,'pages-tree');await p.getByRole('heading',{name:'Gestion des pages',exact:true}).waitFor();await p.locator('[data-act=editor-page][data-value=seances]').click();await wait(p,'#editor');
  let f=p.locator('[data-form=proposal]');await f.locator('[name=editorialTitle]').fill('Séances de recette');await f.locator('[name=intro]').fill('Introduction éditoriale de recette.');await f.locator('textarea[data-pb-field=text]').first().fill('Complément éditorial de recette.');
  await f.locator('button[value=pending]').click();await p.getByText('Contribution transmise à validation.').waitFor();
  let card=p.locator('article.entry').filter({hasText:'Séances de recette'});await card.getByRole('button',{name:'Valider et publier'}).click();await p.getByText('Décision enregistrée.').waitFor();
  const published=db.prepare("SELECT payload FROM documents WHERE kind='pages' AND item_id='seances'").get();assert.equal(JSON.parse(published.payload).editorialTitle,'Séances de recette');
  await tab(p,'sessions');await p.getByRole('heading',{name:'Dossiers de séance',exact:true}).waitFor();const form=p.locator('[data-form=session-new]');await form.locator('[name=day]').fill('2026-04-07');await form.locator('button').click();await wait(p,'#editor');f=p.locator('[data-form=proposal]');assert.equal(await f.locator('[name=kind]').inputValue(),'Conseil municipal');assert.equal(await f.locator('[name=sessionDate]').inputValue(),'2026-04-07');await f.locator('[name=title]').fill('Compte rendu fictif');await f.locator('textarea[data-pb-field=text]').first().fill('Décisions fictives de la séance.');await f.locator('button[value=pending]').click();await p.getByText('Contribution transmise à validation.').waitFor();card=p.locator('article.entry').filter({hasText:'Compte rendu fictif'});await card.getByRole('button',{name:'Valider et publier'}).click();await p.getByText('Décision enregistrée.').waitFor();
  const anonymous=pub.page;await anonymous.goto(origin+'/#/seances');await Promise.all([anonymous.waitForResponse(r=>r.url().includes('/api/editor-access?')),anonymous.reload()]);await anonymous.getByRole('heading',{name:'Séances de recette'}).waitFor();await anonymous.getByText('Complément éditorial de recette.').waitFor();assert.equal(await anonymous.locator('#editorial-shortcut').count(),0);await anonymous.locator('a[href="#/seance?org=cm&date=2026-04-07"]').first().click();await anonymous.getByText('Décisions fictives de la séance.').waitFor();assert.equal(await anonymous.locator('#editorial-shortcut').count(),0);
  const adminPublic=await desk.c.newPage();try{await adminPublic.bringToFront();await adminPublic.goto(origin+'/#/seances');await wait(adminPublic,'#editorial-shortcut');await adminPublic.getByRole('link',{name:'Modifier cette page',exact:true}).click();await wait(adminPublic,'#editor');assert.equal(await adminPublic.locator('[name=editorialTitle]').inputValue(),'Séances de recette');}finally{await adminPublic.close()}
  for(const [ctx,route,expected] of [[team,'seances',false],[assoc,'fiche?id=fixture-association',true],[assoc,'fiche?id=fixture-other-association',false]]){
   const q=await ctx.c.newPage();try{await q.bringToFront();await Promise.all([q.waitForResponse(r=>r.url().includes('/api/editor-access?')),q.goto(origin+'/#/'+route)]);if(expected){await wait(q,'#editorial-shortcut');await q.getByRole('link',{name:'Modifier cette page',exact:true}).click();await wait(q,'#editor');assert.equal(await q.locator('[name=title]').inputValue(),'Association témoin')}else assert.equal(await q.locator('#editorial-shortcut').count(),0);}finally{await q.close()}
  }
 });
 await check('Editorial hierarchy is complete, nested, expandable and responsive',async()=>{
  const p=desk.page;await tab(p,'pages-tree');await wait(p,'.editorial-tree');const nodes=p.locator('[data-editorial-page]');assert.equal(await nodes.count(),64);
  assert.equal(await nodes.evaluateAll(xs=>new Set(xs.map(x=>x.dataset.editorialPage)).size),64);
  for(const [child,parent] of [['periscolaire','enfance'],['poste','vie-locale'],['seances','conseil'],['chateaux','histoire-patrimoine'],['professionnels','associations']])assert.ok(await p.locator('[data-editorial-page="'+parent+'"] .editorial-children [data-editorial-page="'+child+'"]').count());
  const toggle=p.locator('[data-act=editorial-toggle][data-value=conseil]');const child=p.locator('[data-editorial-page=seances] > .editorial-line');assert.ok(await child.isVisible());await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await child.isVisible(),false);await toggle.click();assert.ok(await child.isVisible());
  await p.getByRole('button',{name:'Tout replier',exact:true}).click();assert.equal(await child.isVisible(),false);await tab(p,'home');await tab(p,'pages-tree');assert.equal(await child.isVisible(),false);await p.getByRole('button',{name:'Tout déplier',exact:true}).click();assert.ok(await child.isVisible());
  await p.setViewportSize({width:390,height:844});try{assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'horizontal overflow at 390px');assert.ok(await child.isVisible())}finally{await p.setViewportSize({width:1280,height:900})}
 });
 await check('Red delete button, cancel, trash and history in page tree and session documents',async()=>{
  const p=desk.page;await Promise.all([p.waitForResponse(r=>r.url().includes('/api/structure')&&r.request().method()==='GET'),tab(p,'pages-tree')]);const row=p.locator('[data-editorial-page=seances] > .editorial-line');await row.getByRole('button',{name:'Supprimer',exact:true}).waitFor();assert.equal(await row.getByRole('button',{name:'Historique',exact:true}).count(),1);await p.waitForFunction(()=>{const x=document.querySelector('[data-editorial-page=seances] > .editorial-line [data-act=direct-delete]');return !!x&&getComputedStyle(x).backgroundColor==='rgb(180, 35, 24)'});
  const protectedRow=p.locator('.entry.row.spread').filter({hasText:'Mentions légales'}).first();assert.equal(await protectedRow.getByRole('button',{name:'Supprimer',exact:true}).count(),0);
  p.removeAllListeners('dialog');p.once('dialog',d=>d.dismiss());await row.getByRole('button',{name:'Supprimer',exact:true}).click();assert.equal(JSON.parse(db.prepare("SELECT payload FROM documents WHERE kind='pages' AND item_id='seances'").get().payload).deleted,undefined);
  p.on('dialog',d=>d.accept());await row.getByRole('button',{name:'Supprimer',exact:true}).click();await p.getByText('Contenu placé dans la corbeille.').waitFor();assert.equal(JSON.parse(db.prepare("SELECT payload FROM documents WHERE kind='pages' AND item_id='seances'").get().payload).deleted,true);
  await row.getByRole('button',{name:'Historique',exact:true}).click();await p.locator('#history').getByRole('button',{name:'Restaurer cette version',exact:true}).first().click();await p.getByText('Version restaurée.').waitFor();assert.notEqual(JSON.parse(db.prepare("SELECT payload FROM documents WHERE kind='pages' AND item_id='seances'").get().payload).deleted,true);
  await tab(p,'sessions');await p.locator('details.entry summary').filter({hasText:'7 avril 2026'}).click();const doc=p.locator('.entry.row.spread').filter({hasText:'Compte rendu fictif'});await doc.getByRole('button',{name:'Supprimer',exact:true}).waitFor();assert.equal(await doc.getByRole('button',{name:'Historique',exact:true}).count(),1);await doc.getByRole('button',{name:'Supprimer',exact:true}).click();await p.getByText('Contenu placé dans la corbeille.').waitFor();assert.equal(JSON.parse(db.prepare("SELECT payload FROM documents WHERE kind='docs' AND json_extract(payload,'$.title')='Compte rendu fictif'").get().payload).deleted,true);
 });
 await check('CMS category creation and hidden page publication through the admin',async()=>{
  const p=desk.page;await tab(p,'categories');await p.getByRole('heading',{name:'Gestion des catégories'}).waitFor();let f=p.locator('[data-form=cms-category-add]');await f.locator('[name=title]').fill('Jardins partagés');await f.locator('button').click();await p.getByText('Structure enregistrée.').waitFor();
  await tab(p,'pages-tree');await p.getByRole('button',{name:'Ajouter une page',exact:true}).click();f=p.locator('[data-form=cms-page]');await f.locator('[name=title]').fill('Jardins partagés');await f.locator('[name=parent]').selectOption('quotidien');await f.locator('[name=model]').selectOption('news');await f.locator('[name=filter]').selectOption('Jardins partagés');await f.getByRole('button',{name:'Aperçu et confirmer'}).click();await p.getByText('Structure enregistrée.').waitFor();const row=p.locator('[data-editorial-page=page-jardins-partages] > .editorial-line');await row.getByText('Masquée',{exact:false}).waitFor();await pub.page.goto(origin+'/#/page-jardins-partages');await pub.page.reload();await pub.page.getByRole('heading',{name:'Page non disponible'}).waitFor();
  await row.getByRole('button',{name:'Rendre visible',exact:true}).click();await p.getByText('Structure enregistrée.').waitFor();await pub.page.reload();await pub.page.getByRole('heading',{name:'Jardins partagés',exact:true}).waitFor();await pub.page.goto(origin+'/#/quotidien');await pub.page.getByRole('link',{name:'Jardins partagés',exact:true}).waitFor();
  await row.locator('[data-cms-drag]').dragTo(p.locator('[data-cms-drop=mairie]'));await p.locator('[data-editorial-page=mairie] [data-editorial-page=page-jardins-partages]').waitFor();await row.getByRole('button',{name:'Archiver la rubrique',exact:true}).click();await row.getByText('Rubrique archivée',{exact:false}).waitFor();await row.getByRole('button',{name:'Restaurer la rubrique',exact:true}).click();await row.getByRole('button',{name:'Rendre visible',exact:true}).click();await row.getByRole('button',{name:'Masquer',exact:true}).waitFor();
  await tab(p,'catalog');await p.locator('[data-act=catalog-category][data-value=news]').click();await p.getByRole('button',{name:'Nouveau contenu',exact:true}).click();await wait(p,'#editor');assert.ok(await p.locator('[name=kind] option[value="Jardins partagés"]').count());
 });
 await check('CMS appearance changes home section order, shortcuts and palette',async()=>{
  const p=desk.page;await tab(p,'appearance');await p.getByRole('heading',{name:'Personnalisation du site',exact:true}).waitFor();const f=p.locator('[data-form=cms-appearance]');await f.locator('[name=theme]').selectOption('blue');assert.equal(await p.locator('.cms-preview-head').evaluate(x=>getComputedStyle(x).backgroundColor),'rgb(24, 61, 98)');await f.locator('[name=homeDefault]').uncheck();await f.locator('[name=home0]').selectOption('documents');await f.locator('[name=footerDefault]').uncheck();await f.locator('[name=footer0]').selectOption('horaires');await f.locator('[name=section0]').selectOption('updates');await f.locator('[name=section1]').selectOption('services');await f.locator('[name=facebook]').fill('https://example.org/commune');await f.getByRole('button',{name:'Aperçu et confirmer'}).click();await p.getByText('Structure enregistrée.').waitFor();
  await pub.page.goto(origin+'/#/accueil');await pub.page.reload();await pub.page.waitForFunction(()=>document.documentElement.dataset.cmsTheme==='blue');assert.equal(await pub.page.locator('.service-grid .service').count(),1);assert.equal(await pub.page.locator('.service-grid a').getAttribute('href'),'#/documents');assert.ok(await pub.page.getByRole('link',{name:'Facebook ↗'}).count());assert.equal(await pub.page.locator('main > .section').first().getByRole('heading',{name:'Les dernières actualités'}).count(),1);
 });
 await check('Logout revokes individual session',async()=>{
  const p=desk.page;await p.locator('[data-act=logout]').click();await wait(p,'form[data-form=login]');const status=await p.evaluate(async()=>(await fetch('/api/feedback',{credentials:'same-origin'})).status);assert.equal(status,401);
 });
}finally{
 for(const c of [pub,desk,team,assoc])if(c)await c.c.close();await browser.close();await new Promise(r=>server.close(r));db.close();
 console.log('BROWSER_RESULT '+JSON.stringify({results,errors}));
}
if(results.some(r=>!r.ok)||errors.length)process.exitCode=1;
