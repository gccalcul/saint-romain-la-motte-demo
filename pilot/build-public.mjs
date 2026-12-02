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

 // Public collection cards lead to internal detail pages; source links are last.
 const entryStart=s.indexOf('function entry(k,x)'),entryEnd=s.indexOf('function directoryDetail(q)',entryStart);if(entryStart<0||entryEnd<0)throw Error('Content markers missing');
 s=s.slice(0,entryStart)+"function contentRoute(k,x){return '#/'+({news:'actualite',events:'evenement',docs:'document',assos:'fiche'})[k]+'?id='+encodeURIComponent(x.id)}\nfunction leadImage(x){const a=(x.attachments||[]).find(a=>a.type==='image'&&attachmentUrl(a));if(a)return a;const f=safeFile(x.fileData);return f&&f.startsWith('data:image/')?{data:f,alt:x.title}:null}\nfunction imageMarkup(a,cls='',linked=''){if(!a)return '';const url=attachmentUrl(a);if(!url)return '';const image=`<img loading=\"lazy\" decoding=\"async\" src=\"${E(url)}\" alt=\"${E(a.alt||'')}\">`;return `<figure class=\"${E(cls)}\">${linked?`<a href=\"${E(linked)}\">${image}</a>`:image}${a.caption||a.credit?`<figcaption>${E([a.caption,a.credit].filter(Boolean).join(' · '))}</figcaption>`:''}</figure>`}\nfunction contentMeta(k,x){return [k==='assos'?kindLabel(x.kind):x.kind,dt(x.date)||(k==='news'?'Date de publication non renseignée':''),x.end?'jusqu’au '+dt(x.end):'',k==='assos'?'':x.place].filter(Boolean).join(' · ')}\nfunction excerpt(value){const t=String(value||'').replace(/!\\[([^\\]]*)\\]\\([^)]+\\)/g,'$1').replace(/\\[([^\\]]+)\\]\\([^)]+\\)/g,'$1').replace(/[#*`>]/g,'').replace(/\\s+/g,' ').trim();if(t.length<=230)return t;return t.slice(0,231).replace(/\\s+\\S*$/,'')+'…'}\nfunction sourceFooter(x,k){const u=safeUrl(x.url);return u?`<section class=\"content-source\"><h2>Source et références</h2><p><a href=\"${E(u)}\" target=\"_blank\" rel=\"noopener noreferrer\">${k==='docs'&&directDoc(u)?'Ouvrir le fichier original':'Consulter la source d’origine'} ${icon('arrow')}</a></p></section>`:''}\nfunction entry(k,x){const href=contentRoute(k,x),img=leadImage(x);return `<article class=\"entry content-preview${img?' news-illustrated':''}\" id=\"entry-${E(x.id||'')}\">${imageMarkup(img,'news-visual',href)}<div class=\"news-copy\"><div class=\"meta\">${E(contentMeta(k,x))}</div><h3><a href=\"${E(href)}\">${E(x.title)}</a></h3>${x.body?`<p>${E(excerpt(x.body))}</p>`:''}${k==='assos'?directoryContact(x):''}<a class=\"link\" href=\"${E(href)}\">${({news:'Lire l’actualité',events:'Voir l’événement',docs:'Consulter le document',assos:'Voir la fiche'})[k]} ${icon('arrow')}</a>${k==='events'&&x.date?`<button class=\"btn secondary small\" type=\"button\" data-event-export=\"${E(x.id)}\">${icon('download')} Ajouter à mon calendrier</button>`:''}</div></article>`}\nfunction contentDetail(k,q){const back={news:['actualites','Actualités'],events:['agenda','Agenda'],docs:['documents','Documents municipaux'],assos:['associations','Annuaire']}[k],x=published(k).find(a=>a.id===q.get('id'));if(!x)return page('Contenu introuvable','Ce contenu n’est pas publié ou n’existe plus.',`<a class=\"btn\" href=\"#/${back[0]}\">Retour · ${back[1]}</a>`);const img=leadImage(x),f=safeFile(x.fileData);const others=(x.attachments||[]).filter(a=>a!==img);return page(x.title,contentMeta(k,x),`<div class=\"article-layout content-detail\"><article class=\"article-paper\"><a class=\"link content-back\" href=\"#/${back[0]}\">← ${back[1]}</a>${imageMarkup(img,'article-cover')}${x.body?prose(x.body):''}${k==='assos'?`<h2>Coordonnées</h2>${directoryContact(x)}<button type=\"button\" class=\"btn secondary\" data-vcard=\"${E(x.id)}\">${icon('download')} Enregistrer le contact</button>`:''}${k==='events'&&x.date?`<p><button class=\"btn secondary\" type=\"button\" data-event-export=\"${E(x.id)}\">${icon('download')} Ajouter à mon calendrier</button></p>`:''}${others.length?`<section class=\"article-attachments\"><h2>Pièces jointes</h2>${renderAttachments({...x,attachments:others})}</section>`:''}${f&&f.startsWith('data:application/pdf')?`<p><a class=\"link\" download=\"${E(x.fileName||'document.pdf')}\" href=\"${E(f)}\">Télécharger le document</a></p>`:''}${k==='news'&&Object.hasOwn(db.pages,x.pageLink)?`<p><a class=\"link\" href=\"${E(link(x.pageLink))}\">Consulter la page actualisée ${icon('arrow')}</a></p>`:''}${sourceFooter(x,k)}</article></div>`)}\n"+s.slice(entryEnd);
 replace("function publicPage(p,q){","function publicPage(p,q){if(p==='actualite')return contentDetail('news',q);if(p==='evenement')return contentDetail('events',q);if(p==='document')return contentDetail('docs',q);if(p==='fiche')return contentDetail('assos',q);");
 replace("function activeNav(p){","function activeNav(p){if(p==='actualite')return 'actualites';if(p==='evenement')return 'agenda';if(p==='document')return 'mairie';");
 replace("Informations issues du site communal ou ajoutées dans cette démonstration.","Retrouvez les informations et publications de la commune.");
 replace("</style>",".entry.content-preview{padding:0;overflow:hidden}.entry.content-preview .news-copy{padding:20px 24px;min-width:0}.entry.content-preview .news-copy h3 a{color:inherit;text-decoration:none}.entry.content-preview .news-copy h3 a:hover{text-decoration:underline}.entry.content-preview.news-illustrated{display:grid;grid-template-columns:minmax(0,28%) minmax(0,1fr);gap:0;align-items:stretch}.content-preview .news-visual{margin:0;border-radius:0;border-right:2px solid #6f96ad;background:#edf3f7;min-height:145px;display:flex;flex-direction:column;justify-content:center;overflow:hidden}.content-preview .news-visual a{display:flex;align-items:center;justify-content:center;flex:1;min-height:0}.content-preview .news-visual img{width:100%;height:auto;max-height:230px;min-height:0;object-fit:contain;display:block}.content-preview .news-visual figcaption{font-size:.72rem;text-align:center;padding:5px 8px;overflow-wrap:anywhere}.content-detail{display:block;max-width:1000px}.content-detail .article-paper{width:100%;max-width:none}.article-cover{margin:18px 0 24px;background:#edf3f7;border:1px solid #cbd9e5;border-radius:10px;overflow:hidden;text-align:center}.article-cover img{display:block;width:100%;max-height:480px;object-fit:contain}.article-cover figcaption{padding:8px;font-size:.8rem;color:#526879}.content-source{margin-top:30px;padding-top:18px;border-top:1px solid #cbd9e5}.content-source h2{font-size:1.05rem}.content-back{display:inline-block;margin-bottom:12px}.article-attachments{margin-top:24px}@media(max-width:680px){.entry.content-preview.news-illustrated{grid-template-columns:minmax(0,32%) minmax(0,1fr)}.entry.content-preview .news-copy{padding:14px}.content-preview .news-visual img{max-height:180px}.content-preview .news-visual{min-height:100px}}@media(max-width:380px){.entry.content-preview.news-illustrated{grid-template-columns:1fr}.content-preview .news-visual{border-right:0;border-bottom:2px solid #6f96ad}.content-preview .news-visual img{max-height:180px}}</style>");
 // Permanent pages place the source below the local article, not in the sidebar.
 replace("if(u)actions+=`<section class=\"side-card\"><h2>Pour aller plus loin</h2><p>Retrouvez les informations et documents de référence sur le site communal actuel.</p><a href=\"${E(u)}\" target=\"_blank\" rel=\"noopener noreferrer\">Consulter la source officielle →</a></section>`;", '');
 replace("${pageFilesMarkup(data.attachments)}${referenceGallery(p)}</article>","${pageFilesMarkup(data.attachments)}${referenceGallery(p)}${sourceFooter(data,\"pages\")}</article>");
 // Dated announcements precede undated archival material.
 replace("(b.date||b.updated).localeCompare(a.date||a.updated)","(k==='news'?(b.date||'').localeCompare(a.date||'')||(b.updated||'').localeCompare(a.updated||''):(b.date||b.updated||'').localeCompare(a.date||a.updated||''))");
 return pageBannerPatch(simplifyCrest(contextualPublic(pdfPublicPatch(restrictCalendar(agendaPublic(extendPublic(cropPublic(coverNews(angleNews(patchNews(s)))))))))))
}

// V2.4 — actualités : illustration à droite, catégorie par défaut.
function patchNews(s){
 const start=s.indexOf('function entry(k,x)'), end=s.indexOf('function contentDetail(k,q)',start);
 if(start<0||end<0||s.includes('function newsCategoryArt('))throw Error('Unexpected public template');
 let entry=s.slice(start,end);
 const change=(a,b)=>{if(!entry.includes(a))throw Error('Missing entry marker: '+a);entry=entry.replace(a,b)};
 change("${img?' news-illustrated':''}","${k==='news'?' news-illustrated news-card':img?' news-illustrated':''}");
 change("${imageMarkup(img,'news-visual',href)}","${k==='news'?'':imageMarkup(img,'news-visual',href)}");
 change("</div></article>","</div>${k==='news'?(img?imageMarkup(img,'news-visual',href):newsCategoryArt(x)):''}</article>");
 const helper="function newsCategoryArt(x){const c=String(x.kind||'').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();const theme=/jeunesse|enfan|ecole|scolaire/.test(c)?'school':/environnement|nature|ecologie/.test(c)?'leaf':/dechet/.test(c)?'trash':/eau/.test(c)?'water':/demarche|administratif/.test(c)?'file':/mairie|municipal|conseil/.test(c)?'landmark':/travaux|voirie|circulation/.test(c)?'road':/association|sport/.test(c)?'users':/culture|patrimoine/.test(c)?'book':/sante|solidarite|social/.test(c)?'heart':/evenement|fete|agenda/.test(c)?'calendar':/securite|alerte/.test(c)?'shield':'news';return `<div class=\"news-visual news-category-art\" aria-hidden=\"true\">${serviceArt('',theme)}</div>`}\n";
 s=s.slice(0,start)+helper+entry+s.slice(end);
 const css=".entry.content-preview.news-card{grid-template-columns:minmax(0,1fr) minmax(0,28%);align-items:stretch}.entry.content-preview.news-card .news-copy{grid-column:1;grid-row:1}.entry.content-preview.news-card .news-visual{grid-column:2;grid-row:1;border-right:0;border-left:2px solid #6f96ad;border-bottom:0}.entry.content-preview.news-card .news-category-art{position:relative;background:#225780;min-height:145px}.news-category-art>.service-illustration{position:absolute;inset:0;width:100%;height:100%;aspect-ratio:auto;overflow:hidden}.news-category-art>.service-illustration>.service-symbol{top:12%;height:68%}@media(max-width:680px){.entry.content-preview.news-card{grid-template-columns:minmax(0,1fr) minmax(0,32%)}.entry.content-preview.news-card .news-category-art{min-height:100px}}@media(max-width:380px){.entry.content-preview.news-card{grid-template-columns:1fr}.entry.content-preview.news-card .news-visual{grid-column:1;grid-row:2;border-left:0;border-top:2px solid #6f96ad}.entry.content-preview.news-card .news-category-art{min-height:110px}}";
 const pos=s.lastIndexOf('</head>');if(pos<0)throw Error('Missing head');
 return s.slice(0,pos)+'<style id="srm-news-v24">'+css+'</style>'+s.slice(pos);
}


// V2.5 — cadre oblique des illustrations d’actualité.
function angleNews(s){
 if(!s.includes('id="srm-news-v24"')||s.includes('id="srm-news-v25"'))throw Error('Unexpected public version');
 const css=`.entry.content-preview.news-card{--news-angle:clamp(22px,3vw,40px);--news-edge:#6f96ad}.entry.content-preview.news-card .news-visual{position:relative;box-sizing:border-box;border:0;padding-left:var(--news-angle);clip-path:polygon(var(--news-angle) 0,100% 0,100% 100%,0 100%)}.entry.content-preview.news-card .news-visual::after{content:"";position:absolute;inset:0 auto 0 0;width:calc(var(--news-angle) + 2px);background:var(--news-edge);clip-path:polygon(var(--news-angle) 0,100% 0,2px 100%,0 100%);pointer-events:none;z-index:2}.entry.content-preview.news-card .news-category-art{padding-left:0}.news-category-art>.service-illustration>.service-symbol{left:calc(var(--news-angle) / 2);width:calc(100% - var(--news-angle) / 2)}@media(max-width:680px){.entry.content-preview.news-card{--news-angle:18px}}@media(max-width:380px){.entry.content-preview.news-card .news-visual{clip-path:none;padding-left:0;border-top:2px solid #6f96ad}.entry.content-preview.news-card .news-visual::after{display:none}.news-category-art>.service-illustration>.service-symbol{left:0;width:100%}}`;
 const pos=s.lastIndexOf('</head>');if(pos<0)throw Error('Missing head');
 return s.slice(0,pos)+'<style id="srm-news-v25">'+css+'</style>'+s.slice(pos);
}

// V2.6 — couverture des bandeaux par les photos importées, centrage et recadrage CSS.
function coverNews(s){
 if(!s.includes('id="srm-news-v25"')||s.includes('id="srm-news-v26"'))throw Error('Unexpected public version');
 const css=`.entry.content-preview.news-card figure.news-visual{padding:0;min-height:145px}.entry.content-preview.news-card figure.news-visual>a{position:absolute;inset:0;display:block;width:100%;height:100%;min-height:0}.entry.content-preview.news-card figure.news-visual img{display:block;width:100%;height:100%;min-height:0;max-height:none;object-fit:cover;object-position:50% 50%}.entry.content-preview.news-card figure.news-visual figcaption{position:absolute;z-index:1;bottom:0;left:0;right:0;margin:0;padding:5px 8px 5px 16px;background:rgba(20,45,70,.76);color:white;line-height:1.3;pointer-events:none}@media(max-width:680px){.entry.content-preview.news-card figure.news-visual{min-height:110px}}@media(max-width:380px){.entry.content-preview.news-card figure.news-visual{min-height:0;aspect-ratio:16/9}}`;
 const pos=s.lastIndexOf('</head>');if(pos<0)throw Error('Missing head');
 return s.slice(0,pos)+'<style id="srm-news-v26">'+css+'</style>'+s.slice(pos);
}

// V2.7 — cadrage par image, conservé dans les métadonnées.
function cropPublic(s){
 if(!s.includes('id="srm-news-v26"')||s.includes('id="srm-news-v27"'))throw Error('Unexpected public version');
 const old='const image=`<img loading="lazy" decoding="async" src="${E(url)}" alt="${E(a.alt||\'\')}">`';
 const next='const crop=v=>typeof v==="number"&&Number.isFinite(v)?Math.max(0,Math.min(100,Math.round(v))):50;const image=`<img loading="lazy" decoding="async" src="${E(url)}" alt="${E(a.alt||\'\')}"${cls==="news-visual"?` style="--crop-x:${crop(a.cropX)}%;--crop-y:${crop(a.cropY)}%"`:""}>`';
 if(!s.includes(old))throw Error('Missing image marker');
 s=s.replace(old,next);
 const css='.entry.content-preview.news-card figure.news-visual img{object-position:var(--crop-x,50%) var(--crop-y,50%)}';
 return s.replace('</head>','<style id="srm-news-v27">'+css+'</style></head>');
}

// V2.9 — agenda, annuaire, zoom et export des actualités datées.
function extendPublic(s){
 if(!s.includes('id="srm-news-v27"')||s.includes('id="srm-news-v29"'))throw Error('Unexpected public version');
 const replace=(a,b)=>{if(!s.includes(a))throw Error('Missing marker '+a);s=s.replace(a,b)};
 replace("function newsCategoryArt(x)","function newsCategoryArt(x,k='news')");
 replace("'shield':'news';return `<div class=\"news-visual news-category-art\"","'shield':k==='events'?'calendar':k==='assos'?'users':'news';return `<div class=\"news-visual news-category-art\"");
 replace("const href=contentRoute(k,x),img=leadImage(x);return","const href=contentRoute(k,x),img=leadImage(x),banner=['news','events','assos'].includes(k);return");
 replace("${k==='news'?' news-illustrated news-card':img?' news-illustrated':''}","${banner?' news-illustrated news-card'+(k==='assos'?' directory-banner':''):img?' news-illustrated':''}");
 replace("${k==='news'?'':imageMarkup(img,'news-visual',href)}","${banner?'':imageMarkup(img,'news-visual',href)}");
 replace("${k==='news'?(img?imageMarkup(img,'news-visual',href):newsCategoryArt(x)):''}","${banner?(img?imageMarkup({...img,cropMode:img.cropMode||(k==='assos'?'contain':'cover')},'news-visual',href):newsCategoryArt(x,k)):''}");
 const calendarOld="${k==='events'&&x.date?";
 if(s.split(calendarOld).length!==3)throw Error('Unexpected calendar markers');
 s=s.replaceAll(calendarOld,"${['news','events'].includes(k)&&x.date&&dt(x.date)?").replaceAll('data-event-export="${E(x.id)}"','data-event-kind="${E(k)}" data-event-export="${E(x.id)}"');
 replace("const x=published('events').find(x=>x.id===b.dataset.eventExport);if(x)downloadPublicFile('evenement-'+x.id+'.ics',eventIcs([x]),'text/calendar;charset=utf-8')","const k=b.dataset.eventKind==='news'?'news':'events',x=published(k).find(x=>x.id===b.dataset.eventExport);if(x&&x.date){const item=k==='news'?{...x,id:'news-'+x.id,allDay:!x.date.includes('T')}:x;downloadPublicFile((k==='news'?'actualite-':'evenement-')+x.id+'.ics',eventIcs([item]),'text/calendar;charset=utf-8')}");
 replace("const image=`<img loading=\"lazy\" decoding=\"async\" src=\"${E(url)}\" alt=\"${E(a.alt||'')}\"${cls===\"news-visual\"?` style=\"--crop-x:${crop(a.cropX)}%;--crop-y:${crop(a.cropY)}%\"`:\"\"}>`","const z=typeof a.cropZoom==='number'&&Number.isFinite(a.cropZoom)?Math.max(100,Math.min(300,Math.round(a.cropZoom))):100,px=crop(a.cropX),py=crop(a.cropY),fit=a.cropMode==='contain'?'contain':'cover';const image=`<img loading=\"lazy\" decoding=\"async\" src=\"${E(url)}\" alt=\"${E(a.alt||'')}\"${cls===\"news-visual\"?` style=\"--crop-x:${px}%;--crop-y:${py}%;--crop-size:${z}%;--crop-left:${(100-z)*px/100}%;--crop-top:${(100-z)*py/100}%\"`:\"\"}>`");
 replace('<figure class="${E(cls)}">${linked?','<figure class="${E(cls)}${cls==="news-visual"&&fit==="contain"?" logo-contain":""}">${linked?');
 const css=`.entry.content-preview.news-card figure.news-visual:not(.logo-contain)>a>img{position:absolute;width:var(--crop-size,100%);height:var(--crop-size,100%);left:var(--crop-left,0%);top:var(--crop-top,0%);max-width:none;max-height:none;object-fit:cover;object-position:var(--crop-x,50%) var(--crop-y,50%)}.entry.content-preview.news-card figure.news-visual.logo-contain{background:white}.entry.content-preview.news-card figure.news-visual.logo-contain>a{box-sizing:border-box;padding:12px 12px 12px calc(var(--news-angle) + 10px)}.entry.content-preview.news-card figure.news-visual.logo-contain img{width:100%;height:100%;object-fit:contain;object-position:center;max-height:none}.entry.content-preview.news-card figure.news-visual.logo-contain:has(figcaption)>a{padding-bottom:35px}@media(max-width:380px){.entry.content-preview.news-card figure.news-visual.logo-contain>a{padding-left:12px}}`;
 return s.replace('</head>','<style id="srm-news-v29">'+css+'</style></head>');
}

// V2.10 — actualités liées à l’agenda sans duplication de données.
function agendaPublic(s){
 if(!s.includes('id="srm-news-v29"')||s.includes('function agendaNews('))throw Error('Unexpected public version');
 const replace=(a,b)=>{if(!s.includes(a))throw Error('Missing marker '+a);s=s.replace(a,b)};
 replace("const published=k=>db[k].filter(x=>x.published).sort(","function agendaNews(items){return items.filter(x=>x.published&&x.showInAgenda===true&&/^\\d{4}-\\d{2}-\\d{2}$/.test(x.date||'')).map(x=>({...x,id:'news-'+x.id,agendaNewsId:x.id,allDay:true,end:''}))}\nconst published=k=>(k==='events'?[...db.events,...agendaNews(db.news)]:db[k]).filter(x=>x.published).sort(");
 replace("function contentRoute(k,x){return '#/'","function contentRoute(k,x){if(k==='events'&&x.agendaNewsId)return '#/actualite?id='+encodeURIComponent(x.agendaNewsId);return '#/'");
 replace("if(p==='evenement')return contentDetail('events',q);","if(p==='evenement'){const x=published('events').find(a=>a.id===q.get('id'));if(x?.agendaNewsId)return contentDetail('news',new URLSearchParams({id:x.agendaNewsId}));return contentDetail('events',q);}");
 replace("for(const k of Object.keys(collections))for(const x of published(k))items.push(","for(const k of Object.keys(collections))for(const x of published(k).filter(x=>!x.agendaNewsId))items.push(");
 return s;
}

// V2.11 — export calendrier réservé aux contenus effectivement inscrits à l’agenda.
function restrictCalendar(s){
 if(!s.includes('function agendaNews(')||s.includes('function canExportCalendar('))throw Error('Unexpected public version');
 const old="['news','events'].includes(k)&&x.date&&dt(x.date)";
 if(s.split(old).length!==3)throw Error('Missing button conditions');
 s=s.replaceAll(old,'canExportCalendar(k,x)');
 s=s.replace('function agendaNews(items)',"function canExportCalendar(k,x){return !!(x?.published&&x.date&&dt(x.date)&&(k==='events'||k==='news'&&x.showInAgenda===true))}\nfunction agendaNews(items)");
 const marker="if(x&&x.date){const item=k==='news'?";
 if(!s.includes(marker))throw Error('Missing export guard');
 return s.replace(marker,"if(canExportCalendar(k,x)){const item=k==='news'?");
}

// V3.0 — recherche dans les extraits PDF explicitement approuvés.
function pdfPublicPatch(s){
 if(!s.includes('function canExportCalendar(')||s.includes('function indexedPdfText('))throw Error('Unexpected public version');
 const a="function score(query,fields)";if(!s.includes(a))throw Error('Missing search marker');
 s=s.replace(a,"function indexedPdfText(x){return (x?.attachments||[]).filter(a=>a.pdfAnalysis?.index===true).map(a=>a.pdfAnalysis.text||'').join(' ')}\n"+a);
 s=s.replaceAll("[x.kind,x.body,x.place,x.phone].join(' ')","[x.kind,x.body,x.place,x.phone,indexedPdfText(x)].join(' ')").replaceAll("[x.body,x.place,x.kind,x.phone].join(' ')","[x.body,x.place,x.kind,x.phone,indexedPdfText(x)].join(' ')");
 if(!s.includes("x.body+(x.id==='horaires'"))throw Error('Missing page search');
 return s.replace("x.body+(x.id==='horaires'","x.body+' '+indexedPdfText(db.pages[x.id])+(x.id==='horaires'");
}

// V3.3 — formulaires contextualisés et horaires facultatifs dans l’annuaire.
function contextualPublic(s){
 if(s.includes('function directoryHours(')||!s.includes('function indexedPdfText('))throw Error('Unexpected public version');
 const old="function directoryContact(x)";if(!s.includes(old))throw Error('Missing directory contact');
 s=s.replace(old,"function directoryHours(x){return x.hours?`<section class=\"directory-hours\"><h3>Horaires d’ouverture</h3>${prose(x.hours,3)}</section>`:''}\n"+old);
 const marker="${directoryContact(x)}<button type=\"button\" class=\"btn secondary\" data-vcard=";
 if(!s.includes(marker))throw Error('Missing detail marker');
 s=s.replace(marker,"${directoryContact(x)}${directoryHours(x)}<button type=\"button\" class=\"btn secondary\" data-vcard=");
 s=s.replace("</head>",'<style>.directory-hours{margin:18px 0}.directory-hours h3{margin-bottom:5px}</style></head>');
 return s;
}

// Version simplifiée du blason de Celbusro (Wikimedia Commons, CC BY-SA 3.0), adaptée aux petits écrans.
// Le blasonnement officiel (commune et département de la Loire) est conservé.
function simplifyCrest(html){const pattern=/(<span class="crest"><img src=")data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+(")/;if(!pattern.test(html)||!html.includes(' · dessin inchangé.'))throw Error('Marqueurs du blason manquants');return html.replace(pattern,(_,a,b)=>a+"data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20120%20132%22%20width%3D%22120%22%20height%3D%22132%22%3E%3Ctitle%3ESaint-Romain-la-Motte%2C%20blason%20simplifi%C3%A9%3C%2Ftitle%3E%3Cdefs%3E%3CclipPath%20id%3D%22shield%22%3E%3Cpath%20d%3D%22M3%203H117V53C117%2092%2090%20116%2060%20129C30%20116%203%2092%203%2053Z%22%2F%3E%3C%2FclipPath%3E%3C%2Fdefs%3E%3Cg%20clip-path%3D%22url(%23shield)%22%3E%3Cpath%20fill%3D%22%23fff%22%20d%3D%22M0%200H120V132H0Z%22%2F%3E%3Cpath%20fill%3D%22%23418c35%22%20stroke%3D%22%23204a25%22%20stroke-width%3D%222%22%20stroke-linejoin%3D%22round%22%20d%3D%22M0%200H60L21%20104L0%2083ZM120%200H60L99%20104L120%2083Z%22%2F%3E%3Cpath%20fill%3D%22%23418c35%22%20stroke%3D%22%23204a25%22%20stroke-width%3D%222%22%20d%3D%22M12%20108Q29%20104%2042%2091Q45%2088%2051%2088H69Q75%2088%2078%2091Q91%20104%20108%20108L60%20133Z%22%2F%3E%3Cg%20fill%3D%22%23f5cb3a%22%20stroke%3D%22%23735518%22%20stroke-width%3D%221%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M26%2056L16%2017L21%2015L30%2053L32%2010L37%2010L33%2053L44%2020L48%2022L37%2057L39%2066L33%2070L29%2062L24%2068L20%2065Z%22%2F%3E%3Cpath%20d%3D%22M17%2033Q6%2028%209%2019Q19%2022%2017%2033ZM20%2044Q8%2040%2011%2031Q22%2034%2020%2044ZM25%2029Q15%2025%2019%2017Q28%2020%2025%2029ZM30%2022Q23%2014%2029%208Q36%2014%2030%2022ZM34%2032Q39%2020%2044%2026Q44%2034%2034%2032ZM39%2042Q43%2030%2050%2032Q50%2040%2039%2042ZM32%2040Q24%2035%2025%2028Q35%2031%2032%2040Z%22%2F%3E%3Cpath%20fill%3D%22%23735518%22%20stroke%3D%22none%22%20d%3D%22M20%2050L39%2047L40%2052L22%2055Z%22%2F%3E%3C%2Fg%3E%3Cg%20stroke%3D%22%23f5cb3a%22%20stroke-width%3D%224%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%20fill%3D%22none%22%3E%3Cpath%20d%3D%22M92%2066Q85%2057%2090%2044Q99%2026%2088%2015M90%2044Q77%2034%2075%2024M91%2039Q105%2028%20108%2020M92%2064L85%2070M92%2064L100%2069%22%2F%3E%3C%2Fg%3E%3Cg%20fill%3D%22%23f5cb3a%22%20stroke%3D%22%23735518%22%20stroke-width%3D%221%22%3E%3Cpath%20d%3D%22M89%2023L80%2018L83%2011L87%2014L91%206L96%2015L103%2012L103%2020L96%2025L91%2030Z%22%2F%3E%3Cpath%20d%3D%22M82%2034L72%2030L72%2022L78%2025L79%2017L84%2025L90%2024L90%2030Z%22%2F%3E%3Cpath%20d%3D%22M98%2037L100%2028L106%2030L112%2024L113%2033L108%2038L102%2041Z%22%2F%3E%3Ccircle%20cx%3D%2299%22%20cy%3D%2244%22%20r%3D%225%22%2F%3E%3Ccircle%20cx%3D%22109%22%20cy%3D%2244%22%20r%3D%225%22%2F%3E%3Ccircle%20cx%3D%2294%22%20cy%3D%2253%22%20r%3D%225%22%2F%3E%3Ccircle%20cx%3D%22104%22%20cy%3D%2253%22%20r%3D%225%22%2F%3E%3Ccircle%20cx%3D%2299%22%20cy%3D%2262%22%20r%3D%225%22%2F%3E%3C%2Fg%3E%3Cpath%20fill%3D%22%23202522%22%20d%3D%22M47%2088L50%2064L45%2060V49H51V55H56V49H64V55H69V49H75V60L70%2064L73%2088Z%22%2F%3E%3Cpath%20fill%3D%22%23fff%22%20d%3D%22M57%2069A3%203%200%200%201%2063%2069V77H57ZM56%2088V83A4%204%200%200%201%2064%2083V88Z%22%2F%3E%3C%2Fg%3E%3Cpath%20d%3D%22M3%203H117V53C117%2092%2090%20116%2060%20129C30%20116%203%2092%203%2053Z%22%20fill%3D%22none%22%20stroke%3D%22%23204a25%22%20stroke-width%3D%223%22%20stroke-linejoin%3D%22round%22%2F%3E%3C%2Fsvg%3E"+b).replace(' · dessin inchangé.',' · adaptation vectorielle simplifiée pour le site (CC BY-SA 3.0).')}

function pageBannerPatch(s){
 const old="${photoGallery(p)}${data.body?prose(data.body):empty('file','Rubrique à compléter','Aucun contenu ajouté.')}${pageFilesMarkup(data.attachments)}";
 const next="${pageBanner(data)}${photoGallery(p)}${data.body?prose(data.body):empty('file','Rubrique à compléter','Aucun contenu ajouté.')}${pageFilesMarkup(pageGalleryFiles(data))}";
 if(s.split(old).length!==2)throw Error('Marqueur galerie absent');
 s=s.replace(old,()=>next);
 const marker='function pageFilesMarkup(list)';
 if(s.split(marker).length!==2)throw Error('Marqueur pièces jointes absent');
 s=s.replace(marker,"function pageLead(data){return (data.attachments||[]).find(x=>x.type==='image'&&attachmentUrl(x))||null}\nfunction pageBanner(data){return imageMarkup(pageLead(data),'article-cover page-banner')}\nfunction pageGalleryFiles(data){const cover=pageLead(data);return (data.attachments||[]).filter(x=>x!==cover)}\n"+marker);
 return s.replace('</head>','<style id="srm-page-banner-v311">.page-banner{margin-top:0}.page-banner img{max-height:340px;object-fit:contain} @media(max-width:680px){.page-banner img{max-height:250px}}</style></head>');
}
