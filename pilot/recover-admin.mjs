// Local disaster recovery only. No HTTP endpoint, no remote access.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,pbkdf2Sync,randomUUID} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline/promises';

export function recoverAdmin(db,username){
 if(typeof username!=='string'||!/^[a-zA-Z0-9._-]{3,48}$/.test(username))throw Error('Identifiant individuel invalide.');
 username=username.toLowerCase();
 // The generated credential is never passed via CLI arguments or persisted in plaintext.
 const password=randomBytes(32).toString('base64url'),salt=randomBytes(16).toString('hex'),iterations=100000;
 const hash=pbkdf2Sync(password,Buffer.from(salt,'hex'),iterations,32,'sha256').toString('hex');
 db.exec('BEGIN IMMEDIATE');
 try{
  const a=db.prepare("SELECT id,username FROM accounts WHERE username=? AND role='admin' AND status='active'").get(username);
  if(!a)throw Error('Aucun administrateur actif correspondant ; aucun changement.');
  const result=db.prepare("UPDATE accounts SET salt=?,password_hash=?,iterations=? WHERE id=? AND role='admin' AND status='active'").run(salt,hash,iterations,a.id);
  if(Number(result.changes)!==1)throw Error('Compte modifié pendant la récupération.');
  const revoked=Number(db.prepare('DELETE FROM sessions WHERE account_id=?').run(a.id).changes);
  db.prepare('DELETE FROM login_attempts WHERE username=?').run(a.username);
  db.prepare('INSERT INTO audit(id,actor,action,target,created_at) VALUES(?,?,?,?,?)').run(randomUUID(),'offline-recovery','account:password-recovery',a.id,new Date().toISOString());
  db.exec('COMMIT');
  return {password,revoked};
 }catch(e){db.exec('ROLLBACK');throw e}
}

async function main(){
 const [instance,username,...rest]=process.argv.slice(2);
 if(!instance||!username||rest.length)throw Error('Usage : node pilot/recover-admin.mjs <dossier-instance-local> <identifiant-admin>');
 if(!process.stdin.isTTY||!process.stdout.isTTY||!process.stderr.isTTY||process.env.CI)throw Error('Récupération uniquement depuis un terminal privé interactif, jamais dans la CI ou un journal.');
 const dir=realpathSync(resolve(instance)),p=join(dir,'data.sqlite');
 const s=lstatSync(p);if(!s.isFile()||s.isSymbolicLink()||realpathSync(p)!==p)throw Error('Base locale invalide.');
 const rl=createInterface({input:process.stdin,output:process.stderr});
 try{
  const answer=await rl.question('Serveur arrêté, copie privée et sauvegarde vérifiée ? Tapez RECUPERER pour modifier uniquement ce compte local : ');
  if(answer!=='RECUPERER')throw Error('Annulé.');
 }finally{rl.close()}
 const db=new DatabaseSync(p,{enableForeignKeyConstraints:true});
 try{
  const result=recoverAdmin(db,username);
  console.log('Mot de passe individuel de secours (à placer immédiatement dans un gestionnaire privé) :\n'+result.password+'\nSessions révoquées : '+result.revoked+'\nFermez ce terminal après avoir enregistré le mot de passe.');
 }finally{db.close()}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error(e.message);process.exitCode=1;});
