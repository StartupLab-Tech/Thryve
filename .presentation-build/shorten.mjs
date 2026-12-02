import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
process.env.RUNTIME_NODE_MODULES=`${rt}/node/node_modules`;
const root='C:/Users/Rovick/Desktop/Thryve';const dir=`${root}/.presentation-build/high-level`;await fs.mkdir(dir,{recursive:true});
const {FontLibrary}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/node_modules/skia-canvas/lib/index.mjs`).href);
FontLibrary.use('DM Sans','C:/Users/Rovick/Downloads/brand/brand/_src/DMSans.ttf');FontLibrary.use('Inter',`${root}/.presentation-build/thryve-redesign/fonts/Inter.ttf`);
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const p=await PresentationFile.importPptx(await FileBlob.load('C:/Users/Rovick/Downloads/Thryve_Presentation.pptx'));
for(let i=0;i<p.slides.items.length;i++){const s=p.slides.items[i];await fs.writeFile(`${dir}/before-${i+1}.png`,new Uint8Array(await(await p.export({slide:s,format:'png',scale:.5})).arrayBuffer()));}
const edits=[
{1:'Company AI platform\nVision and progress',2:'Executive overview\n27 November 2026'},
{3:'One workspace for safe, managed AI use',6:'Protect company data',7:'Approved access and clear rules',10:'Control AI usage',11:'Usage visibility and daily limits',14:'Develop employee skills',15:'Feedback and workplace coaching'},
{0:'Three business problems',4:'Data exposure',5:'Confidential data in unapproved AI tools',6:'',9:'Uncontrolled costs',10:'Scattered subscriptions and unclear spending',11:'',14:'Limited guidance',15:'Inconsistent AI training and feedback',16:''},
{0:'The Thryve vision',2:'One platform for daily work and employee growth',5:'AI chat, documents and approved assistants',8:'Access controls, usage limits and reports',11:'AI workflows connected to company tools',14:'Onboarding and workplace coaching'},
{6:'Employee accounts and assistants',7:'AI chat and documents',8:'Usage limits and warnings',9:'Feedback on AI questions',10:'Account and access management',11:'Usage and management reports',12:'Connections, backups and updates',13:'Built in the system. Live setup and user checks remain.'},
{0:'Business value',4:'Controlled access to approved AI',7:'Usage limits and clear reporting',10:'Guidance to improve AI use',12:'One place for AI work and oversight',13:'Savings and business impact still need measurement.'},
{3:'Next: complete delivery and confirm readiness.'}
];
for(let i=0;i<edits.length;i++){for(const [j,t]of Object.entries(edits[i]))p.slides.items[i].shapes.items[Number(j)].text=t;}
const table=p.slides.items[6].tables.items[0];
const values=[['Area','Built','Remaining'],['AI Coach','Feedback and reports','Coaching and private access'],['Agent workflows','Assistant management','Workflows and integrations'],['Reports and costs','Usage reports','Coaching reports and cost tracking'],['Security and rollout','Access and recovery','Policy, live checks and approval']];
for(let r=0;r<5;r++)for(let c=0;c<3;c++)table.cells.set(r,c,values[r][c]);
await(await PresentationFile.exportPptx(p)).save(`${dir}/draft.pptx`);
for(let i=0;i<p.slides.items.length;i++)await fs.writeFile(`${dir}/after-${i+1}.png`,new Uint8Array(await(await p.export({slide:p.slides.items[i],format:'png',scale:.6})).arrayBuffer()));
