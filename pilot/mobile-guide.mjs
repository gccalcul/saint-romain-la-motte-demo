// V3.16.4 — mobile-only compact guide, shared by public build and management HTML.
export function mobileGuideV3164(html){
 const marker='if(s.demo)showDemo(s,title);else navigate(s,title,view)}';
 const css=`<style id="srm-guide-v3164-mobile">
@media(max-width:600px){
 #srm-guide[open].guide-mobile-step:not(.guide-demo){inset:auto 8px max(8px,env(safe-area-inset-bottom)) 8px;margin:0;width:auto;max-height:42dvh;padding:9px 10px;overflow:auto}
 #srm-guide[open].guide-mobile-step.guide-demo{inset:8px;margin:auto;width:calc(100vw - 16px);height:94dvh;max-height:calc(100dvh - 16px);padding:9px 10px;gap:3px}
 #srm-guide.guide-mobile-step h2{font-size:1.04rem;line-height:1.2;margin:3px 0}
 #srm-guide.guide-mobile-step .guide-note{font-size:.77rem}
 #srm-guide.guide-mobile-step .guide-bar{gap:4px}
 #srm-guide.guide-mobile-step progress{display:block;height:4px;flex:none;margin:2px 0}
 #srm-guide.guide-mobile-step .guide-description{font-size:.9rem;line-height:1.35;margin:5px 0;max-height:4.1em;overflow:auto;flex:none}
 #srm-guide.guide-mobile-step .guide-actions{margin-top:5px;gap:5px;flex:none}
 #srm-guide.guide-mobile-step .guide-actions button{flex:1 1 auto;min-height:40px;padding:5px 8px}
 #srm-guide.guide-mobile-step .guide-bar button{min-height:36px;padding:4px 8px}
 #srm-guide.guide-mobile-step .guide-mobile-details{border:1px solid #d5dfd3;border-radius:6px;padding:0 7px;margin:2px 0;flex:none}
 #srm-guide.guide-mobile-step .guide-mobile-details summary{cursor:pointer;min-height:32px;display:list-item;padding:6px 0;font-size:.84rem;font-weight:650;box-sizing:border-box}
 #srm-guide.guide-mobile-step .guide-mobile-details summary:focus-visible{outline:2px solid #ad6a31}
 #srm-guide.guide-mobile-step .guide-mobile-details .guide-chapter{margin:4px 0;flex-wrap:wrap}
 #srm-guide.guide-mobile-step .guide-mobile-details .guide-chapter select{min-width:0;width:100%;flex:1 1 100%}
 #srm-guide.guide-mobile-step .guide-mobile-details .guide-example{font-size:.86rem}
 #srm-guide.guide-mobile-step .guide-mobile-extra{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
 #srm-guide.guide-mobile-step .guide-demo-status{margin:2px 0;font-size:.72rem;line-height:1.3}
 #srm-guide.guide-mobile-step .guide-demo-host{flex:1 1 0;min-height:120px;margin:3px 0 0;padding:3px;overflow:auto}
 #srm-guide.guide-mobile-step:not(.guide-demo) .guide-actions{position:sticky;bottom:0;background:#fffdf6;padding-top:3px}
 #srm-guide[open].guide-welcome{max-height:76dvh;padding:12px}
 #srm-guide.guide-welcome h2{font-size:1.1rem;margin:4px 0}
 #srm-guide.guide-welcome p{font-size:.9rem;margin:5px 0}
 #srm-guide.guide-welcome .guide-actions{margin-top:6px}
}
</style>`;
 const js=`
// Mobile guide: move existing controls, never clone or remove their handlers.
const mobileGuideMedia=matchMedia('(max-width:600px)');
let mobileGuideRestore=[];
function compactMobileGuide(){
 const existing=dialog.querySelector(':scope > .guide-mobile-details');
 if(!mobileGuideMedia.matches){
  if(existing){for(const [anchor,element] of mobileGuideRestore){if(anchor.isConnected)anchor.replaceWith(element)}existing.remove();dialog.classList.remove('guide-mobile-step')}
  mobileGuideRestore=[];positionSpot();return;
 }
 if(existing||!dialog.querySelector(':scope > progress'))return;
 const chapter=dialog.querySelector(':scope > .guide-chapter'),page=dialog.querySelector(':scope > .guide-page-title'),example=dialog.querySelector(':scope > .guide-example'),nav=dialog.querySelector(':scope > .guide-actions');
 if(!chapter||!page||!example||!nav)return;
 const items=[...nav.children];
 const details=node('details',null,'guide-mobile-details'),summary=node('summary','Exemple, étapes et options'),extra=node('div',null,'guide-mobile-extra');
 details.append(summary);nav.before(details);mobileGuideRestore=[];
 const move=(element,parent)=>{if(!element)return;const anchor=document.createComment('mobile-guide');element.before(anchor);parent.append(element);mobileGuideRestore.push([anchor,element])};
 for(const element of [chapter,page,example])move(element,details);
 details.append(extra);move(items[1],extra);move(items[3],extra);
 dialog.classList.add('guide-mobile-step');
 details.addEventListener('toggle',()=>positionSpot());positionSpot();
}
mobileGuideMedia.addEventListener('change',compactMobileGuide);
`;
 if(html.includes('id="srm-guide-v3164-mobile"'))return html;
 if(html.split(marker).length!==2||!html.includes('</head>'))throw Error('Marqueurs du guide mobile introuvables');
 return html.replace('</head>',css+'</head>').replace(marker,'if(s.demo)showDemo(s,title);else navigate(s,title,view);compactMobileGuide()}'+js);
}
