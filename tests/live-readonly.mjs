// Read-only smoke test of the existing deployed pilot; never prints content or identifiers.
import assert from 'node:assert/strict';
const origin='https://saint-romain-la-motte-pilote.contact-gccalcul.workers.dev';
const request=(path,method='GET')=>fetch(origin+path,{method,redirect:'manual',signal:AbortSignal.timeout(20000),headers:{'User-Agent':'SRM-recette-lecture-seule/1.0'}});
const cases=[];
async function check(name,fn){try{await fn();cases.push(true);console.log('PASS '+name)}catch{cases.push(false);console.error('FAIL '+name)}}
let payload;
await check('Public homepage, language, responsive viewport',async()=>{const r=await request('/');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/html/);const s=await r.text();assert.match(s,/<html[^>]+lang=["']fr["']/i);assert.match(s,/<meta[^>]+name=["']viewport["']/i)});
await check('Pilot headers: noindex, no-store, CSP and nosniff',async()=>{const r=await request('/','HEAD');assert.equal(r.status,200);assert.match(r.headers.get('x-robots-tag')||'',/noindex/i);assert.match(r.headers.get('cache-control')||'',/no-store/i);assert.ok(r.headers.get('content-security-policy'));assert.equal(r.headers.get('x-content-type-options'),'nosniff')});
await check('Public API schema and permanent page count',async()=>{const r=await request('/api/public');assert.equal(r.status,200);payload=await r.json();assert.ok(payload.pages&&Object.keys(payload.pages).length>=51);for(const k of ['news','events','docs','assos'])assert.ok(Array.isArray(payload[k]))});
await check('Sample published media accessible by HEAD',async()=>{assert.ok(payload);const ids=new Set();for(const obj of [...Object.values(payload.pages),...payload.docs])for(const a of obj?.attachments||[])if(typeof a.id==='string'&&/^[a-f0-9-]{36}$/.test(a.id))ids.add(a.id);assert.ok(ids.size>=5);for(const id of [...ids].slice(0,5)){const r=await request('/media/'+id,'HEAD');assert.equal(r.status,200);assert.ok(r.headers.get('content-type'))}});
for(const path of ['/gestion','/api/status','/api/export','/api/backup/catalog','/api/media'])await check('Anonymous access denied: '+path,async()=>{const r=await request(path);assert.equal(r.status,401);await r.body?.cancel()});
await check('Anonymous editorial shortcut denied without challenge',async()=>{const r=await request('/api/editor-access?kind=pages&id=seances');assert.equal(r.status,200);assert.equal(r.headers.get('www-authenticate'),null);assert.match(r.headers.get('cache-control')||'',/no-store/i);assert.deepEqual(await r.json(),{canEdit:false})});
console.log('Public checks: '+cases.filter(Boolean).length+'/'+cases.length);
if(cases.some(x=>!x))process.exitCode=1;
