// Build the read-only public pilot from the unchanged V1.8 presentation.
export function buildPublic(source){
 let s=source;const replace=(a,b)=>{if(!s.includes(a))throw Error('Missing build marker: '+a.slice(0,100));s=s.replace(a,b)};
 // Drop the tour script and all local migration data. Keep only the two cleared image files.
 const scripts=[...s.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];if(scripts.length!==2)throw Error('Unexpected public template scripts');s=s.replace(scripts[1][0],'');
 const a=s.indexOf('const SEED=')+11,b=s.indexOf(';\n',a),seed=JSON.parse(s.slice(a,b));
 const initial={version:1,settings:seed.settings,pages:{},news:[],events:[],docs:[],assos:[],alert:{active:false,title:'',body:''},photos:seed.photos,library:[]};
 const c=s.indexOf('const DOCUMENTATION_V17_PREVIOUS=',b),d=s.indexOf('function validate(',c);if(c<0||d<0)throw Error('Migration markers missing');
 s=s.slice(0,a)+JSON.stringify(initial)+s.slice(b,c)+"const KEY='pilot-read-only';let db=base(),storageOK=true,restoreError=false,pilotLoaded=false;\n"+s.slice(d);
 // Public HTML does not read or write local content and has no administration routes.
 const commitStart=s.indexOf('function commit('),commitEnd=s.indexOf('let timer;',commitStart);if(commitStart<0||commitEnd<0)throw Error('Commit marker missing');s=s.slice(0,commitStart)+"function commit(){notify('Les modifications se font dans la gestion du pilote.');return false;}\n"+s.slice(commitEnd);
 replace("function render(){const {p,q}=route(),admin=p==='admin'||p.startsWith('admin/'),sub=admin?p.split('/')[1]||'':'';","function render(){if(!pilotLoaded)return;const {p,q}=route(),admin=p==='admin'||p.startsWith('admin/'),sub=admin?p.split('/')[1]||'':'';if(admin){location.assign('/gestion');return;}");
 const st=s.indexOf("window.addEventListener('hashchange'"),en=s.indexOf("document.addEventListener('click',ev=>",st);if(st<0||en<0)throw Error('Startup marker missing');
 s=s.slice(0,st)+"window.addEventListener('hashchange',()=>{focusNext=true;render()});\nasync function loadPilot(){const el=document.getElementById('app');el.innerHTML='<main class=\"wrap page\"><h1>Chargement du site communal…</h1></main>';try{const r=await fetch('/api/public',{credentials:'same-origin'});if(!r.ok)throw Error();const data=await r.json();db={...base(),...data,photos:SEED.photos};pilotLoaded=true;render()}catch{el.innerHTML='<main class=\"wrap page\"><h1>Site temporairement indisponible</h1><p>La base du pilote ne répond pas. Rechargez la page pour réessayer.</p></main>'}}loadPilot();\n"+s.slice(en);
 s=s.replaceAll('href="#/admin"','href="/gestion"').replaceAll('href="demo-administration.html"','href="/gestion"');
 replace('<a href="#/accueil" class="gv-entry" data-gv-start>Visite guidée</a>','');
 replace('<a href="#/accueil" data-gv-feedback>Donner mon avis sur le projet</a>','');
 replace('<a href="/gestion">Espace collaboratif · démonstration</a>','');
 replace('Démonstration privée · site non officiel · données au 02/12/2026','Pilote privé · données partagées · site non officiel');
 replace('Démonstration indépendante — informations issues du site communal, à valider','Pilote indépendant — informations à valider par la commune');
 // Explicitly remove the local administration UI/event code from the public build. The search/export/route helpers above are retained.
 const start=s.indexOf('const templates='),end=s.indexOf("if('scrollRestoration' in history)",start);if(start<0||end<0)throw Error('Admin UI markers missing');
 // Some public pages call pageFilesMarkup; retain it and remove only the administration entry and listeners later.
 const submit=s.indexOf("document.addEventListener('submit',async e=>"),hash=s.indexOf("window.addEventListener('hashchange'",submit);if(submit<0||hash<0)throw Error('Event markers missing');
 s=s.slice(0,submit)+"document.addEventListener('submit',e=>{const f=e.target;if(!(f instanceof HTMLFormElement))return;e.preventDefault();const v=Object.fromEntries(new FormData(f));if(f.id==='searchform')go('recherche?q='+encodeURIComponent(v.q.trim()));if(f.id==='categoryform')go(collectionUrl(f.dataset.route,{g:f.dataset.group,type:v.type,q:(v.q||'').trim(),year:v.year}).slice(2));});document.addEventListener('change',e=>{if(e.target.closest('#categoryform')&&e.target.name==='type')e.target.form.requestSubmit()});document.addEventListener('click',e=>{if(e.target.closest('#skip')){e.preventDefault();document.getElementById('main')?.focus()}});\n"+s.slice(hash);
 // Only server-issued UUIDs become same-origin attachment URLs.
 replace('function renderAttachments(x){', "function attachmentUrl(a){return typeof a?.id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(a.id)?'/media/'+a.id:safeFile(a?.data)}\nfunction renderAttachments(x){");
 s=s.replaceAll('safeFile(a.data)','attachmentUrl(a)').replaceAll('safeFile(firstImage.data)','attachmentUrl(firstImage)').replaceAll('safeFile(x.data))}" alt="${E(x.alt','attachmentUrl(x))}" alt="${E(x.alt').replaceAll('safeFile(x.data))}">Télécharger','attachmentUrl(x))}">Télécharger');
 return s
}
