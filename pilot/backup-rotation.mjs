// Host-independent execution guard for the backup retention policy.
// Not connected to a timer, HTTP route or real storage. No default delete adapter.
// The final operator must implement the exclusive lock, trusted inventory and
// compare-and-delete semantics, and approve the policy before enabling it.
import {backupRotationPolicy,planBackupRotation} from './worker.mjs';
function checkedInventory(inventory,at){
 const t=Date.parse(at),stamp=Date.parse(inventory?.generatedAt);
 if(!Number.isFinite(t)||!Number.isFinite(stamp)||stamp>t+60000||t-stamp>900000)throw Error('Inventaire de rotation périmé.');
 return inventory;
}
export async function executeBackupRotationCandidate({adapter,policy,approved,at=()=>new Date().toISOString()}){
 if(approved!==true)throw Error('Politique de rotation non approuvée.');
 for(const name of ['withExclusive','inventory','authorize','removeIfUnchanged'])
  if(typeof adapter?.[name]!=='function')throw Error('Adaptateur de rotation incomplet : '+name);
 const p=backupRotationPolicy(policy);
 return adapter.withExclusive(async()=>{
  async function current(){
   const stamp=at();
   const inventory=checkedInventory(await adapter.inventory(),stamp);
   const plan=planBackupRotation(inventory,p,stamp);
   if(plan.blockers.length)throw Error('Rotation bloquée : '+plan.blockers.join(', '));
   return plan;
  }
  const initial=await current(),removed=[];
  // Bound each execution and only act on original candidates. A future run may
  // review newly eligible points. Never touch the separate registry.
  for(const candidate of initial.candidates.slice(0,100)){
   const plan=await current();
   const match=plan.candidates.find(x=>x.id===candidate.id&&x.manifestHash===candidate.manifestHash);
   if(!match)throw Error('Point de sauvegarde modifié ou désormais protégé.');
   if(await adapter.authorize({candidate:match,plan,policy:p})!==true)throw Error('Élimination non autorisée.');
   // A storage implementation must check identity and manifestHash atomically,
   // prevent deletion of a hold or independent-registry object, and return true
   // only after removal is confirmed. No path or untrusted URL from user input.
   if(await adapter.removeIfUnchanged(match)!==true)throw Error('Suppression non confirmée ; contrôle et reprise requis.');
   removed.push(match.id);
  }
  const final=await current();
  if(removed.some(id=>final.candidates.some(x=>x.id===id)||final.kept.some(x=>x.id===id)||final.protected.some(x=>x.id===id)||final.unknown.some(x=>x.id===id)))throw Error('Inventaire final incohérent.');
  return {removed,remainingCandidates:final.candidates.length,automaticDeletion:false};
 });
}
