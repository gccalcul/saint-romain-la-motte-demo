import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWorker,filterRestrictedMedia} from '../pilot/worker.mjs';
function testPublicRoutes(createWorker,Request,assert){
 const a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",b="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
 const prefix="rgpd:private-media:";
 const payload={id:"issue",kind:"Bulletins municipaux",published:true,attachments:[{id:a,type:"pdf",name:"secret.pdf",pdfAnalysis:{index:true,text:"SECRET"}},{id:b,type:"pdf",name:"public.pdf",pdfAnalysis:{index:true,text:"PUBLIC"}}],blocks:[{type:"documents",mediaIds:[a,b]}]};
 const db={prepare(sql){return {bind(...args){return {async first(){if(sql.startsWith("SELECT id FROM (WITH RECURSIVE linked"))return args[0]===a?{id:a}:null;if(sql.startsWith("SELECT * FROM media WHERE"))return [a,b].includes(args[0])?{id:args[0],mime:"application/pdf",name:"test.pdf",object_key:"originals/"+args[0],size:3,owner_id:"owner"}:null;if(sql.startsWith("SELECT 1 AS yes"))return {yes:1};if(sql.startsWith("SELECT * FROM media_copies"))return null;if(sql==='SELECT value FROM metadata WHERE key=?'&&args[0]==='cms:structure:v1')return null;throw Error("Unhandled first: "+sql);},async all(){if(sql.startsWith("WITH RECURSIVE linked"))return {results:[{id:a}]};if(sql.startsWith("SELECT m.*,j.key AS journal_key"))return {results:[]};if(sql.startsWith("SELECT kind,item_id,payload"))return {results:[{kind:"docs",item_id:"issue",payload:JSON.stringify(payload)}]};throw Error("Unhandled all: "+sql);}}}}}};
 const reads=[];const media={async get(k){reads.push(k);return {body:"pdf",size:3}},async head(k){reads.push(k);return {size:3}}};
 const worker=createWorker({site:"",admin:""});const call=(path,method="GET")=>worker.fetch(new Request("https://test.invalid"+path,{method}),{DB:db,MEDIA:media});
 return (async()=>{
 for(const method of ["GET","HEAD"])for(const suffix of ["","?original=1","?copy=1"]){assert.equal((await call("/media/"+a+suffix,method)).status,404);}
 for(const method of ["GET","HEAD"])assert.equal((await call("/bulletin-covers/issue/"+a+".jpg",method)).status,404);
 assert.equal(reads.length,0);
 const res=await call("/api/public");assert.equal(res.status,200);const data=await res.json();assert.equal(data.docs[0].attachments.length,1);assert.equal(data.docs[0].attachments[0].id,b);assert.equal(JSON.stringify(data).includes("SECRET"),false);assert.equal(JSON.stringify(data).includes(a),false);
 assert.equal((await call("/media/"+b)).status,200);assert.equal((await call("/media/"+b+"?original=1")).status,200);assert.equal((await call("/bulletin-covers/issue/"+b+".jpg")).status,200);
 return true;
 })();
}
test('restricted files inaccessible through public routes; unrelated public files remain available',()=>testPublicRoutes(createWorker,Request,assert));
test('filter removes media and associated blocks without modifying the original',()=>{const p={attachments:[{id:'a',pdfAnalysis:{text:'secret'}},{id:'b'}],blocks:[{type:'image',mediaId:'a'},{type:'documents',mediaIds:['a','b']},{type:'gallery',mediaIds:['a']}]};const result=filterRestrictedMedia(p,new Set(['a']));assert.deepEqual(result.attachments,[{id:'b'}]);assert.deepEqual(result.blocks,[{type:'documents',mediaIds:['b']}]);assert.equal(p.attachments.length,2);assert.equal(filterRestrictedMedia(p,new Set()),p);});
