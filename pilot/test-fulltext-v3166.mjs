// Recette isolée : node pilot/test-fulltext-v3166.mjs (Node 22+ avec node:sqlite).
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildPublic} from './build-public.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const worker=read('./worker.mjs'),admin=read('./gestion.html');
const sha=s=>createHash('sha256').update(s).digest('hex');
const core=worker.slice(worker.indexOf('const FULLTEXT_LIMIT='),worker.indexOf('function publicAttachments('));
const {fulltextQuery,fulltextInput,FULLTEXT_SEARCH_SQL}=new Function('function fail(status,message){throw Object.assign(Error(message),{status})};const encoder=new TextEncoder();'+core+'return {fulltextQuery,fulltextInput,FULLTEXT_SEARCH_SQL}')();
const text='Bulletin communal. '.repeat(6000)+' L’église et les associations uniqueFinArchive',size=Buffer.byteLength(text);
assert.equal(fulltextInput({sha256:'sha',text,pages:60,processed:60},{sha256:'sha'}),size);
assert.throws(()=>fulltextInput({sha256:'incorrect',text,pages:60,processed:60},{sha256:'sha'}));
assert.throws(()=>fulltextInput({sha256:'sha',text,pages:60,processed:61},{sha256:'sha'}));
assert.throws(()=>fulltextInput({sha256:'sha',text:'é'.repeat(524289),pages:1,processed:1},{sha256:'sha'}));
const db=new DatabaseSync(':memory:');db.exec(read('./schema.sql'));
db.prepare("INSERT INTO accounts VALUES(?,?,?,?,?,?,?,?,?,?)").run('author','author','Auteur','admin',null,'active','salt','hash',100000,'now');
for(const id of ['ok','draft','nonapproved','partial','deleted','stale','orphan','page']){
 db.prepare('INSERT INTO media(id,owner_id,object_key,name,mime,size,sha256,created_at) VALUES(?,?,?,?,?,?,?,?)').run(id,'author','originals/'+id,id+'.pdf','application/pdf',100,'sha-'+id,'now');
 db.prepare('INSERT INTO pdf_fulltext VALUES(?,?,?,?,?,?,?,?,?,?)').run(id,id,id==='stale'?'badsha':'sha-'+id,'author',text,sha(text),60,id==='partial'?40:60,size,'now');
 if(id!=='orphan')db.prepare('INSERT INTO documents VALUES(?,?,?,?,?,?)').run(id==='page'?'pages':'docs',id,1,JSON.stringify({published:!['draft','page'].includes(id),deleted:id==='deleted',attachments:[{id,pdfAnalysis:{fullIndex:id,fullIndexApproved:id!=='nonapproved'}}]}),'now','author');
}
const hits=q=>db.prepare(FULLTEXT_SEARCH_SQL).all(fulltextQuery(q)).map(x=>[x.kind,x.item_id,x.media_id]);
assert.deepEqual(hits('eglise uniqueFinArchive'),[['docs','ok','ok'],['pages','page','page']]);
assert.throws(()=>db.prepare("UPDATE pdf_fulltext SET text='replaced' WHERE id='ok'").run());
db.prepare("UPDATE documents SET payload=json_set(payload,'$.published',0),revision=revision+1 WHERE item_id='ok'").run();
assert.deepEqual(hits('uniqueFinArchive'),[['pages','page','page']]);db.close();
const src=admin.split('\n').filter(x=>/^(const PDF_PAGE_CAP|function pdfClean\(|function pdfResumeAllowed\(|function pdfBoundText\(|async function extractPdf\()/.test(x)).join('\n');
const env="const setTimeout=()=>0,clearTimeout=()=>{};function pdfSuggestions(){return {title:'Exemple',date:'',category:''}};const pageText=n=>'PAGE '+n+' '+('texte communal '.repeat(130))+(n===60?' UNIQUEFINARCHIVE':'');async function pdfEngine(){return {getDocument(){return {promise:Promise.resolve({numPages:60,getMetadata:async()=>({info:{}}),getPage:async n=>({getTextContent:async()=>({items:[{str:pageText(n)}]}),cleanup(){}})}),destroy:async()=>{}}}}}";
const extract=new Function(env+'\n'+src+'\nreturn extractPdf;')();
const first=await extract(new Uint8Array(0),'test.pdf',()=>{});
assert.equal(first.processed,40);assert.equal(first.resume,true);assert.equal(first.text.length,16000);assert.ok(first.fullText.length>50000);
const second=await extract(new Uint8Array(0),'test.pdf',()=>{},{previous:{...first,fullIndex:'test-id'}});
assert.equal(second.processed,60);assert.equal(second.status,'ready');assert.ok(second.fullText.includes('UNIQUEFINARCHIVE'));assert.ok(!second.text.includes('UNIQUEFINARCHIVE'));
const site=buildPublic(read('../public/demo-site.html'));for(const s of site.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi))new Function(s[1]);assert.ok(site.includes('/api/pdf-search')&&site.includes('loadPdfSearch(q)'));
console.log('V3.16.6 : contrôles de validation, indexation privée/publique, reprise 60 pages et génération publique réussis.');
