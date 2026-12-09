// Portable independently authenticated registry checkpoint. Node >=22.
// Signing key lives on independent backup runner; verification key is pinned offline.
// Signature and freshness do not establish completeness of an omitted source history.
import {createPrivateKey,createPublicKey,sign,verify,createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateRestoreRegistry,mergeRestoreRegistries} from './worker.mjs';
const FORMAT='srm-registry-checkpoint-v1';
const LIMIT=20*1024*1024;
const hash=b=>createHash('sha256').update(b).digest('hex');
const publicKeyId=k=>hash(createPublicKey(k).export({format:'der',type:'spki'}));
const canonical=(registry,observedAt)=>mergeRestoreRegistries([registry],observedAt);
export function signRegistryCheckpoint(registry,privatePem,observedAt=new Date().toISOString()){
 validateRestoreRegistry(registry);
 if(!Number.isFinite(Date.parse(observedAt)))throw Error('Date de contrôle invalide.');
 const key=createPrivateKey(privatePem);if(key.asymmetricKeyType!=='ed25519')throw Error('Clé de signature Ed25519 requise.');
 const payload={format:FORMAT,observedAt,keyId:publicKeyId(key),registry:canonical(registry,observedAt)};
 const raw=Buffer.from(JSON.stringify(payload));if(raw.length>LIMIT)throw Error('Registre trop volumineux.');
 return {payload,signature:sign(null,raw,key).toString('base64')};
}
export function verifyRegistryCheckpoint(envelope,publicPem,{now=new Date().toISOString(),maxAgeHours=36}={}){
 const key=createPublicKey(publicPem),p=envelope?.payload;
 if(key.asymmetricKeyType!=='ed25519'||p?.format!==FORMAT||typeof envelope.signature!=='string'||! /^[A-Za-z0-9+/]{86}==$/.test(envelope.signature))throw Error('Checkpoint invalide.');
 const kid=hash(key.export({format:'der',type:'spki'}));if(p.keyId!==kid)throw Error('Clé de signature inattendue.');
 const raw=Buffer.from(JSON.stringify(p));if(raw.length>LIMIT||!verify(null,raw,key,Buffer.from(envelope.signature,'base64')))throw Error('Signature du registre invalide.');
 const t=Date.parse(now),observed=Date.parse(p.observedAt);
 if(!Number.isFinite(t)||!Number.isFinite(observed)||!Number.isFinite(maxAgeHours)||maxAgeHours<=0||maxAgeHours>168||observed>t+60000||t-observed>maxAgeHours*3600000)throw Error('Checkpoint périmé ou daté dans le futur.');
 validateRestoreRegistry(p.registry);
 if(JSON.stringify(p.registry)!==JSON.stringify(canonical(p.registry,p.observedAt)))throw Error('Registre non canonique.');
 return p.registry;
}
function main(){
 const [input,publicKey,output,hours]=process.argv.slice(2);
 if(!input||!publicKey||!output)throw Error('Usage : node pilot/registry-checkpoint.mjs checkpoint.json public.pem registre-verifie.json [age-max-heures]');
 const raw=readFileSync(input);if(raw.length>LIMIT+1000)throw Error('Checkpoint trop volumineux.');
 const registry=verifyRegistryCheckpoint(JSON.parse(raw.toString('utf8')),readFileSync(publicKey),{maxAgeHours:hours===undefined?36:Number(hours)});
 writeFileSync(output,JSON.stringify(registry),{flag:'wx',mode:0o600});console.log('Signature et fraîcheur vérifiées. Vérifier également l’exhaustivité et le dernier état indépendant avant remise en ligne.');
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)try{main()}catch(e){console.error(e.message);process.exitCode=1;}
