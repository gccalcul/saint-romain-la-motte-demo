const allowed = new Set(['/demo-site.html','/demo-administration.html']);
const headers = {'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow, noarchive','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
function reply(body,status,extra={}) {return new Response(body,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8',...extra}})}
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
  if(raw.length<4096&&/^Basic /i.test(raw)) {try{value=atob(raw.slice(6));}catch{}}
  if(!await equal(value,'mairie:'+env.DEMO_PASSWORD))return reply('Démonstration privée. Identifiant et mot de passe requis.',401,{'WWW-Authenticate':'Basic realm="Demo communale", charset="UTF-8"'});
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
