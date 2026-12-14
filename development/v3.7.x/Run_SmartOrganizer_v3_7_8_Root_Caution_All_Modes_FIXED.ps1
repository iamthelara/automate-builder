# SmartOrganizer v3.7.8 FIXED — preserve the 50K-limit initialization chain.
# Single-file PowerShell 7 builder; embeds TypeScript source. No ZIP.
# Requires the v3.7.7 native .flo on Desktop. Does NOT overwrite it.
[CmdletBinding()]
param([string]$InputFlow = '', [string]$Builder = '')
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
if ([string]::IsNullOrWhiteSpace($Builder)) {
    $Builder = Join-Path $desktop 'AutomateWebBuilder'
}
if (!(Test-Path -LiteralPath (Join-Path $Builder '.git'))) {
    throw "AutomateWebBuilder not found: $Builder"
}
$tsx = Join-Path $Builder 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "Missing local tsx runner. Run npm ci in $Builder first."
}
$node = (Get-Command node -ErrorAction Stop).Source
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $InputFlow = Join-Path $desktop 'SmartOrganizer-v3_7_7-ROOT-CAUTION-PROTECTED-EXCLUSIONS-TEST.flo'
}
if (!(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot find native v3.7.7 .flo: $InputFlow. Supply -InputFlow with its full path."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$output = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_7_8-ROOT-CAUTION-ALL-MODES-TEST.flo'
if (Test-Path -LiteralPath $output) {
    throw "Output already exists. Refusing to overwrite: $output"
}
$tsDest = Join-Path $Builder 'SmartOrganizer_v3_7_8_Root_Caution_Modes_01_02_FIXED.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_7_8-FIXED-build-log.txt'
$source = @'
/**
 * SmartOrganizer v3.7.8 — root-storage caution for 01/02 (FIXED TEST).
 *
 * Source: native v3.7.7 ROOT-CAUTION-PROTECTED-EXCLUSIONS-TEST.flo.
 * Modes 01 / 02 now match the protective root-scanning UX of mode 05:
 *   - Full-primary-root confirmation: PROCEED WITH CAUTION / Choose another folder.
 *   - Mandatory exclusion picker showing direct child folders with Android and
 *     SmartOrganizer preselected; user can add other excluded folders.
 *   - Unchecking either protected folder triggers a reselect-or-cancel dialog.
 *   - After a valid choice, merge mandatory protections with existing exclusions
 *     and confirm them BEFORE any scan / move.
 *   - Disallow directly selecting Android or SmartOrganizer subtrees as a source.
 * Correctly preserves v3.7.5 50K-limit initialization chain before #162.
 * Mode 05 is UNCHANGED. The existing organizer queue traversal already prunes
 * excluded directories before recursively listing their contents.
 *
 * No input is overwritten. Native lint/round-trip verification runs on Windows.
 * Android runtime must be tested on disposable data before real moves.
 */
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { resolve,dirname,join } from 'node:path';
import { toModel,fromModel,createBlock,connect,validateModel,type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression,variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow,formatFindings } from './src/flo/lint';

const outputName='SmartOrganizer-v3_7_8-ROOT-CAUTION-ALL-MODES-TEST.flo';
const provided=process.argv[2];
function fail(s:string):never { throw Error('STOP: '+s+'\nOriginal .flo remains untouched.'); }
if(!provided||!provided.toLowerCase().endsWith('.flo')||!existsSync(provided))
  fail('Supply native v3.7.7 .flo as input.');
const input=resolve(provided),output=join(dirname(input),outputName);
if(input.toLowerCase()===output.toLowerCase()||existsSync(output))
  fail('Refusing to overwrite existing file: '+output);
const originalBytes=Buffer.from(readFileSync(input));
const baseline=toModel(new Uint8Array(originalBytes));
if(baseline.version!==115||baseline.blocks.length<489||baseline.connections.length<674)
  fail(`Unexpected native graph v${baseline.version}, ${baseline.blocks.length} blocks, ${baseline.connections.length} connections.`);
if(!originalBytes.equals(Buffer.from(fromModel(baseline))))
  fail('Input .flo did not round-trip byte-for-byte through the installed builder.');
const model=toModel(new Uint8Array(originalBytes));
const by=new Map(model.blocks.map(b=>[b.id,b]));
const oldBlockMap=new Map(baseline.blocks.map(b=>[b.id,b]));
const oldEdges=new Map(baseline.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
const added:string[]=[],edits:Array<{id:string;field:string;before:string;after:string}>=[];
const rerouted=new Set<string>();
const show=(v:unknown):string=>v==null?'':renderExpression(v as never);
function known(id:string,type?:number):Block {
  const b=by.get(id);if(!b||(type&&b.typeId!==type))fail(`Expected block #${id} with type ${type}`);
  return b;
}
function create(type:number,x:number,y:number):Block {
  const b=createBlock(model,type,x,y);if(by.has(b.id))fail('Duplicate allocated block ID '+b.id);
  by.set(b.id,b);added.push(b.id);return b;
}
function expr(b:Block,field:string,value:string):void {
  if(fieldKind(b.typeId,field)!=='expression')fail(`Invalid expression field #${b.id}.${field}`);
  b.raw[field]=parseExpression(value);
}
function varArg(b:Block,field:string,name:string):void {
  if(fieldKind(b.typeId,field)!=='variable')fail(`Invalid variable field #${b.id}.${field}`);
  b.raw[field]=variableRef(name);
}
function edit(id:string,field:string,before:string,after:string):void {
  const b=known(id);if(fieldKind(b.typeId,field)!=='expression')fail(`Invalid edit #${id}.${field}`);
  const current=show(b.raw[field]);
  if(current!==before)fail(`Unexpected input expression at #${id}.${field}:\n${current}\nExpected:\n${before}`);
  b.raw[field]=parseExpression(after);edits.push({id,field,before,after});
  console.log(`Edited #${id}.${field}`);
}
function link(from:string,port:string,to:string):void {
  if(!by.has(from)||!by.has(to))fail(`Unknown block in route ${from}/${port} -> ${to}`);
  const key=`${from}/${port}`;
  if(oldEdges.has(key))rerouted.add(key);
  connect(model,from,port,to);
}
function assign(name:string,value:string,x:number,y:number):Block {
  const b=create(1012,x,y);varArg(b,'variable',name);expr(b,'value',value);return b;
}
function decision(condition:string,x:number,y:number):Block {
  const b=create(1058,x,y);expr(b,'expression',condition);return b;
}
function confirm(title:string,message:string,positive:string,negative:string,x:number,y:number):Block {
  const b=create(1053,x,y);
  for(const [k,v] of Object.entries({startActivity:'1',title,message,positive,negative}))expr(b,k,v);
  return b;
}
function listDirs(path:string,name:string,x:number,y:number):Block {
  const b=create(1064,x,y);expr(b,'path',path);
  const original=known('9',1064);b.raw.types=original.raw.types;b.raw.recursive=original.raw.recursive;
  varArg(b,'varFiles',name);return b;
}
function foreach(container:string,entry:string,index:string,x:number,y:number):Block {
  const b=create(1073,x,y);expr(b,'container',container);
  varArg(b,'varEntryValue',entry);varArg(b,'varEntryIndex',index);return b;
}
function append(array:string,value:string,x:number,y:number):Block {
  const b=create(1009,x,y);varArg(b,'varArray',array);expr(b,'value',value);return b;
}
function picker(x:number,y:number):Block {
  const b=create(1052,x,y);
  expr(b,'startActivity','1');expr(b,'title','(organizeAction = 0 ? "01" : "02") ++ " | Exclude folders — protected items must stay selected"');
  expr(b,'choiceTitles','rootSafetyLabels');expr(b,'multiselect','1');
  expr(b,'noselect','1');expr(b,'sort','0');expr(b,'preselected','rootSafetyDefaultIndices');
  varArg(b,'varSelectedIndices','rootSafetyIndices');return b;
}

// v3.7.5 inserted two 50K scan-limit INITIALIZERS in front of #162.
// Therefore #160 negative and #161 positive no longer link directly to #162.
// Preserve the ACTUAL existing initializer chain: after root exclusions, we
// must enter it so scanMaxFiles/scanMaxFolders are set before scanning begins.
// Do not disable structural checks: verify the 50K chain and other routes.
const originalScanEntry=oldEdges.get('161/onPositive');
const nonRootScanEntry=oldEdges.get('160/onNegative');
if(oldEdges.get('160/onPositive')!=='161'||
   !originalScanEntry || nonRootScanEntry!==originalScanEntry ||
   oldEdges.get('161/onNegative')!=='2'||
   oldEdges.get('209/onPositive')!=='210'||oldEdges.get('209/onNegative')!=='211'||
   oldEdges.get('210/onComplete')!=='2') {
  fail('Unexpected 01/02 routes. Actual: '+
       ['160/onPositive','160/onNegative','161/onPositive','161/onNegative',
        '209/onPositive','209/onNegative','210/onComplete']
       .map(k=>k+'='+String(oldEdges.get(k))).join('; '));
}
if(originalScanEntry==='162') {
  fail('The expected v3.7.5 50K initializer chain is missing; refusing to skip safety limits.');
}
// These blocks are created by the v3.7.5 overflow-only limit builder. They
// are REQUIRED to initialize the per-run counters. Check both their names,
// values, and order before changing the root-confirmation branch.
const scanFilesInit=known(originalScanEntry,1012);
const foldersInitId=oldEdges.get(`${originalScanEntry}/onComplete`);
if(!foldersInitId)fail('Missing scan file-limit initializer completion route.');
const scanFoldersInit=known(foldersInitId,1012);
if(show(scanFilesInit.raw.variable)!=='scanMaxFiles'||
   show(scanFilesInit.raw.value)!=='50000'||
   show(scanFoldersInit.raw.variable)!=='scanMaxFolders'||
   show(scanFoldersInit.raw.value)!=='5000'||
   oldEdges.get(`${foldersInitId}/onComplete`)!=='162') {
  fail('Unexpected scan-limit initializer chain: '+
       `${originalScanEntry}(variable=${show(scanFilesInit.raw.variable)}, value=${show(scanFilesInit.raw.value)}) -> `+
       `${foldersInitId}(variable=${show(scanFoldersInit.raw.variable)}, value=${show(scanFoldersInit.raw.value)}) -> `+
       String(oldEdges.get(`${foldersInitId}/onComplete`))+
       '. Refusing to bypass initialized 50K limits.');
}
console.log(`Preserving 01/02 scan initializer: #${originalScanEntry} -> #${foldersInitId} -> #162`);
if(show(known('160',1058).raw.expression)!=='replaceAll(sourceFolder, "/+$", "") = storage("primary")')
  fail('Unexpected source-root predicate at #160.');
const originalRootMessage='"You selected the entire internal storage. This may scan thousands of files.\\n\\nProtected folders (Android, DCIM, app folders, already-organized categories) will not be entered. Selected exclusions will be pruned.\\n\\nContinue with a limited, one-folder-at-a-time scan?"';
edit('161','title','"SAFETY | Full internal storage"','(organizeAction = 0 ? "01" : "02") ++ " | Full storage — proceed with caution"');
edit('161','message',originalRootMessage,
  '"You selected all internal storage. Scanning could take significant time and memory. Before proceeding, review exclusions; Android and SmartOrganizer MUST remain excluded. Their subfolders will not be traversed. No files will be moved until you approve the final sorting preview."');
edit('161','positive','"Continue safely"','"PROCEED WITH CAUTION"');
edit('161','negative','"Cancel"','"Choose another folder"');
link('161','onNegative','4');
// Direct selection of Android/SmartOrganizer or their subtrees is prohibited.
edit('209','expression',
  'sourceFolder = organizerManagedRoot || substr(sourceFolder, 0, #organizerManagedRoot + 1) = organizerManagedRoot ++ "/"',
  'sourceFolder = organizerManagedRoot || substr(sourceFolder, 0, #organizerManagedRoot + 1) = organizerManagedRoot ++ "/" || sourceFolder = storage("primary", "Android") || substr(sourceFolder, 0, #storage("primary", "Android") + 1) = storage("primary", "Android") ++ "/"');
edit('210','message',
  '"SmartOrganizer contains your history and saved settings. Please choose a different source folder. No files were touched."',
  '"Android system/app storage and SmartOrganizer settings/history are protected. Choose a different source folder. Nothing was modified."');

// The protected-root picker is shown ONLY after #161 positive. We do not
// interfere with normal 01/02 source selections or their existing exclusion
// browser, preset handling, folder traversal, limits or sorting previews.
const scanTop=listDirs('sourceFolder','rootSafetyFolders',2300,40);
const mandatory=assign('rootSafetyMandatory',
  '[storage("primary", "Android"), storage("primary", "SmartOrganizer")]',2320,40);
const labels=assign('rootSafetyLabels','[]',2340,40);
const selected=assign('rootSafetyDefaultIndices','[]',2360,40);
const present=assign('rootSafetyProtectedPresent','[]',2380,40);
const each=foreach('rootSafetyFolders','rootSafetyItem','rootSafetyIndex',2400,40);
const makeLabel=append('rootSafetyLabels','split(rootSafetyItem, "/")[-1]',2420,40);
const isMandatory=decision('contains(rootSafetyMandatory, rootSafetyItem)',2440,40);
const addPresent=append('rootSafetyProtectedPresent','rootSafetyItem',2460,40);
const shouldPreselect=decision('contains(rootSafetyMandatory, rootSafetyItem) || contains(excludedFolders, rootSafetyItem)',2480,40);
const addPreselected=append('rootSafetyDefaultIndices','rootSafetyIndex',2500,40);
const haveDirs=decision('#rootSafetyFolders > 0',2520,40);
const choice=picker(2540,40);
const picked=assign('rootSafetyPicked','sift(rootSafetyFolders, rootSafetyIndices)',2560,40);
const invalid=decision('#except(rootSafetyProtectedPresent, rootSafetyPicked) > 0',2580,40);
const protectWarning=confirm('"Protected exclusion removed"',
  '"Android and SmartOrganizer must remain excluded. This selection was not accepted. Choose Re-select to restore both protected checkboxes, or cancel the scan. No files were moved."',
  '"Re-select folders"','"Cancel scan"',2600,40);
const merge=assign('excludedFolders','union(except(excludedFolders, rootSafetyFolders), rootSafetyPicked)',2620,40);
const alwaysExclude=assign('excludedFolders','union(excludedFolders, rootSafetyMandatory)',2640,40);
const finalReview=confirm('(organizeAction = 0 ? "01" : "02") ++ " | Root scan exclusion review"',
  '"Source: " ++ sourceFolder ++ "\\nDestination: " ++ destinationRoot ++ "\\n\\nProtected: Android and SmartOrganizer\\nExcluded folders (" ++ #excludedFolders ++ "):\\n" ++ join(excludedFolders, "\\n") ++ "\\n\\nProceed to scanning? The final move preview will appear later."',
  '"Start safe scan"','"Cancel scan"',2660,40);

link('161','onPositive',scanTop.id);
link(scanTop.id,'onComplete',mandatory.id);
link(mandatory.id,'onComplete',labels.id);
link(labels.id,'onComplete',selected.id);
link(selected.id,'onComplete',present.id);
link(present.id,'onComplete',each.id);
link(each.id,'onEachElement',makeLabel.id);
link(each.id,'onComplete',haveDirs.id);
link(makeLabel.id,'onComplete',isMandatory.id);
link(isMandatory.id,'onPositive',addPresent.id);
link(isMandatory.id,'onNegative',shouldPreselect.id);
link(addPresent.id,'onComplete',shouldPreselect.id);
link(shouldPreselect.id,'onPositive',addPreselected.id);
link(shouldPreselect.id,'onNegative',each.id);
link(addPreselected.id,'onComplete',each.id);
link(haveDirs.id,'onPositive',choice.id);
// A volume with no subfolders still requires the root protections. No picker
// with empty choices is shown; review the mandatory exclusions directly.
link(haveDirs.id,'onNegative',alwaysExclude.id);
link(choice.id,'onPositive',picked.id);
link(choice.id,'onNegative','2');
link(picked.id,'onComplete',invalid.id);
link(invalid.id,'onPositive',protectWarning.id);
link(invalid.id,'onNegative',merge.id);
link(protectWarning.id,'onPositive',choice.id);
link(protectWarning.id,'onNegative','2');
link(merge.id,'onComplete',alwaysExclude.id);
link(alwaysExclude.id,'onComplete',finalReview.id);
// IMPORTANT: Do not jump to #162; that bypasses the v3.7.5 50K initializers.
link(finalReview.id,'onPositive',originalScanEntry);
link(finalReview.id,'onNegative','2');

// Validate native graph and prove only intended changes occurred. Reverting
// all added blocks, altered fields, routes, nextId and order must reproduce
// the user's input file byte-for-byte.
function verify(candidate:typeof model,label:string):void {
  if(candidate.version!==baseline.version||candidate.blocks.length!==baseline.blocks.length+added.length)
    fail(`${label}: unexpected native format or block count`);
  const expectedEdges=oldEdges.size+candidate.connections.filter(e=>!oldEdges.has(`${e.from}/${e.port}`)).length;
  if(candidate.connections.length!==expectedEdges)
    fail(`${label}: unexpected connection count`);
  const ids=new Set(candidate.blocks.map(b=>b.id));
  if(ids.size!==candidate.blocks.length)fail(label+': duplicated IDs');
  const adjacency=new Map([...ids].map(x=>[x,[] as string[]]));
  for(const e of candidate.connections){
    if(!ids.has(e.from)||!ids.has(e.to))fail(`${label}: dangling edge ${e.from}/${e.port} -> ${e.to}`);
    adjacency.get(e.from)!.push(e.to);
  }
  const seen=new Set<string>(['1']),q=['1'];
  for(let i=0;i<q.length;i++)for(const to of adjacency.get(q[i])??[])if(!seen.has(to)){seen.add(to);q.push(to);}
  if(seen.size!==candidate.blocks.length)
    fail(`${label}: unreachable blocks: `+candidate.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id).join(','));
  const issues=validateModel(candidate),lint=lintFlow(candidate);
  if(issues.length||lint.length)fail(`${label}: ${issues.length} validation errors; ${lint.length} lint findings:\n`+issues.join('\n')+'\n'+formatFindings(lint));
  for(const [key,originalTarget] of oldEdges){
    const current=candidate.connections.find(e=>`${e.from}/${e.port}`===key);
    if(!current)fail(`${label}: removed original edge ${key}`);
    if(current.to!==originalTarget&&!rerouted.has(key))fail(`${label}: unexpected reroute ${key}`);
  }
  for(const edit of edits){
    const b=candidate.blocks.find(b=>b.id===edit.id);
    if(!b||show(b.raw[edit.field])!==edit.after)fail(`${label}: changed expression missing at #${edit.id}.${edit.field}`);
  }
  const restored=toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
  const rmap=new Map(restored.blocks.map(b=>[b.id,b]));
  for(const edit of edits){
    const r=rmap.get(edit.id),old=oldBlockMap.get(edit.id);
    if(!r||!old)fail(`${label}: unable to undo edit #${edit.id}`);
    r.raw[edit.field]=old.raw[edit.field];
  }
  restored.blocks=baseline.blocks.map(b=>rmap.get(b.id)!);
  const rlinks=new Map(restored.connections.map(e=>[`${e.from}/${e.port}`,e]));
  restored.connections=baseline.connections.map(e=>{
    const c=rlinks.get(`${e.from}/${e.port}`);
    if(!c)fail(`${label}: edge lost ${e.from}/${e.port}`);
    c.to=e.to;return c;
  });
  restored.nextId=baseline.nextId;restored.order=[...baseline.order];
  if(!originalBytes.equals(Buffer.from(fromModel(restored))))
    fail(`${label}: strict byte-for-byte source preservation proof failed.`);
  console.log(`${label}: ${candidate.blocks.length} blocks / ${candidate.connections.length} links; reachable, lint-clean, reversible.`);
}
verify(model,'Patch');
const outBytes=Buffer.from(fromModel(model));
const imported=toModel(new Uint8Array(outBytes));
verify(imported,'Export/reimport');
if(!outBytes.equals(Buffer.from(fromModel(imported))))fail('Export/reimport changed the output bytes.');
writeFileSync(output,outBytes,{flag:'wx'});
console.log('\nSUCCESS: '+output);
console.log('Modes 01 and 02 now have root-scan caution and protected exclusions, with 50K initializers preserved.');
console.log('Mode 05 was not modified. Original v3.7.7 input was preserved.');
console.log('Android validation still required. Test using disposable folders before moving real files.');
'@
[System.IO.File]::WriteAllText($tsDest, $source, [System.Text.UTF8Encoding]::new($false))
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $output" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $node $tsx $tsDest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Native v3.7.8 build failed. Examine: $log"
    }
    if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
        throw "Builder exited without producing the expected .flo. Examine: $log"
    }
    Write-Host "`nSUCCESS: $output" -ForegroundColor Green
    Write-Host "Modes 01 and 02 updated; 50K initializers and mode 05 preserved. Test disposable files first." -ForegroundColor Yellow
}
finally {
    Pop-Location
}