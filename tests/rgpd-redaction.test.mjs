import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const html=readFileSync(new URL('../pilot/gestion.html',import.meta.url),'utf8');
const src=html.slice(html.indexOf('function redactionBounds('),html.indexOf('async function redactPdf('));
const {redactionBounds,paintRedactions,replaceRedactedAttachment}=new Function(src+'\nreturn {redactionBounds,paintRedactions,replaceRedactedAttachment};')();
function redactionTests(bounds,paint,replace,assert){
 const a=bounds({x:20,y:10},{x:40,y:30},100,100);assert.deepEqual(a,{x:.18,y:.08,w:.24,h:.24});
 assert.deepEqual(bounds({x:40,y:30},{x:20,y:10},100,100),a);
 assert.deepEqual(bounds({x:-10,y:-5},{x:110,y:105},100,100),{x:0,y:0,w:1,h:1});
 assert.equal(bounds({x:20,y:10},{x:21,y:11},100,100),null);
 assert.throws(()=>bounds({x:NaN,y:0},{x:10,y:10},100,100));
 const calls=[],ctx={save(){},restore(){},fillRect(...a){calls.push(a)}};
 paint(ctx,200,200,[a]);assert.equal(ctx.fillStyle,'#000');assert.deepEqual(calls,[[36,16,48,48]]);
 const p={body:'texte éditorial',attachments:[{id:'old',pdfAnalysis:{text:'CONFIDENTIEL',index:true},optimized:{size:2},name:'secret.pdf'},{id:'other'}],blocks:[{type:'documents',mediaIds:['old','other']}]};
 const result=replace(p,'old',{id:'new',name:'document-anonymise.pdf'});
 assert.deepEqual(result.blocks,[{type:'documents',mediaIds:['new','other']}]);assert.equal(result.attachments[0].id,'new');assert.equal(JSON.stringify(result).includes('CONFIDENTIEL'),false);assert.equal(JSON.stringify(result).includes('secret.pdf'),false);assert.equal(result.attachments[0].optimized,undefined);assert.equal(p.attachments[0].id,'old');assert.equal(result.body,p.body);
 assert.throws(()=>replace(p,'old',{id:'other'}));assert.throws(()=>replace(p,'old',{id:'old'}));assert.throws(()=>replace(p,'missing',{id:'new'}));
}
test('redaction geometry and replacement without original analysis',()=>redactionTests(redactionBounds,paintRedactions,replaceRedactedAttachment,assert));
test('integrated scripts compile',()=>{for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?:application\/json|application\/ld\+json)/.test(m[1]))continue;new Script(m[2]);}});
