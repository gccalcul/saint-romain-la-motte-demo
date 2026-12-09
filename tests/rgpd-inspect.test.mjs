import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rgpdInspectPayload} from '../pilot/worker.mjs';
const cases=[
  [
    "IBAN valide",
    {
      "body": "IBAN FR76 3000 6000 0112 3456 7890 189"
    },
    "iban_fr_checksum"
  ],
  [
    "IBAN invalide",
    {
      "body": "FR00 3000 6000 0112 3456 7890 189"
    },
    null
  ],
  [
    "NIR synthétique",
    {
      "body": "1 99 99 99 999 999 95"
    },
    "nir_checksum"
  ],
  [
    "courriel",
    {
      "body": "contact@example.invalid"
    },
    "email"
  ],
  [
    "téléphone",
    {
      "body": "Téléphone : 01 00 00 00 00"
    },
    "phone_fr"
  ],
  [
    "date ordinaire",
    {
      "body": "Réunion le 12/01/2027"
    },
    null
  ],
  [
    "date naissance",
    {
      "body": "Née le 12/01/2000"
    },
    "birth_context"
  ],
  [
    "PDF sans OCR",
    {
      "attachments": [
        {
          "type": "pdf"
        }
      ]
    },
    null,
    "incomplete"
  ],
  [
    "image",
    {
      "attachments": [
        {
          "type": "image"
        }
      ]
    },
    null,
    "incomplete"
  ],
  [
    "PDF partiel",
    {
      "attachments": [
        {
          "type": "pdf",
          "pdfAnalysis": {
            "text": "test",
            "pages": 5,
            "processed": 2,
            "status": "partial"
          }
        }
      ]
    },
    null,
    "incomplete"
  ],
  [
    "PDF avec contact",
    {
      "attachments": [
        {
          "type": "pdf",
          "pdfAnalysis": {
            "text": "contact@example.invalid",
            "pages": 1,
            "processed": 1,
            "status": "ready"
          }
        }
      ]
    },
    "email",
    "review"
  ],
  [
    "champ bloc",
    {
      "blocks": [
        {
          "type": "text",
          "text": "adresse personnelle : exemple"
        }
      ]
    },
    "home_context"
  ],
  [
    "texte normal",
    {
      "body": "Conseil municipal, vote du budget."
    },
    null,
    "no_text_alert"
  ],
  [
    "sans valeur brute",
    {
      "body": "contact@example.invalid"
    },
    "email",
    "review"
  ]
];
for(const [name,p,expected,status] of cases)test(name,()=>{const r=rgpdInspectPayload(p);if(expected)assert.ok(r.findings.some(x=>x.type===expected));else assert.equal(r.findings.length,0);if(status)assert.equal(r.status,status);assert.ok(!JSON.stringify(r).includes('contact@example.invalid'));});
test('limite',()=>assert.equal(rgpdInspectPayload({body:'x'.repeat(250001)}).status,'incomplete'));

test('Long OCR runs cannot make the email detector scan quadratically',()=>{
 const started=performance.now();
 for(const [body,count] of [
  ['x'.repeat(250001),0],
  ['x'.repeat(249950)+'@invalide',0],
  ['x'.repeat(249940)+' contact@example.invalid',1],
  ['Contact : alice+mairie@example.invalid, bob@example.invalid',2],
  ['mailto:contact@example.invalid',1],
  ['x'.repeat(249940)+'@example.invalid',1],
  ['x@'+'a.'.repeat(124970)+'invalid',1]
 ]){
  const report=rgpdInspectPayload({body});
  assert.equal(report.findings.find(x=>x.type==='email')?.count||0,count);
 }
 assert.ok(performance.now()-started<2500,'Email scanning exceeded the conservative CPU budget');
});
