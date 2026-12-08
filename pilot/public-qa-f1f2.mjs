/** F1/F2 — appliquer au module public déjà modulaire, après E7.3. */
export function patchPublicF1F2(html) {
 const mark="// F1-F2: liens locaux et références dédoublonnées";
 if(html.includes(mark))return html;
 const replace=(old,next)=>{if(html.split(old).length!==2)throw Error("Ancre F1-F2 absente ou ambiguë : "+old.slice(0,100));html=html.replace(old,()=>next)};
 const start=html.indexOf("function referenceGallery(p){"),end=html.indexOf("\nconst castleIllustrations=",start);
 if(start<0||end<0||html.indexOf("function referenceGallery(p){",start+1)>=0)throw Error("Ancre références");
 html=html.slice(0,start)+String.raw`// F1-F2: liens locaux et références dédoublonnées
function pageReferenceKey(value){
 try{const u=new URL(String(value||''),location.origin);if(u.hostname==='www.st-romain-la-motte.fr')u.hostname='st-romain-la-motte.fr';return u.href.replace(/\/$/,'')}catch{return String(value||'')}
}
function pageLocalDocument(doc){return (doc?.attachments||[]).filter(a=>a.type==='pdf'&&attachmentUrl(a).startsWith('/media/')).map(a=>({id:a.id,url:attachmentUrl(a),label:a.caption||doc.title}));}
function pageReferenceEntries(p,data){
 const used=new Set((data.blocks||[]).filter(b=>b.type==='link').map(b=>pageReferenceKey(b.url)));
 const attached=new Set((data.attachments||[]).map(a=>a.id));
 const entries=[];
 for(const [label,source] of heritageReferences[p]||[]){
  let url=source;
  if(/^https:\/\/api\.neopse\.com\/rest\/site\/files\/download\//.test(url)){
   const doc=published('docs').find(d=>pageReferenceKey(d.url)===pageReferenceKey(url));
   const local=pageLocalDocument(doc);
   if(local.length){if(local.every(a=>attached.has(a.id)))continue;url=local[0].url}
  }
  if(p==='horaires'&&pageReferenceKey(source)===pageReferenceKey(data.url)&&data.body)continue;
  if(p==='vie-locale'&&pageReferenceKey(source)===pageReferenceKey(data.url)&&attached.has('af93c5fd-1981-475e-99b0-1ff82bcc57c0'))continue;
  const key=pageReferenceKey(url);
  if(!used.has(key)){entries.push([label,url]);used.add(key)}
 }
 return entries;
}
function referenceGallery(p,data){const a=pageReferenceEntries(p,data);return a.length?'<section class="history-links"><h2>Sources, documents et informations complémentaires</h2>'+a.map(([t,u])=>'<a href="'+E(u)+'" target="_blank" rel="noopener noreferrer">'+E(t)+' ↗</a>').join('')+'</section>':''}
function pageSourceFooter(p,data){
 if(directDoc(safeUrl(data.url)))return '';
 const key=pageReferenceKey(data.url);
 if((data.blocks||[]).some(b=>b.type==='link'&&pageReferenceKey(b.url)===key)||pageReferenceEntries(p,data).some(([,u])=>pageReferenceKey(u)===key))return '';
 if(['curieux','curieux-anciens'].includes(p)&&bulletinArchiveGallery(p))return '';
 if(['demarches','professionnels','urbanisme'].includes(p)&&data.body&&/^https?:\/\/(?:www\.)?st-romain-la-motte\.fr\//i.test(data.url||''))return '';
 return sourceFooter(data,'pages');
}
`+html.slice(end);
 const a=html.indexOf("const directByPage={acces:['d11'],conseil:['delegations-2026','commissions-2026']}"),b=html.indexOf("\n\nif(p!=='horaires')",a);
 if(a<0||b<0)throw Error("Ancre documents officiels");
 html=html.slice(0,a)+String.raw`const directByPage={acces:['d11'],conseil:['delegations-2026','commissions-2026']};if(directByPage[p]){
 const attached=new Set((data.attachments||[]).map(a=>a.id));
 const docs=published('docs').filter(x=>directByPage[p].includes(x.id));
 const items=docs.flatMap(x=>{const local=pageLocalDocument(x);if(local.length)return local.filter(a=>!attached.has(a.id));const u=safeFile(x.fileData)||safeUrl(x.url);return u&&(safeFile(x.fileData)||directDoc(u))?[{url:u,label:x.title}]:[]});
 if(items.length)actions+='<section class="side-card"><h2>Fichiers officiels</h2>'+items.map(x=>'<p><a href="'+E(x.url)+'" target="_blank" rel="noopener noreferrer">'+icon('file')+' '+E(x.label)+' →</a></p>').join('')+'</section>';
}`+html.slice(b);
 replace('${referenceGallery(p)}${directDoc(safeUrl(data.url))?\'\':sourceFooter(data,"pages")}', '${referenceGallery(p,data)}${pageSourceFooter(p,data)}');
 return html;
}
