import {pathToFileURL} from 'node:url';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const rt='C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';process.env.RUNTIME_NODE_MODULES=`${rt}/node/node_modules`;
const root='C:/Users/Rovick/Desktop/Thryve';const skill='C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';
const {finalizePresentation}=await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
const r=await finalizePresentation({workspaceDir:root,candidatePath:`${root}/.presentation-build/high-level/draft.pptx`,finalPath:`${root}/presentation-output/Thryve_High_Level.pptx`,pythonExecutable:`${rt}/python/python.exe`,integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,explicitTotalSlideCount:7,requiredNativeTableOwnerSlides:[7],requiredNativeChartOwnerSlides:[],layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-heading-fit','--require-native-table-slide','7'],fontPolicy:{basis:'reference',families:['DM Sans','Inter'],referencePath:'C:/Users/Rovick/Downloads/Thryve_Presentation.pptx',referenceSha256:createHash('sha256').update(await fs.readFile('C:/Users/Rovick/Downloads/Thryve_Presentation.pptx')).digest('hex')},verifyArtifactToolImport:true,receiptPath:`${root}/.presentation-build/high-level/validation.json`});console.log(JSON.stringify(r));

