/**
 * SmartOrganizer v3.6.5 — DIRECT preset list before selecting source folder.
 *
 * Input : native v3.6.4 MODE-PRESETS .flo (418 blocks, 571 connections).
 * Output: SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo, beside input.
 *
 * 01/02: Try saved -> read Settings/01 or /02 -> show JSON preset list ->
 *        load stored source and settings, with verification and review.
 * 06:    Try saved -> read Settings/06 -> show JSON preset list ->
 *        load stored scan root and exclusions, with verification and review.
 * Any mode can optionally browse for a JSON preset elsewhere, or pick a
 * source folder manually. The source picker ONLY appears in manual mode.
 *
 * Existing save destinations, naming/undo/move/hash logic are unchanged.
 * Native roundtrip, lint and reachability are verified before output.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef, integerBox } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const arg=process.argv[2];
if(!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg)) {
  throw Error('Usage: npx tsx SmartOrganizer_v3_6_5_Direct_Presets.ts "C:\\...\\SmartOrganizer-v3_6_4-MODE-PRESETS-TEST.flo"');
}
const input=resolve(arg);
const output=join(dirname(input),'SmartOrganizer-v3_6_5-DIRECT-PRESETS-TEST.flo');
function stop(message:string):never {throw Error('STOP: '+message+'; original .flo NOT modified');}
if(input.toLowerCase()===output.toLowerCase()||existsSync(output))stop('Output already exists: '+output);
const raw=Buffer.from(readFileSync(input));
const m=toModel(new Uint8Array(raw));
if(m.version!==115||m.blocks.length!==418||m.connections.length!==571)
  stop(`Expected v3.6.4 native v115 / 418 blocks / 571 edges, found v${m.version} / ${m.blocks.length} / ${m.connections.length}`);
if(!Buffer.from(fromModel(m)).equals(raw))stop('Input is not byte-exact native roundtrippable');
const originalIssues=validateModel(m), originalLint=lintFlow(m);
if(originalIssues.length||originalLint.length)stop('Input has native validation/lint findings:\n'+originalIssues.join('\n')+'\n'+formatFindings(originalLint));
const view=(v:unknown)=>v==null?'':renderExpression(v as never);
function block(id:string,type?:number):Block {
  const b=m.blocks.find(x=>x.id===id);
  if(!b||(type!==undefined&&b.typeId!==type))stop(`Unexpected block #${id}, type ${b?.typeId}`);
  return b;
}
function field(b:Block,name:string,expr:string) {
  if(fieldKind(b.typeId,name)!=='expression')stop(`Unexpected expression field #${b.id}.${name}`);
  b.raw[name]=parseExpression(expr);
}
function variable(b:Block,name:string,v:string) {
  if(fieldKind(b.typeId,name)!=='variable')stop(`Unexpected variable field #${b.id}.${name}`);
  b.raw[name]=variableRef(v);
}
function add(type:number,x:number,y:number,expressions:Record<string,string>={},outputs:Record<string,string>={}):Block {
  const b=createBlock(m,type,x,y);
  for(const [k,v] of Object.entries(expressions))field(b,k,v);
  for(const [k,v] of Object.entries(outputs))variable(b,k,v);
  return b;
}
const assign=(v:string,expr:string,x:number,y:number)=>add(1012,x,y,{value:expr},{variable:v});
const decision=(expr:string,x:number,y:number)=>add(1058,x,y,{expression:expr});
const choice=(title:string,titles:string,out:string,x:number,y:number)=>add(1052,x,y,{
  startActivity:'1',title,choiceTitles:titles,multiselect:'0',preselected:'[0]',sort:'0'
},{varSelectedIndices:out});
const note=(title:string,message:string,x:number,y:number)=>add(1335,x,y,{
  startActivity:'1',title:JSON.stringify(title),message
});
const filePicker=(out:string,x:number,y:number)=>add(1068,x,y,{
  startActivity:'1',types:'1',writable:'0'
},{varPickedPath:out});
function toId(b:Block|string){return typeof b==='string'?b:b.id;}
function dest(b:Block|string,port:string){return m.connections.find(c=>c.from===toId(b)&&c.port===port)?.to;}
function link(src:Block|string,port:string,dst:Block|string,expected?:string) {
  const actual=dest(src,port);
  if(expected!==undefined&&actual!==expected)stop(`${toId(src)}.${port} unexpectedly points at ${actual}; expected ${expected}`);
  if(expected===undefined&&actual!==undefined)stop(`${toId(src)}.${port} already connected to ${actual}`);
  connect(m,toId(src),port,toId(dst));
}
const perModeTitle='(organizeAction = 0 ? "01" : "02")';

// Assert exactly the already-tested v3.6.4 structure before changing any edges.
for(const [id,type] of [
  ['223',1053],['354',1012],['355',1012],['4',1068],['226',1263],
  ['228',1069],['229',1012],['230',1058],['232',1012],['359',1053],
  ['364',1053],['365',1012],['366',1012],['263',1068],['396',1263],
  ['397',1069],['398',1012],['399',1058],['400',1012],['406',1053],
  ['267',1012],['214',1064],['240',1070],['382',1070],['211',1012]
] as Array<[string,number]>)block(id,type);
for(const [f,p,t] of [
  ['223','onPositive','354'],['223','onNegative','355'],
  ['364','onPositive','365'],['364','onNegative','366'],
  ['229','onComplete','230'],['398','onComplete','399'],
  ['230','onPositive','232'],['399','onPositive','400']
]){if(dest(f,p)!==t)stop('Unexpected baseline edge #'+f+'.'+p+' -> '+dest(f,p));}

// New manual/external choices rather than a folder picker when user said
// "Try saved preset". NOTE #4 and #263 are directory pickers for *source*.
field(block('223'),'message',
  '"Load from SmartOrganizer/Settings/" ++ '+perModeTitle+' ++ " automatically, choose a JSON stored elsewhere, or set up from scratch.\\n\\nYour first picker will be a preset list, not a source-folder picker."');
field(block('364'),'message',
  '"Load existing JSON presets from SmartOrganizer/Settings/06 automatically.\\n\\nYou can also browse for a JSON saved elsewhere, or configure a new scan."');

// -------------------------- 01 / 02 -------------------------------
const modeRoute=choice('"" ++ '+perModeTitle+' ++ " | Load saved preset"',
  '["Saved presets in Settings/" ++ '+perModeTitle+', "Browse elsewhere for a JSON file", "Configure manually"]',
  'organizePresetRoute',760,2);
field(block('354'),'value','0'); // reuse old YES branch and suppress the obsolete post-source chooser
const whichOrganize=decision('organizePresetRoute[0] = 0',780,18);
const chooseExternal=decision('organizePresetRoute[0] = 1',790,26);
const settingFolder=assign('settingsFolder',
  'storage("primary", "SmartOrganizer/Settings") ++ (organizeAction = 0 ? "/01" : "/02")',800,34);
const createFolder=add(1066,810,42,{path:'settingsFolder'});
const getFiles=add(1064,820,50,{path:'settingsFolder',types:'1',recursive:'0'},{varFiles:'directOrganizeCandidates'});
const clearPaths=assign('directOrganizePaths','[]',830,58);
const clearLabels=assign('directOrganizeLabels','[]',840,66);
const filesLoop=add(1073,850,74,{container:'directOrganizeCandidates'},{varEntryValue:'directOrganizeCandidate'});
const fileMatch=decision('matches(split(directOrganizeCandidate, "/")[-1], "^profile_.*\\\\.json$") != null',860,82);
const appendPath=add(1009,870,90,{value:'directOrganizeCandidate'},{varArray:'directOrganizePaths'});
const appendLabel=add(1009,880,98,{value:'split(directOrganizeCandidate,"/")[-1]'},{varArray:'directOrganizeLabels'});
const haveFiles=decision('#directOrganizePaths > 0',890,106);
const chooseFile=choice('"" ++ '+perModeTitle+' ++ " | Settings presets"',
  'directOrganizeLabels','directOrganizeChosen',900,114);
const chosenPath=assign('profileSelectedPath','directOrganizePaths[directOrganizeChosen[0]]',910,122);
const browseExternal=filePicker('profileSelectedPath',920,130);
const missing=note('No saved presets in this folder',
  '"No profile_*.json files found inside " ++ settingsFolder ++ "\\n\\nChoose Browse elsewhere, or Configure manually."',930,138);

link('354','onComplete',modeRoute,'4');
link(modeRoute,'onPositive',whichOrganize);
link(modeRoute,'onNegative','4');
link(whichOrganize,'onPositive',settingFolder);
link(whichOrganize,'onNegative',chooseExternal);
link(chooseExternal,'onPositive',browseExternal);
link(chooseExternal,'onNegative','4');
link(settingFolder,'onComplete',createFolder);
link(createFolder,'onComplete',getFiles);
link(getFiles,'onComplete',clearPaths);
link(clearPaths,'onComplete',clearLabels);
link(clearLabels,'onComplete',filesLoop);
link(filesLoop,'onEachElement',fileMatch);
link(fileMatch,'onPositive',appendPath);
link(fileMatch,'onNegative',filesLoop);
link(appendPath,'onComplete',appendLabel);
link(appendLabel,'onComplete',filesLoop);
link(filesLoop,'onComplete',haveFiles);
link(haveFiles,'onPositive',chooseFile);
link(haveFiles,'onNegative',missing);
link(missing,'onComplete',modeRoute);
link(chooseFile,'onPositive',chosenPath);
link(chooseFile,'onNegative',modeRoute);
link(chosenPath,'onComplete','226');
link(browseExternal,'onPositive','226');
link(browseExternal,'onNegative',modeRoute);

// Decode first; do not trust source path embedded in arbitrary JSON files.
const validOrganizeEnvelope=decision(
  'type(profileData) = "array" && (#profileData = 6 || #profileData = 8) && type(profileData[1]) = "string" && #profileData[1] > 0',940,146);
const badOrganize=note('Invalid sorting preset',
  '"This JSON is not a supported sorting preset. No files were changed. Select another preset or configure manually."',950,154);
const assignSource=assign('sourceFolder','profileData[1]',960,162);
const defaultDestination=assign('destinationRoot','sourceFolder',962,164);
const defaultScope=assign('sortScope','0',964,166);
const forbiddenSource=decision(
  'sourceFolder = storage("primary", "SmartOrganizer") || substr(sourceFolder, 0, #storage("primary", "SmartOrganizer") + 1) = storage("primary", "SmartOrganizer") ++ "/" || sourceFolder = storage("primary", "Android") || substr(sourceFolder, 0, #storage("primary", "Android") + 1) = storage("primary", "Android") ++ "/"',970,170);
const badSource=note('Unsafe preset source',
  '"Saved preset points inside protected SmartOrganizer or Android storage. Choose another source folder manually."',980,178);
const sourceExists=add(1174,990,186,{path:'sourceFolder'},{varType:'presetSourceType'});
sourceExists.raw.continuity=integerBox(0);
const sourceIsFolder=decision('presetSourceType = 2',1000,194);
const staleSource=note('Saved source folder unavailable',
  '"The source folder in this preset is missing or cannot be accessed. Select a source folder manually."',1010,202);
link('229','onComplete',validOrganizeEnvelope,'230');
link(validOrganizeEnvelope,'onPositive',assignSource);
link(validOrganizeEnvelope,'onNegative',badOrganize);
link(badOrganize,'onComplete',modeRoute);
link(assignSource,'onComplete',defaultDestination);
link(defaultDestination,'onComplete',defaultScope);
link(defaultScope,'onComplete',forbiddenSource);
link(forbiddenSource,'onPositive',badSource);
link(forbiddenSource,'onNegative',sourceExists);
link(badSource,'onComplete','4');
link(sourceExists,'onPositive',sourceIsFolder);
link(sourceExists,'onNegative',staleSource);
link(sourceIsFolder,'onPositive','230');
link(sourceIsFolder,'onNegative',staleSource);
link(staleSource,'onComplete','4');
// Old failure fallback would have skipped source-folder selection and opened
// naming settings with an undefined sourceFolder. Correct that.
link('227','onComplete',modeRoute,'5');
link('231','onComplete',modeRoute,'5');
field(block('231'),'message',
  '"This JSON does not match the required format for this menu, or contains unsafe settings. Choose another saved preset or start manually."');

// ---------------------------- 06 ----------------------------------
const sixMode=choice('"06 | Load saved duplicate preset"',
  '["Saved presets in Settings/06", "Browse elsewhere for a JSON file", "Configure manually"]',
  'dupDirectRoute',1060,10);
field(block('365'),'value','0'); // reuse old YES branch, direct load does not invoke the later chooser
const sixDefault=decision('dupDirectRoute[0] = 0',1080,26);
const sixExternal=decision('dupDirectRoute[0] = 1',1090,34);
const sixDir=assign('dupSettingsFolder',
  'storage("primary", "SmartOrganizer/Settings/06")',1100,42);
const sixMk=add(1066,1110,50,{path:'dupSettingsFolder'});
const sixList=add(1064,1120,58,{path:'dupSettingsFolder',types:'1',recursive:'0'},
  {varFiles:'dupDirectCandidates'});
const sixClearPaths=assign('dupDirectPaths','[]',1130,66);
const sixClearLabels=assign('dupDirectLabels','[]',1140,74);
const sixEach=add(1073,1150,82,{container:'dupDirectCandidates'},{varEntryValue:'dupDirectCandidate'});
const sixMatch=decision('matches(split(dupDirectCandidate,"/")[-1], "^dup_profile_.*\\\\.json$") != null',1160,90);
const sixAppendPath=add(1009,1170,98,{value:'dupDirectCandidate'},{varArray:'dupDirectPaths'});
const sixAppendLabel=add(1009,1180,106,{value:'split(dupDirectCandidate,"/")[-1]'},{varArray:'dupDirectLabels'});
const sixFound=decision('#dupDirectPaths > 0',1190,114);
const sixSelect=choice('"06 | Settings presets"','dupDirectLabels','dupDirectChosen',1200,122);
const sixPicked=assign('dupSelectedProfilePath','dupDirectPaths[dupDirectChosen[0]]',1210,130);
const sixBrowser=filePicker('dupSelectedProfilePath',1220,138);
const sixNoProfiles=note('No saved 06 presets',
  '"No dup_profile_*.json files found inside SmartOrganizer/Settings/06. Browse another location or configure manually."',1230,146);
link('365','onComplete',sixMode,'263');
link(sixMode,'onPositive',sixDefault);
link(sixMode,'onNegative','263');
link(sixDefault,'onPositive',sixDir);
link(sixDefault,'onNegative',sixExternal);
link(sixExternal,'onPositive',sixBrowser);
link(sixExternal,'onNegative','263');
link(sixDir,'onComplete',sixMk);
link(sixMk,'onComplete',sixList);
link(sixList,'onComplete',sixClearPaths);
link(sixClearPaths,'onComplete',sixClearLabels);
link(sixClearLabels,'onComplete',sixEach);
link(sixEach,'onEachElement',sixMatch);
link(sixMatch,'onPositive',sixAppendPath);
link(sixMatch,'onNegative',sixEach);
link(sixAppendPath,'onComplete',sixAppendLabel);
link(sixAppendLabel,'onComplete',sixEach);
link(sixEach,'onComplete',sixFound);
link(sixFound,'onPositive',sixSelect);
link(sixFound,'onNegative',sixNoProfiles);
link(sixNoProfiles,'onComplete',sixMode);
link(sixSelect,'onPositive',sixPicked);
link(sixSelect,'onNegative',sixMode);
link(sixPicked,'onComplete','396');
link(sixBrowser,'onPositive','396');
link(sixBrowser,'onNegative',sixMode);
// Preset payload [3, dupRoot, excludedDirs] includes the scan root, so a
// FilePick directory dialog is not needed when loading it.
const validSixEnvelope=decision(
  'type(dupPresetData) = "array" && #dupPresetData = 3 && dupPresetData[0] = 3 && type(dupPresetData[1]) = "string" && #dupPresetData[1] > 0 && type(dupPresetData[2]) = "array"',1240,154);
const invalidSix=note('Invalid duplicate preset',
  '"This file is not a compatible 06 preset. No files changed."',1250,162);
const savedDupRoot=assign('dupRoot','dupPresetData[1]',1260,170);
const badDupRoot=decision(view(block('264').raw.expression),1270,178);
const badDupNotice=note('Unsafe scan folder',
  '"This 06 preset refers to a protected folder. Choose a different preset or configure manually."',1280,186);
const scanExists=add(1174,1290,194,{path:'dupRoot'},{varType:'dupPresetRootType'});
scanExists.raw.continuity=integerBox(0);
const scanIsFolder=decision('dupPresetRootType = 2',1300,202);
const staleScan=note('Saved scan folder unavailable',
  '"The directory stored in this preset is missing. Choose a scan folder manually."',1310,210);
link('398','onComplete',validSixEnvelope,'399');
link(validSixEnvelope,'onPositive',savedDupRoot);
link(validSixEnvelope,'onNegative',invalidSix);
link(invalidSix,'onComplete',sixMode);
link(savedDupRoot,'onComplete',badDupRoot);
link(badDupRoot,'onPositive',badDupNotice);
link(badDupRoot,'onNegative',scanExists);
link(badDupNotice,'onComplete',sixMode);
link(scanExists,'onPositive',scanIsFolder);
link(scanExists,'onNegative',staleScan);
link(scanIsFolder,'onPositive','399');
link(scanIsFolder,'onNegative',staleScan);
link(staleScan,'onComplete','263');
// Original corrupted/read-failure paths assumed dupRoot selected already.
// A manually rejected saved preset must not leave its exclusions active.
const clearRejectedExclusions=assign('dupExclusions','[]',1325,226);
link('406','onNegative',clearRejectedExclusions,'372');
link(clearRejectedExclusions,'onComplete','372');
link('407','onComplete',sixMode,'372');
link('408','onComplete',sixMode,'372');

// During direct load Settings/06 is established by the direct-list branch.
// If the user browses elsewhere, establish the same directory before reading,
// so manual corrections and later preset saves still use numbered folders.
const sixBrowseSettings=assign('dupSettingsFolder',
  'storage("primary", "SmartOrganizer/Settings/06")',1320,218);
link(sixExternal,'onPositive',sixBrowseSettings,sixBrowser.id);
link(sixBrowseSettings,'onComplete',sixBrowser);

// Make invalid-source fallbacks enter the same safe manual flow. They can use
// the 06 folder because #367 still initializes it after selecting the source.

// Original file move, write, hash and exclusion blocks must be untouched.
const before=toModel(new Uint8Array(raw));
for(const oldB of before.blocks) {
  const current=block(oldB.id);
  if([1067,1070].includes(oldB.typeId) && view(oldB.raw.sourcePath)!==view(current.raw.sourcePath))
    stop('File move or file write block changed unexpectedly: '+oldB.id);
}
function verify(stage:string,model:typeof m) {
  if(model.version!==115||model.blocks.length<=418||model.connections.length<=571)stop(stage+': unexpected counts');
  const idSet=new Set(model.blocks.map(b=>b.id));
  if(idSet.size!==model.blocks.length)stop(stage+': duplicate block id');
  const ports=new Set<string>();
  const adjacency=new Map<string,string[]>();
  for(const c of model.connections){
    const key=c.from+':'+c.port;
    if(ports.has(key))stop(stage+': duplicate outgoing port '+key);
    ports.add(key);
    if(!idSet.has(c.from)||!idSet.has(c.to))stop(stage+': dangling edge '+key+' -> '+c.to);
    adjacency.set(c.from,[...(adjacency.get(c.from)??[]),c.to]);
  }
  const reachable=new Set(['1']);const pending=['1'];
  for(let i=0;i<pending.length;i++)for(const t of adjacency.get(pending[i])??[])if(!reachable.has(t)){reachable.add(t);pending.push(t);}
  if(reachable.size!==model.blocks.length)stop(stage+': unreachable '+model.blocks.filter(b=>!reachable.has(b.id)).map(b=>b.id).join(','));
  const issues=validateModel(model),findings=lintFlow(model);
  if(issues.length||findings.length)stop(stage+': invalid model\n'+issues.join('\n')+'\n'+formatFindings(findings));
  console.log(`${stage}: ${model.blocks.length} blocks / ${model.connections.length} edges; 0 lint findings; ${reachable.size} reachable`);
}
verify('Patched',m);
const result=Buffer.from(fromModel(m));const reloaded=toModel(new Uint8Array(result));
verify('Export/reimport',reloaded);
if(!result.equals(Buffer.from(fromModel(reloaded))))stop('Output is not byte-exact roundtrippable');
writeFileSync(output,result,{flag:'wx'});
console.log('SUCCESS:',output);
console.log('Try saved: lists profile JSON files directly from Settings/01, /02 or /06.');
console.log('Browse elsewhere is optional and uses file (not directory) picking.');
console.log('Existing folder picker remains only for manual source selection.');
console.log('TEST ONLY: use disposable files; cancel final move preview.');
