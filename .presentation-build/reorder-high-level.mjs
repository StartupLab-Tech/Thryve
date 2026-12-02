import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';process.env.RUNTIME_NODE_MODULES=`${rt}/node/node_modules`;
const root='C:/Users/Rovick/Desktop/Thryve', dir=`${root}/.presentation-build/high-level-flow`,skill='C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';await fs.mkdir(dir,{recursive:true});
const {FontLibrary}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/node_modules/skia-canvas/lib/index.mjs`).href);
FontLibrary.use('DM Sans','C:/Users/Rovick/Downloads/brand/brand/_src/DMSans.ttf');FontLibrary.use('Inter',`${root}/.presentation-build/thryve-redesign/fonts/Inter.ttf`);
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const p=await PresentationFile.importPptx(await FileBlob.load(`${root}/presentation-output/Thryve_High_Level.pptx`));
const order=[0,2,1,3,5,4,6];const original=[...p.slides.items];
const content=s=>JSON.stringify({shapes:s.shapes.items.filter(x=>!(x.position.top>=660&&/^\d\d$/.test(String(x.text)))).map(x=>String(x.text)),notes:String(s.speakerNotes.text)});
const before=original.map(content);p.slides.reorder(order.map(i=>original[i].id));
for(let i=0;i<7;i++){const s=p.slides.items[i];if(content(s)!==before[order[i]])throw Error('Content changed');for(const x of s.shapes.items)if(x.position.top>=660&&/^\d\d$/.test(String(x.text)))x.text=String(i+1).padStart(2,'0');await fs.writeFile(`${dir}/slide-${i+1}.png`,new Uint8Array(await(await p.export({slide:s,format:'png',scale:.5})).arrayBuffer()));}
await(await PresentationFile.exportPptx(p)).save(`${dir}/draft.pptx`);
const {finalizePresentation}=await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
const r=await finalizePresentation({workspaceDir:root,candidatePath:`${dir}/draft.pptx`,finalPath:`${root}/presentation-output/Thryve_High_Level_Reordered.pptx`,pythonExecutable:`${rt}/python/python.exe`,integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,explicitTotalSlideCount:7,requiredNativeTableOwnerSlides:[7],requiredNativeChartOwnerSlides:[],layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','7'],verifyArtifactToolImport:true,receiptPath:`${dir}/validation.json`});console.log(JSON.stringify({file:r.finalPath,checks:r.packageIntegrity.status}));
