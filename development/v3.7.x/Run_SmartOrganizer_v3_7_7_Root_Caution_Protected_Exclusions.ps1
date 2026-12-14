# SmartOrganizer v3.7.7: full-storage caution and protected exclusion selection.
# Single-file PowerShell 7 builder, no ZIP and no prior patches required.
# Uses v3.7.6 native FLO already on Desktop. Original is not overwritten.
[CmdletBinding()]
param([string]$InputFlow = '', [string]$Builder = '')
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
if ([string]::IsNullOrWhiteSpace($Builder)) { $Builder = Join-Path $desktop 'AutomateWebBuilder' }
if (!(Test-Path -LiteralPath (Join-Path $Builder '.git'))) {
    throw "AutomateWebBuilder checkout missing: $Builder"
}
$tsx = Join-Path $Builder 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "Missing tsx runner. Run npm ci in $Builder first."
}
$node = (Get-Command node -ErrorAction Stop).Source
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $InputFlow = Join-Path $desktop 'SmartOrganizer-v3_7_6-LIVE-PROGRESS-TEST.flo'
}
if (!(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Cannot find native v3.7.6 FLO: $InputFlow. Supply -InputFlow with the exact path."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$output = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_7_7-ROOT-CAUTION-PROTECTED-EXCLUSIONS-TEST.flo'
if (Test-Path -LiteralPath $output) {
    throw "Refusing to overwrite existing output: $output"
}
$tsDest = Join-Path $Builder 'SmartOrganizer_v3_7_7_Root_Caution_Protected_Exclusions.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_7_7-build-log.txt'
$stage = @'
/**
 * SmartOrganizer v3.7.7 — full-storage caution and protected exclusions (TEST).
 *
 * Input:  v3.7.6-LIVE-PROGRESS-TEST.flo (native Automate v115).
 * Output: v3.7.7-ROOT-CAUTION-PROTECTED-EXCLUSIONS-TEST.flo
 *
 * Menu 05 only:
 * - On selecting the PRIMARY internal-storage root, offer a deliberate
 *   PROCEED WITH CAUTION or choose-another-folder decision.
 * - Require the exclusion picker for root scans. Preselect both Android and
 *   SmartOrganizer if present, never allow either to be unchecked silently.
 * - If an essential exclusion is unchecked, show a warning with a route back
 *   to the picker or cancel scan. No file move can occur on that branch.
 * - Crucially, the original recursive FileList enumerated even excluded
 *   Android subtrees. For full-primary-root scans, list root files and then
 *   recursively list only allowed TOP-LEVEL subfolders. Excluded/protected
 *   top-level folders are not entered by FileList.
 * - Normal subfolder scanning, 50K limits, progress notifications, previews,
 *   SHA-256 verification and Undo are otherwise unchanged.
 *
 * Native import and Android runtime must still be tested. No input overwritten.
 */
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {toModel,fromModel,createBlock,connect,validateModel,type Block} from './src/flo/model';
import {parseExpression} from './src/flo/exprparse';
import {renderExpression,variableRef} from './src/flo/expr';
import {fieldKind} from './src/flo/blocks';
import {lintFlow,formatFindings} from './src/flo/lint';

const outputName='SmartOrganizer-v3_7_7-ROOT-CAUTION-PROTECTED-EXCLUSIONS-TEST.flo';
const provided=process.argv[2];
function fail(s:string):never {throw Error('STOP: '+s+'\nNo original flow was modified.');}
if(!provided||!provided.toLowerCase().endsWith('.flo')||!existsSync(provided))
 fail('Supply native SmartOrganizer v3.7.6 .flo as input.');
const input=resolve(provided),output=join(dirname(input),outputName);
if(input.toLowerCase()===output.toLowerCase()||existsSync(output))
 fail('Refusing to overwrite '+output);
const originalBytes=Buffer.from(readFileSync(input));
const baseline=toModel(new Uint8Array(originalBytes));
if(baseline.version!==115||baseline.blocks.length<489||baseline.connections.length<674)
 fail(`Expected v115 live-progress flow (at least 489 blocks, 674 edges), got v${baseline.version} / ${baseline.blocks.length} / ${baseline.connections.length}`);
if(!originalBytes.equals(Buffer.from(fromModel(baseline))))
 fail('Native input did not round-trip byte-for-byte. Check your AutomateWebBuilder version.');
const model=toModel(new Uint8Array(originalBytes));
const by=new Map(model.blocks.map(b=>[b.id,b]));
const oldEdges=new Map(baseline.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
const oldBlockMap=new Map(baseline.blocks.map(b=>[b.id,b]));
const added:string[]=[],edits:Array<{id:string;field:string;before:string;after:string}>=[];
const rerouted=new Set<string>();
function show(v:unknown):string{return v==null?'':renderExpression(v as never);}
function known(id:string,type?:number):Block {
 const b=by.get(id);if(!b||(type&&b.typeId!==type))fail('Wrong/missing block #'+id+' expected type '+type);
 return b;
}
function create(type:number,x:number,y:number):Block {
 const b=createBlock(model,type,x,y);
 if(by.has(b.id))fail('Native allocator reused an existing block ID: '+b.id);
 by.set(b.id,b);added.push(b.id);return b;
}
function expr(b:Block,key:string,value:string):void {
 if(fieldKind(b.typeId,key)!=='expression')fail(`Block ${b.id} field ${key} is not expression`);
 b.raw[key]=parseExpression(value);
}
function varArg(b:Block,key:string,name:string):void {
 if(fieldKind(b.typeId,key)!=='variable')fail(`Block ${b.id} field ${key} is not variable`);
 b.raw[key]=variableRef(name);
}
function edit(id:string,field:string,before:string,after:string):void {
 const b=known(id);if(fieldKind(b.typeId,field)!=='expression')fail('Invalid edit field '+id+'.'+field);
 const actual=show(b.raw[field]);
 if(actual!==before)fail(`Unexpected existing value at #${id}.${field}:\n${actual}\nExpected:\n${before}`);
 b.raw[field]=parseExpression(after);edits.push({id,field,before,after});
 console.log(`Edited #${id}.${field}`);
}
function link(from:string,port:string,to:string):void {
 if(!by.has(from)||!by.has(to))fail(`Unknown edge endpoint ${from}/${port}->${to}`);
 const key=`${from}/${port}`;if(oldEdges.has(key))rerouted.add(key);
 connect(model,from,port,to);
}
function variable(name:string,value:string,x:number,y:number):Block {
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
function listing(path:string,typesFrom:string,recursiveFrom:string,outputVar:string,x:number,y:number):Block {
 const b=create(1064,x,y);
 expr(b,'path',path);
 const refTypes=known(typesFrom,1064),refRecursive=known(recursiveFrom,1064);
 b.raw['types']=refTypes.raw['types'];
 b.raw['recursive']=refRecursive.raw['recursive'];
 varArg(b,'varFiles',outputVar);
 return b;
}
function foreach(container:string,entry:string,x:number,y:number,index?:string):Block {
 const b=create(1073,x,y);expr(b,'container',container);varArg(b,'varEntryValue',entry);
 if(index)varArg(b,'varEntryIndex',index);
 return b;
}
function append(arrayName:string,value:string,x:number,y:number):Block {
 const b=create(1009,x,y);varArg(b,'varArray',arrayName);expr(b,'value',value);return b;
}
// Verify the two key original branches before modifying anything.
if(oldEdges.get('264/onPositive')!=='265'||oldEdges.get('369/onComplete')!=='370'||
   oldEdges.get('373/onComplete')!=='374'||oldEdges.get('376/onComplete')!=='378')
 fail('The menu-05 root/exclusions routes differ from the verified v3.7.6 input.');
if(oldEdges.get('265/onComplete')!=='2')
 fail('Unsafe-root warning route changed unexpectedly.');
if(show(known('264',1058).raw.expression)!==
 'dupRoot = storage("primary") || dupRoot = storage("primary", "SmartOrganizer") || substr(dupRoot, 0, #storage("primary", "SmartOrganizer") + 1) = storage("primary", "SmartOrganizer") ++ "/" || dupRoot = storage("primary", "Android") || substr(dupRoot, 0, #storage("primary", "Android") + 1) = storage("primary", "Android") ++ "/"')
 fail('Block #264 source-root safety policy changed.');

// 1. Replace the single-button warning for a chosen PRIMARY ROOT with a
// double-choice confirmation. Keep Android/SmartOrganizer roots prohibited.
const rootCheck=decision('dupRoot = storage("primary")',1940,80);
const caution=confirm('"Select a smaller folder — or proceed with caution"',
 '"The whole internal storage was selected. This may contain tens of thousands of files. Android, SmartOrganizer, and any other folders you exclude will NOT be recursively entered during this root scan. You must review exclusions before scanning. Nothing moves without a later preview and confirmation."',
 '"PROCEED WITH CAUTION"','"Choose another folder"',1960,80);
link('264','onPositive',rootCheck.id);
link(rootCheck.id,'onPositive',caution.id);
link(rootCheck.id,'onNegative','265');
link(caution.id,'onPositive','367');
link(caution.id,'onNegative','263');
link('265','onComplete','263'); // protected folder -> reselect rather than home

// 2. Force mandatory exclusion selection when full primary root is chosen.
// In the standard narrower-folder path, preserve existing preset processing.
const forceExclusions=decision('dupRoot = storage("primary")',1940,110);
link('369','onComplete',forceExclusions.id);
link(forceExclusions.id,'onPositive','373');
link(forceExclusions.id,'onNegative','370');

// 3. Enumerate protected directories from the exact immediate-folder list.
// Keep the original order so DialogChoice selection indices match the paths.
const initIndices=variable('dupProtectedIndices','[]',1940,130);
const initPaths=variable('dupProtectedPaths','[]',1950,130);
const eachDir=foreach('dupImmediateFolders','dupProtectCandidate',1980,130,'dupProtectIndex');
const isProtected=decision('lowerCase(split(dupProtectCandidate, "/")[-1]) = "android" || lowerCase(split(dupProtectCandidate, "/")[-1]) = "smartorganizer"',2010,130);
const addIndex=append('dupProtectedIndices','dupProtectIndex',2040,130);
const addPath=append('dupProtectedPaths','dupProtectCandidate',2070,130);
link('373','onComplete',initIndices.id);
link(initIndices.id,'onComplete',initPaths.id);
link(initPaths.id,'onComplete',eachDir.id);
link(eachDir.id,'onEachElement',isProtected.id);
link(eachDir.id,'onComplete','374');
link(isProtected.id,'onPositive',addIndex.id);
link(isProtected.id,'onNegative',eachDir.id);
link(addIndex.id,'onComplete',addPath.id);
link(addPath.id,'onComplete',eachDir.id);
// Preserve the user's current picker: only add default preselection and label.
edit('375','title','"05 | Select excluded folders"','"05 | Exclude folders — keep protected items checked"');
const picker=known('375',1052);
if(picker.raw['preselected'])fail('Block #375 already has a preselection; inspect before patching.');
expr(picker,'preselected','dupProtectedIndices');
edits.push({id:'375',field:'preselected',before:'',after:'dupProtectedIndices'});
const exclusionRejected=decision('#except(dupProtectedPaths, dupExclusions) > 0',1950,155);
const reselect=confirm('"Protected exclusion removed"',
 '"Android and SmartOrganizer must stay excluded. Your selection was NOT accepted. Re-select with those folders checked, or cancel the scan. No files have been moved."',
 '"Re-select folders"','"Cancel scan"',1980,155);
link('376','onComplete',exclusionRejected.id);
link(exclusionRejected.id,'onPositive',reselect.id);
link(exclusionRejected.id,'onNegative','378');
link(reselect.id,'onPositive','375');
link(reselect.id,'onNegative','2');

// 4. Actually prune the forbidden top-level trees BEFORE recursive FileList
// when source is full internal storage. The original #286 recursively lists
// ALL children and only filters Android later, so merely ticking a checkbox
// would NOT be enough. Non-root scans retain the native #286 route.
const incoming=model.connections.filter(e=>e.to==='286');
if(incoming.length!==1)fail('Expected exactly one incoming edge to recursive FileList #286, found '+incoming.length);
const beforeRecursive=incoming[0];
if(!oldEdges.has(`${beforeRecursive.from}/${beforeRecursive.port}`))
 fail('Unexpected input edge to FileList #286.');
const isPrimaryRoot=decision('dupRoot = storage("primary")',1940,205);
link(beforeRecursive.from,beforeRecursive.port,isPrimaryRoot.id);
link(isPrimaryRoot.id,'onNegative','286');
const rootFiles=listing('dupRoot','286','373','dupFiles',1970,205);
const rootDirs=listing('dupRoot','373','373','dupTopFolders',2000,205);
const rootLoop=foreach('dupTopFolders','dupTopFolder',2030,205);
const skipDir=decision('contains(dupExclusions, dupTopFolder) || lowerCase(split(dupTopFolder, "/")[-1]) = "android" || lowerCase(split(dupTopFolder, "/")[-1]) = "smartorganizer" || lowerCase(split(dupTopFolder, "/")[-1]) = "duplicates" || lowerCase(split(dupTopFolder, "/")[-1]) = "ytdlnis"',2060,205);
const allowedSubtree=listing('dupTopFolder','286','286','dupTopFiles',2090,205);
const combineFiles=variable('dupFiles','concat(dupFiles, dupTopFiles)',2120,205);
link(isPrimaryRoot.id,'onPositive',rootFiles.id);
link(rootFiles.id,'onComplete',rootDirs.id);
link(rootDirs.id,'onComplete',rootLoop.id);
link(rootLoop.id,'onEachElement',skipDir.id);
link(rootLoop.id,'onComplete','287');
link(skipDir.id,'onPositive',rootLoop.id);
link(skipDir.id,'onNegative',allowedSubtree.id);
link(allowedSubtree.id,'onComplete',combineFiles.id);
link(combineFiles.id,'onComplete',rootLoop.id);

// 5. Check graph integrity, native validation, and strict byte-for-byte
// preservation after reversing ONLY our intended changes.
const beforeEdges=oldEdges.size;
function verify(candidate:typeof model,label:string):void {
 if(candidate.version!==115||candidate.blocks.length!==baseline.blocks.length+added.length)
  fail(`${label}: native version/block count mismatch.`);
 const expectedEdges=beforeEdges+candidate.connections.filter(e=>!oldEdges.has(`${e.from}/${e.port}`)).length;
 if(candidate.connections.length!==expectedEdges)
  fail(`${label}: connection count mismatch ${candidate.connections.length} expected ${expectedEdges}`);
 const ids=new Set(candidate.blocks.map(b=>b.id));
 if(ids.size!==candidate.blocks.length)fail(label+': duplicate IDs');
 const adjacency=new Map([...ids].map(x=>[x,[] as string[]]));
 for(const e of candidate.connections) {
  if(!ids.has(e.from)||!ids.has(e.to))fail(`${label}: dangling edge ${e.from}/${e.port}->${e.to}`);
  adjacency.get(e.from)!.push(e.to);
 }
 const seen=new Set<string>(['1']),q=['1'];
 for(let i=0;i<q.length;i++)for(const target of adjacency.get(q[i])??[])
  if(!seen.has(target)){seen.add(target);q.push(target);}
 if(seen.size!==candidate.blocks.length)
  fail(`${label}: unreachable blocks: `+candidate.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id).join(','));
 const errors=validateModel(candidate),warnings=lintFlow(candidate);
 if(errors.length||warnings.length)
  fail(`${label}: native validation ${errors.length} errors, ${warnings.length} lint findings:\n`+errors.join('\n')+'\n'+formatFindings(warnings));
 const edgeMap=new Map(candidate.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
 for(const [key,target] of oldEdges){
  if(!edgeMap.has(key))fail(`${label}: removed original connection ${key}`);
  if(edgeMap.get(key)!==target&&!rerouted.has(key))fail(`${label}: unexpectedly modified connection ${key}`);
 }
 for(const e of edits){
  const b=candidate.blocks.find(b=>b.id===e.id);
  if(!b||show(b.raw[e.field])!==e.after)fail(`${label}: failed to retain #${e.id}.${e.field}`);
 }
 const restored=toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
 const restoredMap=new Map(restored.blocks.map(b=>[b.id,b]));
 for(const e of edits) {
  const b=restoredMap.get(e.id),initial=oldBlockMap.get(e.id);
  if(!b||!initial)fail(label+': cannot restore '+e.id);
  if(e.before==='')delete b.raw[e.field];
  else b.raw[e.field]=initial.raw[e.field];
 }
 restored.blocks=baseline.blocks.map(b=>restoredMap.get(b.id)!);
 const links=new Map(restored.connections.map(e=>[`${e.from}/${e.port}`,e]));
 restored.connections=baseline.connections.map(e=>{
  const existing=links.get(`${e.from}/${e.port}`);
  if(!existing)fail(label+': missing original link '+e.from+'/'+e.port);
  existing.to=e.to;return existing;
 });
 restored.nextId=baseline.nextId;
 restored.order=[...baseline.order];
 if(!originalBytes.equals(Buffer.from(fromModel(restored))))
  fail(`${label}: byte-for-byte preservation proof failed.`);
 console.log(`${label}: ${candidate.blocks.length} blocks, ${candidate.connections.length} connections; native validation & lint clean; strict preservation proof OK.`);
}
verify(model,'Patch');
const encoded=Buffer.from(fromModel(model));
const reloaded=toModel(new Uint8Array(encoded));
verify(reloaded,'Export/reimport');
if(!encoded.equals(Buffer.from(fromModel(reloaded))))fail('Export/reimport bytes changed.');
writeFileSync(output,encoded,{flag:'wx'});
console.log('\nSUCCESS: '+output);
console.log('Root scan: PROCEED WITH CAUTION / Choose another folder.');
console.log('Android and SmartOrganizer preselected and cannot be silently unchecked.');
console.log('Root scanning PRUNES protected/excluded TOP-LEVEL trees before recursive listing.');
console.log('Test on disposable files. Do not move valuable files before Android verification.');

'@
# Embedded source stays beside AutomateWebBuilder src/flo for relative imports.
[System.IO.File]::WriteAllText($tsDest, $stage, [System.Text.UTF8Encoding]::new($false))
Write-Host "SOURCE: $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $output" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $node $tsx $tsDest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Native v3.7.7 build failed. Review: $log"
    }
    if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
        throw "Build process exited without creating: $output"
    }
    Write-Host "`nSUCCESS: $output" -ForegroundColor Green
    Write-Host 'Test on disposable files first. Cancel before moving real duplicates.' -ForegroundColor Yellow
}
finally {
    Pop-Location
}