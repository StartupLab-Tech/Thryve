import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
process.env.RUNTIME_NODE_MODULES=`${rt}/node/node_modules`;
const root='C:/Users/Rovick/Desktop/Thryve';
const skill='C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';
const dir=`${root}/.presentation-build/thryve-executive-9`;
await fs.mkdir(dir,{recursive:true});
const {finalizePresentation}=await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
if(process.argv.includes('--finalize')){
 const result=await finalizePresentation({workspaceDir:root,candidatePath:`${dir}/candidate.pptx`,finalPath:`${root}/presentation-output/Thryve_Executive_Overview_9_Slides.pptx`,pythonExecutable:`${rt}/python/python.exe`,integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,explicitTotalSlideCount:9,requiredNativeTableOwnerSlides:[8],requiredNativeChartOwnerSlides:[],layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','8'],fontPolicy:{basis:'user_request',families:['DM Sans','Inter']},verifyArtifactToolImport:true,receiptPath:`${dir}/validation.json`});console.log(JSON.stringify(result));process.exit(0);
}
const {FontLibrary}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/node_modules/skia-canvas/lib/index.mjs`).href);
FontLibrary.use('DM Sans','C:/Users/Rovick/Downloads/brand/brand/_src/DMSans.ttf');FontLibrary.use('Inter',`${root}/.presentation-build/thryve-redesign/fonts/Inter.ttf`);
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const p=await PresentationFile.importPptx(await FileBlob.load(`${root}/presentation-output/Thryve_Executive_Overview.pptx`));
const before=p.slides.items.map(s=>({notes:String(s.speakerNotes.text),text:s.shapes.items.filter(x=>x.position.top<660).map(x=>String(x.text))}));
p.slides.delete([6]);
for(let i=0;i<p.slides.items.length;i++){
 const s=p.slides.items[i];const old=before[i>=6?i+1:i];
 if(String(s.speakerNotes.text)!==old.notes)throw Error('Speaker notes changed');
 if(JSON.stringify(s.shapes.items.filter(x=>x.position.top<660).map(x=>String(x.text)))!==JSON.stringify(old.text))throw Error('Content changed');
 for(const shape of s.shapes.items){if(shape.position.top>=660&&/^\d\d$/.test(String(shape.text)))shape.text=String(i+1).padStart(2,'0');}
 const png=await p.export({slide:s,format:'png',scale:1});await fs.writeFile(`${dir}/slide-${i+1}.png`,new Uint8Array(await png.arrayBuffer()));
}
await(await PresentationFile.exportPptx(p)).save(`${dir}/candidate.pptx`);
console.log('Removed original slide 7. Nine slides remain; other content and notes unchanged.');
