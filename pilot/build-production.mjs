// Build only: no Cloudflare access, no secrets, no deployment.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { Script } from 'node:vm';
import { spawnSync } from 'node:child_process';
const read=p=>readFileSync(new URL('./'+p,import.meta.url));
const manifest=JSON.parse(read('production-manifest.json').toString('utf8'));
const sources={
 'entry.mjs':'worker-entry.mjs','worker.mjs':'worker.mjs','site.html':'site.html',
 'admin.html':'gestion.html','pdf-engine.txt':'vendor/pdfjs/pdf.min.mjs',
 'pdf-worker.txt':'vendor/pdfjs/pdf.worker.min.mjs'
};
const files=Object.fromEntries(Object.entries(sources).map(([name,path])=>[name,read(path)]));
const backupSources=[['worker.mjs','worker.mjs'],['schema.sql','schema.sql'],['server.mjs','backup-server.mjs'],['restore.mjs','restore-backup.mjs'],['LISEZ-MOI.txt','BACKUP-README.txt'],['vendor/ocr/manifest.json','vendor/ocr/manifest.json'],['PROMPTS-TRANSFERT.txt','PROMPTS-TRANSFERT.txt'],['OUVRIR-LE-SITE.cmd','OUVRIR-LE-SITE.cmd'],['setup-windows.ps1','setup-windows.ps1']];
files['backup-runtime.txt']=Buffer.from(JSON.stringify(Object.fromEntries(backupSources.map(([key,path])=>[key,read(path).toString('utf8')]))));
const hash=(algorithm,b)=>createHash(algorithm).update(b).digest('hex');
const actual=Object.fromEntries(Object.entries(files).map(([name,b])=>[name,{bytes:b.length,git:createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),sha256:hash('sha256',b)}]));
const args=process.argv.slice(2);
const verify=args.length===1&&args[0]==='--verify';
const candidate=args.length===2&&args[0]==='--candidate';
const release=args.length===1&&!args[0].startsWith('-');
if(!verify&&!candidate&&!release)throw Error('Usage: node pilot/build-production.mjs --verify | <new-output-dir> | --candidate <new-output-dir>');
if(Object.keys(manifest.modules).sort().join('|')!==Object.keys(files).sort().join('|'))throw Error('Liste des modules inattendue');
const differences=Object.entries(actual).filter(([name,a])=>['bytes','git','sha256'].some(k=>a[k]!==manifest.modules[name][k])).map(([name])=>name);
if(differences.length&&!candidate)throw Error('Écart avec la version de référence : '+differences.join(', ')+' ; utiliser --candidate uniquement pour une recette isolée.');
// Compile browser scripts without executing them, and check the two JS modules.
for(const name of ['site.html','admin.html']){
 const html=files[name].toString('utf8');let count=0;
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?:application\/json|application\/ld\+json)/.test(m[1]))continue;
  new Script(m[2],{filename:name+':script-'+(++count)});
 }
 if(!count)throw Error('Aucun script intégré : '+name);
}
for(const name of ['entry.mjs','worker.mjs']){
 const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:files[name],encoding:'utf8'});
 if(r.status!==0)throw Error(name+' : '+(r.stderr||r.error||'échec syntaxique'));
}
if(!verify){
 const target=resolve(args.at(-1));mkdirSync(dirname(target),{recursive:true});mkdirSync(target);
 for(const [name,b] of Object.entries(files))writeFileSync(resolve(target,name),b,{flag:'wx'});
 console.log('Sept modules écrits dans '+target+' ; aucun déploiement.');
}
console.log(JSON.stringify({reference:manifest.version,mode:candidate?'candidate':verify?'verify':'release',differences,modules:actual},null,2));
