const allowed = new Set(['/demo-site.html','/demo-administration.html']);
const headers = {'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"};
function reply(body,status,extra={}) {return new Response(body,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8',...extra}})}

const criteria=[["design","Design et lisibilité"],["navigation","Navigation et recherche"],["contenus","Pertinence des contenus"],["gestion","Gestion du site"],["secretariat","Interface secrétariat"],["communal","Interface équipe communale"],["associations","Interface associations"],["global","Appréciation générale"]];
function feedbackReply(ok,message,status,reference){return new Response(JSON.stringify({ok,message,...(reference?{reference}:{})}),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}})}
async function feedback(request,env){
 if(request.method!=='POST')return feedbackReply(false,'Méthode non autorisée.',405);
 if(request.headers.get('Origin')!==new URL(request.url).origin)return feedbackReply(false,'Origine non autorisée.',403);
 if(!(request.headers.get('Content-Type')||'').toLowerCase().startsWith('application/json'))return feedbackReply(false,'Format non accepté.',415);
 if(!env.DEMO_FEEDBACK_TOKEN)return feedbackReply(false,'Le collecteur GitHub n’est pas encore activé.',503);
 let data;
 try{const reader=request.body.getReader(),decoder=new TextDecoder();let size=0,text='';for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12000){await reader.cancel();return feedbackReply(false,'Avis trop volumineux.',413)}text+=decoder.decode(value,{stream:true})}text+=decoder.decode();data=JSON.parse(text)}catch{return feedbackReply(false,'Avis illisible.',400)}
 if(!data||data.consent!==true||typeof data.comment!=='string'||data.comment.length>2000||!data.ratings||typeof data.ratings!=='object')return feedbackReply(false,'Vérifiez les notes, le commentaire et votre accord.',400);
 if(!criteria.every(([k])=>data.ratings[k]===null||Number.isInteger(data.ratings[k])&&data.ratings[k]>=1&&data.ratings[k]<=5)||!criteria.some(([k])=>data.ratings[k]!==null))return feedbackReply(false,'Choisissez au moins une note valide.',400);
 const comment=data.comment.trim().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'');
 if(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(comment)||/(?:\+33\s?|0)[1-9](?:[ .-]?\d{2}){4}\b/.test(comment))return feedbackReply(false,'Retirez les adresses électroniques et numéros de téléphone avant d’envoyer.',400);
 const date=new Date().toISOString();const validId=typeof data.submissionId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.submissionId);const reference=validId?data.submissionId.toLowerCase():crypto.randomUUID();
 const content='AVIS ANONYME — PROJET SAINT-ROMAIN-LA-MOTTE\nDate UTC : '+date+'\nVersion : 1.8\nAccord de publication : oui\n\n'+criteria.map(([k,l])=>l+' : '+(data.ratings[k]===null?'Non évalué':data.ratings[k]+'/5')).join('\n')+'\n\nCOMMENTAIRE\n'+(comment||'(aucun)')+'\n';
 const bytes=new TextEncoder().encode(content),encoded=btoa(String.fromCharCode(...bytes));
 try{const result=await fetch('https://api.github.com/repos/gccalcul/saint-romain-la-motte-demo/contents/avis/'+reference+'.txt',{method:'PUT',headers:{Authorization:'Bearer '+env.DEMO_FEEDBACK_TOKEN,Accept:'application/vnd.github+json','Content-Type':'application/json','User-Agent':'srm-feedback-worker','X-GitHub-Api-Version':'2022-11-28'},body:JSON.stringify({message:'Enregistrer un avis anonyme '+reference,content:encoded,branch:'main'})});if(!result.ok){if(result.status===409||result.status===422){const check=await fetch('https://api.github.com/repos/gccalcul/saint-romain-la-motte-demo/contents/avis/'+reference+'.txt?ref=main',{headers:{Authorization:'Bearer '+env.DEMO_FEEDBACK_TOKEN,Accept:'application/vnd.github+json','User-Agent':'srm-feedback-worker','X-GitHub-Api-Version':'2022-11-28'}});if(check.ok){const prior=await check.json();try{const oldText=new TextDecoder().decode(Uint8Array.from(atob(prior.content.replace(/\s/g,'')),c=>c.charCodeAt(0)));if(oldText.replace(/^Date UTC : .*$/m,'')===content.replace(/^Date UTC : .*$/m,''))return feedbackReply(true,'Avis déjà enregistré.',200,reference)}catch{}}}return feedbackReply(false,'GitHub n’a pas confirmé l’enregistrement.',502)}return feedbackReply(true,'Avis enregistré.',201,reference)}catch{return feedbackReply(false,'Collecteur momentanément indisponible.',502)}
}

async function equal(a,b){
  const enc=new TextEncoder();
  const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',enc.encode(s))));
  let diff=0; const u=new Uint8Array(x),v=new Uint8Array(y);
  for(let i=0;i<u.length;i++)diff|=u[i]^v[i];return diff===0;
}
export default {async fetch(request,env){
  // Refus par défaut : aucune ressource accessible sans configuration explicite.
  if(typeof env.DEMO_PASSWORD!=='string'||env.DEMO_PASSWORD.length<20) return reply('Démonstration fermée : accès non configuré.',503);
  const raw=request.headers.get('Authorization')||'';let value='';
  if(raw.length<4096&&/^Basic /i.test(raw)) {try{value=new TextDecoder().decode(Uint8Array.from(atob(raw.slice(6)),c=>c.charCodeAt(0)));}catch{}}
  if(!await equal(value,'mairie:'+env.DEMO_PASSWORD))return reply('Démonstration privée. Identifiant et mot de passe requis.',401,{'WWW-Authenticate':'Basic realm="Demo communale", charset="UTF-8"'});
  if(new URL(request.url).pathname==='/api/feedback')return feedback(request,env);
  if(!['GET','HEAD'].includes(request.method))return reply('Méthode non autorisée.',405,{'Allow':'GET, HEAD'});
  const url=new URL(request.url);
  if(url.pathname==='/')return new Response(null,{status:302,headers:{...headers,Location:'/demo-site.html'}});
  if(!allowed.has(url.pathname))return reply('Page introuvable.',404);
  // Ne pas transmettre le secret d'accès à la couche de fichiers.
  const clean=new Headers(request.headers);clean.delete('Authorization');clean.delete('Cookie');
  const asset=await env.ASSETS.fetch(new Request(url.toString(),{method:request.method,headers:clean}));
  const h=new Headers(asset.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);
  return new Response(request.method==='HEAD'?null:asset.body,{status:asset.status,headers:h});
}};
