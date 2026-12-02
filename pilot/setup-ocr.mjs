import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const dir=new URL('./vendor/ocr/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('manifest.json',dir),'utf8'));
mkdirSync(dir,{recursive:true});
for(const a of manifest.assets){const res=await fetch(a.url,{redirect:'error'});if(!res.ok)throw Error('Téléchargement impossible : '+a.name);const bytes=Buffer.from(await res.arrayBuffer());const sha=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');if(sha!==a.gitBlobSha||bytes.length!==a.size)throw Error('Intégrité non vérifiée : '+a.name);writeFileSync(new URL(a.name,dir),bytes);console.log(a.name+' : OK')}
