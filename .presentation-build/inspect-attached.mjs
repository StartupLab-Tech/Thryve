import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
const {PresentationFile,FileBlob}=await import(pathToFileURL(`${rt}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const p=await PresentationFile.importPptx(await FileBlob.load('C:/Users/Rovick/Downloads/Thryve_Presentation.pptx'));
console.log(JSON.stringify(p.slides.items.map((s,i)=>({slide:i+1,shapes:s.shapes.items.map((x,j)=>({j,text:String(x.text),pos:x.position})),tables:s.tables.items.map(t=>t.toSnapshot())})),null,2));
