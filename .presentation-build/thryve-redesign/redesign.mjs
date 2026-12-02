import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
process.env.RUNTIME_NODE_MODULES=`${rt}/node/node_modules`;
const skill='C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';
const root='C:/Users/Rovick/Desktop/Thryve';
const executive=process.argv.includes('--executive');
const dir=`${root}/.presentation-build/${executive?'thryve-executive':'thryve-redesign'}`;
await fs.mkdir(dir,{recursive:true});
const finalPath=`${root}/presentation-output/${executive?'Thryve_Executive_Overview':'Thryve_Presentation_Design_System'}.pptx`;
const {finalizePresentation}=await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
if(process.argv.includes('--finalize')){
 const result=await finalizePresentation({workspaceDir:root,candidatePath:`${dir}/candidate.pptx`,finalPath,pythonExecutable:`${rt}/python/python.exe`,integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,explicitTotalSlideCount:10,requiredNativeTableOwnerSlides:[9],requiredNativeChartOwnerSlides:[],layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','9'],fontPolicy:{basis:'user_request',families:['DM Sans','Inter']},verifyArtifactToolImport:true,receiptPath:`${dir}/validation.json`});
 console.log(JSON.stringify(result));process.exit(0);
}
const {FontLibrary}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/node_modules/skia-canvas/lib/index.mjs`).href);
FontLibrary.use('DM Sans','C:/Users/Rovick/Downloads/brand/brand/_src/DMSans.ttf');
FontLibrary.use('Inter',`${root}/.presentation-build/thryve-redesign/fonts/Inter.ttf`);
console.log('Fonts:',FontLibrary.has('DM Sans'),FontLibrary.has('Inter'));
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const source=`${root}/presentation-output/Thryve_Presentation_With_Official_Logo.pptx`;
const p=await PresentationFile.importPptx(await FileBlob.load(source));
p.theme.defaultFont='Inter';
const originals=executive?JSON.parse(await fs.readFile(`${root}/.presentation-build/thryve-redesign/executive-content.json`,'utf8')):p.slides.items.map(s=>({text:s.shapes.items.filter(x=>String(x.text).trim() && !(x.position.top>=660 && /^\d\d$/.test(String(x.text)))).map(x=>String(x.text)),notes:String(s.speakerNotes.text)}));
await fs.writeFile(`${dir}/original-content.json`,JSON.stringify(originals,null,2));
const C={blue:'#315EEF',blueSoft:'#EEF2FF',navy:'#0F172A',body:'#37404C',muted:'#64748B',line:'#E2E8F0',bg:'#F8FAFC',white:'#FFFFFF',darkSurface:'#111A2E',darkAccent:'#7F9CFF',darkBody:'#CBD5E1',amber:'#B45309',amberSoft:'#FFFBEB'};
const brand='C:/Users/Rovick/Downloads/brand/brand';
const logos={light:await fs.readFile(`${brand}/logo/png/thryve-logo-full-color-1600.png`),dark:await fs.readFile(`${brand}/logo/png/thryve-logo-reversed-1600.png`)};
const sprite=await fs.readFile(`${root}/resources/icons/sprite.svg`,'utf8');
function txt(s,t,x,y,w,h,pt=20,color=C.body,bold=false,font='Inter'){
 const a=s.shapes.add({geometry:'textbox',position:{left:x,top:y,width:w,height:h},fill:'none',line:{fill:'none',width:0}});
 a.text=t;a.text.style={typeface:font,fontSize:`${pt}pt`,color,bold};a.text.insets=0;return a;
}
function box(s,x,y,w,h,fill=C.white,border=C.line,radius=20){return s.shapes.add({geometry:'roundRect',position:{left:x,top:y,width:w,height:h},fill,line:{fill:border,width:border==='none'?0:1},borderRadius:radius});}
function logo(s,dark,x=1080,y=49,w=140){s.images.add({blob:dark?logos.dark:logos.light,contentType:'image/png',alt:'Official Thryve logo',fit:'contain',position:{left:x,top:y,width:w,height:w/3.2}});}
function icon(s,id,x,y,size=36,color=C.blue){
 const m=sprite.match(new RegExp(`<symbol id="${id}" viewBox="([^"]+)">([\\s\\S]*?)<\\/symbol>`));if(!m)throw Error(id);
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${m[1]}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${m[2].replaceAll('currentColor',color)}</svg>`;
 s.images.add({svg,alt:'',position:{left:x,top:y,width:size,height:size}});
}
function title(s,t,num,dark=false){
 s.background.fill=dark?C.navy:C.bg;
 txt(s,t,64,54,980,100,32,dark?C.white:C.navy,true,'DM Sans');
 logo(s,dark);
 txt(s,String(num).padStart(2,'0'),1170,666,48,23,11,dark?C.darkBody:C.muted);
}
function note(s,t,y=600){txt(s,t,72,y,1136,52,15.5,C.muted);}
function list(s,items,x,y,w,gap=70,pt=19.5,color=C.body,ic='i-check'){
 items.forEach((v,i)=>{if(ic)icon(s,ic,x,y+i*gap+4,21,C.blue);txt(s,v,x+(ic?34:0),y+i*gap,w-(ic?34:0),gap-8,pt,color);});
}
for(const s of p.slides.items){for(const z of [...s.shapes.items,...s.images.items])z.delete();}
for(let i=0;i<p.slides.items.length;i++){
 const s=p.slides.items[i]; const a=originals[i].text;
 console.log(i+1,JSON.stringify(a));
 s.speakerNotes.text=originals[i].notes;
 if(i===0){
  s.background.fill=C.navy;
  logo(s,true,61,53,272);
  txt(s,a[0].replace('AI workspace','AI\nworkspace').replace('AI platform','AI\nplatform'),72,219,980,190,51,C.white,true,'DM Sans');
  txt(s,a[1],76,458,920,114,27,C.darkBody,false,'DM Sans');
  txt(s,a[2],76,623,900,52,14,C.darkBody);
 } else if(i===1){
  title(s,a[0],2);
  box(s,64,176,1152,180,C.navy,'none',28);
  txt(s,a[1],96,207,1070,122,35,C.white,true,'DM Sans');
  const xx=[64,456,848];
  const data=[[a[2],a[3],a[4]],[a[5].slice(0,2),a[5].slice(4),a[7]],[a[6].slice(0,2),a[6].slice(4),a[8]]];
  data.forEach((v,k)=>{box(s,xx[k],388,368,258);txt(s,v[0],xx[k]+28,411,304,48,29,C.blue,true,'DM Sans');txt(s,v[1],xx[k]+28,472,308,72,22,C.navy,true,'DM Sans');txt(s,v[2],xx[k]+28,551,308,82,17.5);});
 } else if(i===2){
  title(s,a[0],3);
  const xx=[64,456,848];const icons=['i-lock','i-sliders','i-cap'];
  xx.forEach((x,k)=>{const v=a.slice(1+k*4,5+k*4);box(s,x,180,368,450);icon(s,icons[k],x+28,209,38);txt(s,v[0],x+270,211,70,42,24,C.blue,true,'DM Sans');txt(s,v[1],x+28,280,310,90,25,C.navy,true,'DM Sans');txt(s,v[2],x+28,384,310,143,20);txt(s,v[3],x+28,546,310,68,16,C.muted);});
 } else if(i===3){
  title(s,a[0],4);
  txt(s,a[1],64,166,1144,92,27,C.blue,true,'DM Sans');
  for(let k=0;k<4;k++){const x=k%2===0?64:652;const y=k<2?287:468;box(s,x,y,564,157);txt(s,a[2+k*2],x+28,y+23,508,44,22,C.navy,true,'DM Sans');txt(s,a[3+k*2],x+28,y+78,508,72,18);}
 } else if(i===4){
  title(s,a[0],5);
  box(s,64,180,552,392);box(s,640,180,576,392);
  txt(s,a[1],96,211,488,50,25,C.blue,true,'DM Sans');
  txt(s,a[3],672,211,512,50,25,executive?C.blue:C.amber,true,'DM Sans');
  list(s,a[2].split('\n\n'),96,280,488,70,19,C.body,'i-check');
  list(s,a[4].split('\n\n'),672,280,512,88,19,C.body,executive?'i-check':'i-alert');
  note(s,a[5],600);
 } else if(i===5){
  title(s,a[0],6);
  [64,456,848].forEach((x,k)=>{box(s,x,180,368,272);txt(s,a[1+k*2],x+28,211,312,76,24,C.blue,true,'DM Sans');txt(s,a[2+k*2],x+28,309,312,130,20);});
  box(s,64,480,1152,155,C.navy,'none',28);
  txt(s,a[7],96,501,1088,49,25,C.white,true,'DM Sans');txt(s,a[8],96,563,1088,64,18,C.darkBody);
 } else if(i===6){
  title(s,a[0],7);box(s,64,180,552,395);box(s,640,180,576,395);
  txt(s,a[1],96,209,488,76,24,C.blue,true,'DM Sans');txt(s,a[3],672,209,512,76,24,C.amber,true,'DM Sans');
  list(s,a[2].split('\n\n'),96,304,488,79,19,C.body,'i-check');
  list(s,a[4].split('\n\n'),672,290,512,66,18.5,C.body,'i-clock');
  note(s,a[5],600);
 } else if(i===7){
  title(s,a[0],8);const ids=['i-chat','i-eye','i-layers','i-sliders'];
  for(let k=0;k<4;k++){const y=178+k*105;box(s,64,y,1152,91);icon(s,ids[k],87,y+28,32);txt(s,a[1+k*2],143,y+20,326,67,21,C.navy,true,'DM Sans');txt(s,a[2+k*2],502,y+20,679,68,18.5);}
  note(s,a[9],620);
 } else if(i===8){
  title(s,a[0],9);
  const table=s.tables.items[0];
  if(executive)for(let row=0;row<5;row++)for(let col=0;col<3;col++)table.getCell(row,col).value=originals[i].table[row][col];
  table.cells.block({row:0,column:0,rowCount:5,columnCount:3}).assign({fill:C.white,textStyle:{typeface:'Inter',fontSize:24,color:C.body},margins:{left:16,right:16,top:10,bottom:10}});
  table.cells.block({row:0,column:0,rowCount:1,columnCount:3}).assign({fill:C.blueSoft,textStyle:{typeface:'Inter',fontSize:24,color:C.navy,bold:true}});
  for(let row=0;row<5;row++)for(let col=0;col<3;col++){const t=table.getCell(row,col).text;t.typeface='Inter';t.fontSize=24;t.color=row===0?C.navy:C.body;t.bold=row===0;}
  table.borders.assign({fill:C.line,width:1,style:'solid'});
  box(s,64,610,1152,46,C.navy,'none',12);txt(s,a[1],82,621,1114,31,17.5,C.white,true,'DM Sans');
 } else if(i===9){
  title(s,a[0],10,true);
  for(let k=0;k<3;k++){const y=184+k*153;box(s,64,y,1152,136,C.darkSurface,'#26334D',20);txt(s,a[1+k*3],94,y+32,82,55,34,C.darkAccent,true,'DM Sans');txt(s,a[2+k*3],192,y+22,978,45,24,C.white,true,'DM Sans');txt(s,a[3+k*3],192,y+76,978,58,18.5,C.darkBody);}
 }
}
const norm=t=>t.replace(/\s+/g,' ').trim();
const coverage=[];
for(let i=0;i<p.slides.items.length;i++){
 const s=p.slides.items[i];const now=s.shapes.items.map(x=>String(x.text)).join(' ');
 for(const old of originals[i].text){if(!norm(now).includes(norm(old)))coverage.push({slide:i+1,missing:old});}
 if(String(s.speakerNotes.text)!==originals[i].notes)throw Error('Notes changed');
}
// The goal slide redistributes its two numbered headings into separate text objects.
const missing=coverage.filter(v=>!['02  Manage AI consumption','03  Help employees improve'].includes(v.missing));
if(missing.length)throw Error('Content mismatch '+JSON.stringify(missing));
await fs.writeFile(`${dir}/content-check.json`,JSON.stringify({slides:10,notesUnchanged:true,missingContent:missing},null,2));
await(await PresentationFile.exportPptx(p)).save(`${dir}/candidate.pptx`);
for(let i=0;i<p.slides.items.length;i++){
 const png=await p.export({slide:p.slides.items[i],format:'png',scale:1});await fs.writeFile(`${dir}/slide-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));
}
await fs.writeFile(`${dir}/montage.webp`,new Uint8Array(await(await p.export({format:'webp',montage:true})).arrayBuffer()));
console.log('Built 10 slides; all approved text and notes retained.');
