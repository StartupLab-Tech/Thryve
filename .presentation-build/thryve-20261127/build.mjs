import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const runtime = 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt/dependencies';
process.env.RUNTIME_NODE_MODULES = `${runtime}/node/node_modules`;
const skill = 'C:/Users/Rovick/.codex/plugins/cache/openai-primary-runtime/presentations/26.1123.11515/skills/presentations';
const { Presentation, PresentationFile } = await import(pathToFileURL(`${runtime}/node/node_modules/@oai/artifact-tool/dist/artifact_tool.mjs`).href);
const { finalizePresentation } = await import(pathToFileURL(`${skill}/container_tools/artifact_tool_utils.mjs`).href);
const workspaceDir = 'C:/Users/Rovick/Desktop/Thryve';
const buildDir = `${workspaceDir}/.presentation-build/thryve-20261127`;
const outputDir = `${workspaceDir}/presentation-output`;
await fs.mkdir(buildDir, { recursive: true });
await fs.mkdir(outputDir, { recursive: true });
const p = Presentation.create({ slideSize: { width: 1280, height: 720 } });
const C = { navy: '#0F172A', blue: '#315EEF', text: '#334155', muted: '#64748B', light: '#F8FAFC', white: '#FFFFFF', amber: '#92400E' };
const baseSource = 'Source: C:/Users/Rovick/Desktop/Thryve-docs/Centralized_AI_Platform_MVP_Implementation_Plan.md. Current system source review: C:/Users/Rovick/Desktop/Thryve, branch github-plugin, revision 6f2fb56 plus uncommitted working-tree changes, 27 November 2026. Code presence does not establish deployment, active configuration, or live acceptance. No fresh runtime tests in this audit.';
function text(slide, value, x, y, w, h, size = 22, color = C.text, bold = false) {
  const shape = slide.shapes.add({ geometry: 'textbox', position: { left: x, top: y, width: w, height: h }, fill: 'none', line: { fill: 'none', width: 0 } });
  shape.text = value;
  shape.text.style = { fontSize: `${size}pt`, typeface: 'Arial', color, bold };
  shape.text.insets = 0;
  return shape;
}
function slide(title, number, dark = false) {
  const s = p.slides.add();
  s.background.fill = dark ? C.navy : C.light;
  text(s, title, 68, 55, 1140, 100, 34, dark ? C.white : C.navy, true);
  text(s, `THRYVE  /  ${String(number).padStart(2, '0')}`, 68, 664, 530, 25, 10, dark ? '#A5B4FC' : C.muted);
  return s;
}
function notes(s, narration, sources) { s.speakerNotes.text = `${narration}\n\nEVIDENCE\n${baseSource}\n${sources}`; }
function entry(s, n, title, body, y, dark = false) {
  text(s, n, 68, y, 82, 65, 35, dark ? '#A5B4FC' : C.blue, true);
  text(s, title, 166, y, 1010, 46, 23, dark ? C.white : C.navy, true);
  text(s, body, 166, y + 49, 1000, 68, 19, dark ? '#CBD5E1' : C.text);
}

// 1: minimal cover
{
  const s = p.slides.add(); s.background.fill = C.navy;
  text(s, 'THRYVE', 72, 64, 800, 100, 62, C.white, true);
  text(s, 'Company AI workspace', 76, 202, 1090, 100, 39, '#A5B4FC');
  text(s, 'Our goal, what we built,\nand what remains', 76, 367, 1040, 145, 30, C.white);
  text(s, 'MVP progress review\n27 November 2026', 76, 592, 850, 64, 15, '#CBD5E1');
  notes(s, 'Ang goal namin sa Thryve ay magkaroon ng isang company AI workspace para sa employees. Ipapakita ko ang tatlong problemang gusto naming ma-address, ano ang nabuo namin bilang isang platform, at ano pa ang kailangang tapusin. Ang status dito ay base sa MVP document at current system review. May existing implementation na, pero hiwalay pa rin ang final live verification at release acceptance.', 'MVP plan: scope baseline, execution tracker, decision log and release gates. Current source: routes/api.php and resources/js/app.jsx.');
}
// 2: goal
{
  const s = slide('Our goal', 2);
  text(s, 'One company workspace for\ncontrolled and guided AI use', 68, 182, 1110, 145, 37, C.blue, true);
  entry(s, '01', 'Protect company information', 'Give employees approved access and clear rules for sharing data.', 369);
  text(s, '02  Manage AI consumption', 68, 521, 550, 55, 23, C.navy, true);
  text(s, '03  Help employees improve', 680, 521, 530, 55, 23, C.navy, true);
  text(s, 'Make usage visible and set individual limits.', 68, 578, 530, 62, 19);
  text(s, 'Provide feedback and build toward structured coaching.', 680, 578, 530, 62, 19);
  notes(s, 'Ang overall goal namin ay pagsamahin sa isang workspace ang company AI access. Una, mas may control kung sino ang gumagamit at anong information ang pinapadala. Pangalawa, nakikita at nalilimitahan ang token consumption. Pangatlo, may feedback para mas gumaling ang employees sa paggamit ng AI. Ang secure data handling, lower expenses at better learning ay goals natin. Hindi pa tayo nagke-claim ng measured savings o productivity improvement.', 'User-supplied workplace AI and Coach notes establish the three business problems. MVP plan section 1. Sources: app/Ai/Allowance.php, app/Analysis/AnalysisContract.php, routes/api.php.');
}
// 3: problems
{
  const s = slide('The three problems we are solving', 3);
  const cols = [
    ['01', 'Data security risks', 'Employees may share confidential information through unapproved AI tools.', 'Company data needs clear access and processing rules.'],
    ['02', 'Uncontrolled AI expenses', 'Separate subscriptions and unclear consumption make spending harder to manage.', 'The company needs visibility and allocation controls.'],
    ['03', 'Unguided AI learning', 'Employees use AI without consistent training, feedback or coaching.', 'They need support in how they think and use AI.'],
  ];
  cols.forEach((v, i) => { const x = 68 + i * 394; text(s, v[0], x, 181, 340, 85, 51, C.blue, true); text(s, v[1], x, 293, 354, 80, 25, C.navy, true); text(s, v[2], x, 391, 346, 135, 21); text(s, v[3], x, 549, 346, 86, 17, C.muted); });
  notes(s, 'Ito ang tatlong main problems. Una, may risk kapag napapaste ang sensitive company information sa unapproved tools. Pangalawa, mahirap bantayan ang gastos kung hiwa-hiwalay ang subscriptions at hindi malinaw ang usage. Pangatlo, gumagamit ang employees ng AI pero walang consistent guidance sa pag-verify ng sagot at pag-improve ng kanilang approach. Hindi ko isinama ang percentages sa meeting summary dahil wala tayong original research sources na na-verify para sa figures na iyon.', 'Business framing from user-supplied Securing Workplace AI Implementation notes. No external statistics asserted.');
}
// 4: platform as a whole
{
  const s = slide('What we built as a whole', 4);
  text(s, 'A shared platform that connects employee work\nwith company controls and reporting', 68, 166, 1120, 91, 27, C.blue, true);
  const items = [
    ['Employee workspace', 'Chat, history, files and access to assigned assistants'],
    ['Company controls', 'Accounts, roles, agent/model approvals and token allowances'],
    ['Visibility and feedback', 'Usage, adoption, attendance, prompt scores and audit records'],
    ['Connected work and operations', 'Plugins, notifications, settings, backups and update tools'],
  ];
  items.forEach((v,i)=>{ const y=293+i*82; text(s,v[0],68,y,390,65,21,C.navy,true); text(s,v[1],488,y,710,65,20); });
  notes(s, 'Bilang isang buo, ang ginawa namin ay isang shared platform. May employee workspace para sa chats at files. May company controls para sa accounts, assistants, models at daily usage. May reporting para makita ang adoption at may prompt feedback para sa employees. May support features din para sa notifications, updates at backups. Kasama sa current local code ang bagong plugins, pero hindi ibig sabihin na configured at deployed na silang lahat.', 'Sources: resources/js/app.jsx, routes/api.php, resources/js/pages/Chat.jsx, app/Models/Agent.php, app/Updates/UpdateManager.php, config/plugins.php. Local code includes uncommitted plugin changes.');
}
// 5: security
{
  const s = slide('Data security: controls are in place', 5);
  text(s, 'What we built', 68, 179, 520, 50, 25, C.blue, true);
  text(s, 'Individual accounts and role permissions\n\nPrivate employee chats and file access\n\nSensitive-data warnings or blocking\n\nAudited admin access and plugin approvals', 68, 254, 550, 320, 22);
  text(s, 'What remains', 702, 179, 510, 50, 25, C.amber, true);
  text(s, 'Finalize the company privacy and use policy\n\nVerify data handling through Hermes and providers\n\nRecheck permissions when plugin changes execute', 702, 254, 510, 330, 22);
  text(s, 'AI content travels to configured services. Private hosting alone does not keep all processing on one server.', 68, 599, 1120, 52, 16, C.muted);
  notes(s, 'Para sa security, may individual accounts, role permissions at private employee chats and downloads. May warning o block para sa ilang sensitive patterns, at may audit trail sa admin inspection at plugin actions. Pero may kulang pa. Placeholder pa ang company policy. Kailangan ding i-verify ang buong data flow sa Hermes at model providers. May source-review finding din na ang pending plugin action ay hindi muling chine-check ang lahat ng admin restrictions kapag inapprove na. Hindi pa ito live reproduced, kaya kailangan ng focused fix at regression verification. Hindi natin puwedeng sabihin na data never leaves the server.', 'Sources: app/Policies/UserPolicy.php, app/Http/Controllers/ChatController.php, app/Http/Controllers/AttachmentController.php, app/Ai/SensitiveData.php, config/thryve.php:19-29, app/Ai/HermesClient.php, app/Plugins/PluginGateway.php:90-107, app/Http/Controllers/PluginActionController.php:75-94. Plugin issue is source-supported, not runtime reproduced.');
}
// 6: usage
{
  const s = slide('AI expenses and usage controls', 6);
  text(s, 'Daily allowances', 68, 190, 345, 50, 24, C.blue, true);
  text(s, 'One token allowance per person across assistants, with approved extra grants.', 68, 264, 345, 166, 23);
  text(s, 'Visible consumption', 465, 190, 345, 50, 24, C.blue, true);
  text(s, 'Input/output tokens, remaining usage, trends and 80/90/100% alerts.', 465, 264, 345, 166, 23);
  text(s, 'Separate analysis budget', 862, 190, 350, 75, 24, C.blue, true);
  text(s, 'Background evaluation uses system tokens, separate from employee chat.', 862, 288, 345, 166, 23);
  text(s, 'Remaining gap: actual financial spending', 68, 493, 1120, 58, 28, C.navy, true);
  text(s, 'No active money-cost calculation, subscription inventory or verified savings report.\nAn accepted AI request can also exceed its remaining token allowance.', 68, 566, 1110, 77, 20);
  notes(s, 'Para sa expenses, ang meron tayo ngayon ay control at visibility sa token consumption. May daily allowance, extra grants at alerts. May reports din kung sino at aling assistant ang gumagamit ng tokens. Hiwalay ang budget ng background analysis. Ang importanteng distinction ay wala nang active money-cost calculation sa current version. Hindi pa nito kinukumpara ang subscriptions, invoices o actual savings. May allowance check bago ang request, pero puwedeng lumampas ang isang accepted request habang tumatakbo. Kailangan nating mag-decide kung sapat ang token control o kailangan ng actual financial reporting.', 'Sources: app/Ai/Allowance.php, app/Ai/Ledger.php, app/Ai/AgentRunner.php, app/Reports/UsageReports.php. tests/Feature/UsageTest.php:41-46 expects no price endpoint. tests/Feature/TokenAccountingTest.php:63-70 expects null monetary cost, currency and price snapshot. Test definitions reviewed, not freshly executed.');
}
// 7: learning
{
  const s = slide('Report AI and the planned AI Coach', 7);
  text(s, 'Report AI and employee feedback', 68, 179, 555, 80, 25, C.blue, true);
  text(s, 'Analyzes completed conversations\n\nScores five prompting areas and gives tips\n\nShows personal trends and company topics', 68, 287, 550, 255, 22);
  text(s, 'The intended AI Coach', 702, 179, 510, 80, 25, C.amber, true);
  text(s, 'Onboarding and needs assessment\n\nMonthly scenario-based interviews\n\nVoluntary sessions and coaching follow-up\n\nRestricted HR/manager/executive access', 702, 271, 510, 310, 21);
  text(s, 'Analysis needs enablement, a ready Report agent and the scheduler. Prompt scores describe prompting behavior.', 68, 601, 1120, 52, 16, C.muted);
  notes(s, 'Sa guidance, may Report AI na sa current code. Sinusuri nito ang completed conversations at nagbibigay ng scores sa clarity, context, specifics, refinement at verification, kasama ang improvement tip. Nakikita ng employee ang sariling trend at may company reports para sa topics. Pero iba ang interactive AI Coach. Wala pa tayong verified application workflow para sa onboarding assessment, monthly interviews, voluntary participation at coaching follow-up. Hindi rin established ang HR, manager at executive-only access. Posibleng may conversational rules sa external Hermes profile, pero hindi iyon kasama sa na-inspect. Ang Report AI ay default off at kailangan ng configured agent at scheduler.', 'Sources: app/Analysis/ConversationAnalyzer.php, app/Analysis/AnalysisContract.php, app/Reports/AnalysisReports.php, resources/js/pages/MyScores.jsx, routes/console.php, config/thryve.php, app/Models/Role.php, app/Http/Controllers/ReportController.php. No dedicated Coach workflow found in audited root application. External Hermes Coach profile not inspected.');
}
// 8: other features
{
  const s = slide('Supporting platform features', 8);
  const rows = [
    ['Chat and files', 'Streaming, Stop, history, edit/regenerate, uploads and generated downloads'],
    ['Reports and attendance', 'Usage, adoption, service quality, activity records and operational exports'],
    ['Agents, models and plugins', 'Assigned assistants, approved models and connected GitHub/Google tools'],
    ['Administration and continuity', 'People/departments, notifications, branding, health, backups and updates'],
  ];
  rows.forEach((r,i)=>{const y=190+i*106;text(s,r[0],68,y,385,80,23,C.blue,true);text(s,r[1],489,y,720,84,22);});
  text(s, 'These support daily work and operations. Live configuration and acceptance still need verification.',68,620,1120,35,16,C.muted);
  notes(s, 'May supporting features na rin para magamit at ma-manage ang platform araw-araw. Kasama ang chat actions, file analysis at document generation. May operational reports at exports, attendance at corrections, at configuration para sa agents at models. May GitHub at Google plugins sa local work. Para sa operations, may notifications, health checks, backup at update tools. Ang attendance ay recorded activity sa Thryve, hindi total work sa computer. Ang semantic analytics exports ay wala pa sa current export options. Kailangan pa rin ng live verification para sa services, backup restore at target hosting.', 'Sources: app/Http/Controllers/ChatController.php, app/Ai/GeneratedFiles.php, app/Reports/ReportExporter.php, app/Attendance/Tracker.php, app/Http/Controllers/ReportController.php:124, app/Notifications/Notifier.php, app/Support/HealthChecker.php, app/Updates/BackupService.php, app/Updates/UpdateManager.php, config/plugins.php.');
}
// 9: native editable status table
{
  const s = slide('What is still missing', 9);
  const vals = [
    ['Area', 'Current foundation', 'Remaining work'],
    ['Security', 'Access controls and audit', 'Approved policy, data handling and plugin fix'],
    ['Expenses', 'Token limits and reports', 'Financial tracking and request overrun rules'],
    ['Employee learning', 'Report AI, scores and tips', 'Coach workflow, restricted access and follow-up'],
    ['Release readiness', 'Deployment and recovery tools', 'Live checks, restore drill, UAT and approval'],
  ];
  const table=s.tables.add({rows:5,columns:3,left:68,top:190,width:1140,height:380,columnWidths:[210,355,575],values:vals});
  table.cells.block({row:0,column:0,rowCount:5,columnCount:3}).assign({fill:C.white,textStyle:{fontSize:24,typeface:'Arial',color:C.text},margins:{left:16,right:16,top:10,bottom:10}});
  table.cells.block({row:0,column:0,rowCount:1,columnCount:3}).assign({fill:C.navy,textStyle:{fontSize:24,typeface:'Arial',color:C.white,bold:true}});
  table.borders.assign({fill:'#CBD5E1',width:1,style:'solid'});
  text(s, 'All three problems are partially addressed. Final acceptance remains open.',68,624,1140,30,18,C.blue,true);
  notes(s, 'Ito ang consolidated view ng mga kulang. Sa security, may access controls pero kailangan ng final policy, verified processing boundaries at plugin permission fix. Sa expenses, may token controls pero kailangan pang mag-decide sa financial tracking at overrun rules. Sa learning, may analysis at tips pero hindi pa established ang full Coach workflow at privacy access. Para sa release, may tools na pero kailangan ng live checks, restore drill at actual UAT. Hindi ako maglalagay ng completion percentage dahil hindi pa confirmed ang complete acceptance denominator.', 'Sources: findings from slides 5-8. MVP plan P00 decisions, P05/P06 live gates, P10 recovery and P11 staging/UAT/release acceptance. Current code supersedes older plan status for Report AI and monetary cost calculation.');
}
// 10: proposed next steps
{
  const s = slide('Next steps toward the intended outcome', 10, true);
  entry(s,'01','Close the control gaps','Finalize policy and data-processing boundaries, then fix plugin approval checks.',190,true);
  entry(s,'02','Complete the business workflows','Agree on financial tracking and build the Coach sessions with restricted access.',340,true);
  entry(s,'03','Verify and approve the rollout','Test live services and recovery, complete employee/admin UAT, then seek release approval.',490,true);
  notes(s, 'Ang recommended next steps ay tatlong bagay. Una, tapusin ang control gaps para malinaw ang data handling at consistent ang permissions. Pangalawa, i-confirm ang financial reporting requirement at buuin ang Coach experience, kasama ang tamang access rules. Pangatlo, i-verify ang deployed integrations, recovery at actual user flows bago ang release approval. Ang foundation ay nabuo na sa application. Ang next work ay para mapatunayan at makumpleto ang business outcomes na gusto nating ma-achieve. Wala pang dates o owners na ina-assume sa sequence na ito.', 'Proposed sequence based on current source-review gaps and MVP acceptance gates. No implementation, target dates, production approval or assignment of owners implied.');
}
await (await PresentationFile.exportPptx(p)).save(`${buildDir}/candidate.pptx`);
for(let i=0;i<p.slides.items.length;i++) {
  const png=await p.export({slide:p.slides.items[i],format:'png',scale:1});
  await fs.writeFile(`${buildDir}/slide-${String(i+1).padStart(2,'0')}.png`,new Uint8Array(await png.arrayBuffer()));
}
await fs.writeFile(`${buildDir}/montage.webp`,new Uint8Array(await (await p.export({format:'webp',montage:true})).arrayBuffer()));
const result = await finalizePresentation({
  workspaceDir,candidatePath:`${buildDir}/candidate.pptx`,finalPath:`${outputDir}/Thryve_Presentation.pptx`,
  pythonExecutable:`${runtime}/python/python.exe`,
  integrityValidatorPath:`${skill}/container_tools/inspect_presentation_package_integrity.py`,
  layoutValidatorPath:`${skill}/container_tools/inspect_presentation_layout_geometry.py`,
  explicitTotalSlideCount:10, requiredNativeTableOwnerSlides:[9], requiredNativeChartOwnerSlides:[],
  layoutArgs:['--expected-slide-size-emu','12192000,6858000','--validate-bullet-geometry','--validate-heading-fit','--require-native-table-slide','9'],
  fontPolicy:{basis:'design',families:['Arial']},verifyArtifactToolImport:true,receiptPath:`${buildDir}/validation-final.json`,
});
console.log(JSON.stringify(result));
