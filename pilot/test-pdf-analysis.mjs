// Recette logique : moteurs PDF.js et Tesseract simulés, sans navigateur.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('./gestion.html',import.meta.url),'utf8');
const source=html.split('\n').filter(l=>/^(const PDF_PAGE_CAP|const OCR_PAGE_CAP|function pdf(Clean|Date|Category|TitleWithSubject|Suggestions)\(|async function extractPdf\()/.test(l)).join('\n');
const tests=async()=>{
let pages,attempts,terminated,destroyed,failOcr;
const native='Délibération municipale : texte natif conservé.';
const recognized='Délibération municipale : texte français reconnu.';
const pdfEngine=async()=>({getDocument:()=>({promise:Promise.resolve({numPages:pages.length,getMetadata:async()=>({info:{}}),getPage:async n=>({getTextContent:async()=>({items:[{str:pages[n-1].native||'',hasEOL:true}]}),cleanup(){},n})}),destroy:async()=>{destroyed++}})});
const startOcr=async()=>{if(failOcr)throw Error('OCR indisponible');return {terminate:async()=>{terminated++}}};
const recognizePage=async p=>{attempts++;return {text:pages[p.n-1].ocr||'',confidence:pages[p.n-1].confidence??95}};
const setTimeout=()=>1,clearTimeout=()=>{};
/* SOURCE */
const cases=[
['textuel',[{native}],false,a=>a.status==='ready'&&a.text===native&&attempts===0&&a.ocrPages===0],
['scan',[{ocr:recognized}],false,a=>a.status==='ready'&&a.text===recognized&&a.ocrPages===1&&terminated===1],
['mixte',[{native},{ocr:recognized}],false,a=>a.status==='ready'&&a.text===native+'\n\n'+recognized&&attempts===1],
['confiance faible',[{ocr:recognized,confidence:65}],false,a=>a.status==='partial'&&a.ocrLow===1],
['9 pages scannées',Array.from({length:9},()=>({ocr:recognized})),false,a=>a.status==='partial'&&a.ocrPages===8&&a.blank===1&&attempts===8],
['OCR indisponible',[{native},{ocr:recognized}],true,a=>a.status==='partial'&&a.text===native&&a.blank===1],
['41 pages textuelles',Array.from({length:41},()=>({native})),false,a=>a.status==='partial'&&a.processed===40],
['texte > 16000',[{native:'a'.repeat(17000)}],false,a=>a.status==='partial'&&a.text.length===16000],
['métadonnées et indexation',[{native:'Délibération municipale\nObjet : Budget communal'}],false,a=>a.category==='Délibérations'&&a.date==='2026-12-02'&&a.index===false&&a.title.includes('Budget communal')]
];
const results=[];
for(const [name,p,fail,check] of cases){pages=p;attempts=terminated=destroyed=0;failOcr=fail;const a=await extractPdf(new ArrayBuffer(0),'deliberation_2026-12-02.pdf',()=>{});results.push({name,pass:check(a)&&destroyed===1});}
for(const [input,expected] of [['PV_2026-12-02_final.pdf','2026-12-02'],['PV_02_12_2026.pdf','2026-12-02'],['PV_2026_12_02.pdf','2026-12-02'],['PV_2026-02-31.pdf','']])results.push({name:'date '+input,pass:pdfDate(input)===expected});
return results;
};
const run=new Function('return ('+tests.toString().replace('/* SOURCE */',()=>source)+')()');
const results=await run();
for(const result of results)console.log(result.pass?'OK':'ÉCHEC',result.name);
assert.ok(results.every(r=>r.pass),'Échec de la recette logique');
