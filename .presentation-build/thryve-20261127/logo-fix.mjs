import fs from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const runtime='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
process.env.RUNTIME_NODE_MODULES=`${runtime}/node/node_modules`;
const skill='C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${runtime}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const {finalizePresentation}=await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
const root='C:/Users/Rovick/Desktop/Thryve';
const dir=`${root}/.presentation-build/thryve-logo-fix`;
await fs.mkdir(dir,{recursive:true});
const original=`${root}/presentation-output/Thryve_Presentation.pptx`;
const p=await PresentationFile.importPptx(await FileBlob.load(original));
const info=await p.inspect({kind:'textbox,shape',maxChars:60000});
await fs.writeFile(`${dir}/before.ndjson`,info.ndjson??JSON.stringify(info));
console.log((info.ndjson??JSON.stringify(info)).slice(0,4500));
for(let i=0;i<p.slides.items.length;i++){
 const s=p.slides.items[i];
 const png=await p.export({slide:s,format:'png',scale:1});
 await fs.writeFile(`${dir}/before-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));
}
const brand='C:/Users/Rovick/Downloads/brand/brand/logo/png';
const full=await fs.readFile(`${brand}/thryve-logo-full-color-1600.png`);
const reversed=await fs.readFile(`${brand}/thryve-logo-reversed-1600.png`);
for(let i=0;i<p.slides.items.length;i++){
 const s=p.slides.items[i];
 if(i===0){
   const first=s.shapes.items[0];
   console.log('cover text',String(first.text));
   first.delete();
   s.images.add({blob:reversed,contentType:'image/png',alt:'Official Thryve logo',fit:'contain',position:{left:46,top:40,width:440,height:137.5}});
 }else{
   const footer=s.shapes.items.find(x=>String(x.text).startsWith('THRYVE  /'));
   if(footer) {footer.text=String(i+1).padStart(2,'0');footer.position={left:1180,top:664,width:40,height:25};}
   s.images.add({blob:i===9?reversed:full,contentType:'image/png',alt:'Official Thryve logo',fit:'contain',position:{left:62,top:651,width:116,height:36.25}});
 }
 s.speakerNotes.text=String(s.speakerNotes.text)+`\nBrand artwork: ${brand}/thryve-logo-${i===0||i===9?'reversed':'full-color'}-1600.png. Original artwork embedded without recoloring or stretching.`;
 const png=await p.export({slide:s,format:'png',scale:1});
 await fs.writeFile(`${dir}/after-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));
}
await fs.writeFile(`${dir}/montage.webp`,new Uint8Array(await(await p.export({format:'webp',montage:true})).arrayBuffer()));
await(await PresentationFile.exportPptx(p)).save(`${dir}/candidate.pptx`);
const r=await finalizePresentation({workspaceDir:root,candidatePath:`${dir}/candidate.pptx`,finalPath:`${root}/presentation-output/Thryve_Presentation_With_Official_Logo.pptx`,pythonExecutable:`${runtime}/python/python.exe`,integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,explicitTotalSlideCount:10,requiredNativeTableOwnerSlides:[9],requiredNativeChartOwnerSlides:[],layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','9'],fontPolicy:{basis:'design',families:['Arial']},verifyArtifactToolImport:true,receiptPath:`${dir}/validation.json`});
console.log(JSON.stringify(r));
