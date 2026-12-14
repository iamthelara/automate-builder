# SmartOrganizer v3.7.9 — early full-root caution for menus 01/02.
# Self-contained single-file builder: includes TypeScript. No ZIP needed.
# Reads v3.7.8 from Desktop; creates v3.7.9 beside it, without overwrite.
[CmdletBinding()]
param([string]$InputFlow = '', [string]$Builder = '')
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
if ([string]::IsNullOrWhiteSpace($Builder)) {
    $Builder = Join-Path $desktop 'AutomateWebBuilder'
}
if (!(Test-Path -LiteralPath (Join-Path $Builder '.git'))) {
    throw "AutomateWebBuilder is missing: $Builder"
}
$tsx = Join-Path $Builder 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) {
    throw "tsx runner is missing: $tsx. Run npm ci in AutomateWebBuilder."
}
$node = (Get-Command node -ErrorAction Stop).Source
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $InputFlow = Join-Path $desktop 'SmartOrganizer-v3_7_8-ROOT-CAUTION-ALL-MODES-TEST.flo'
}
if (!(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Input native v3.7.8 .flo not found: $InputFlow"
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$out = Join-Path (Split-Path -Parent $InputFlow) 'SmartOrganizer-v3_7_9-EARLY-ROOT-CAUTION-ALL-MODES-TEST.flo'
if (Test-Path -LiteralPath $out) {
    throw "Output already exists; refusing to overwrite: $out"
}
$tsDest = Join-Path $Builder 'SmartOrganizer_v3_7_9_Early_Root_Caution_Modes_01_02.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_7_9-build-log.txt'
$source = @'
/**
 * SmartOrganizer v3.7.9 TEST: early full-root warning & protected exclusion picker.
 *
 * Input: SmartOrganizer-v3_7_8-ROOT-CAUTION-ALL-MODES-TEST.flo
 * Output: SmartOrganizer-v3_7_9-EARLY-ROOT-CAUTION-ALL-MODES-TEST.flo
 *
 * v3.7.8 prompted for source-root caution only at #160, AFTER the
 * destination/naming dialogs. This patch moves the interactive warning and
 * protected top-level exclusion picker to IMMEDIATELY AFTER manual FilePick #4.
 * No duplicate warning later. Presets that bypass FilePick #4 retain the
 * existing (late) root safety dialog and protected exclusion picker.
 *
 * Root selections are stored separately because #138 clears excludedFolders
 * later during 01/02 setup; they are restored before preset save and scanning.
 * 05's working duplicate scanner is not modified. 50K initializers, final
 * reviews, destination restrictions and file-move paths are retained.
 *
 * Strict native v115 graph validation, lint, export/reimport and byte-exact
 * reverse-proof are required before writing the output. TEST ON ANDROID.
 */
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { dirname,join,resolve } from 'node:path';
import { toModel,fromModel,createBlock,connect,validateModel,type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression,variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow,formatFindings } from './src/flo/lint';

const outName='SmartOrganizer-v3_7_9-EARLY-ROOT-CAUTION-ALL-MODES-TEST.flo';
function stop(message:string):never { throw new Error('STOP: '+message+'\nInput flow was not modified.'); }
const arg=process.argv[2];
if(!arg||!arg.toLowerCase().endsWith('.flo')||!existsSync(arg))
  stop('Supply the native v3.7.8 .flo as the first argument.');
const input=resolve(arg),output=join(dirname(input),outName);
if(input.toLowerCase()===output.toLowerCase()||existsSync(output))
  stop('Refusing to overwrite existing output: '+output);
const origBytes=Buffer.from(readFileSync(input));
const baseline=toModel(new Uint8Array(origBytes));
if(baseline.version!==115||baseline.blocks.length<505||baseline.connections.length<690)
  stop(`Input graph does not resemble native v3.7.8: v${baseline.version}, ${baseline.blocks.length} blocks, ${baseline.connections.length} links.`);
if(!origBytes.equals(Buffer.from(fromModel(baseline))))
  stop('Native input cannot be round-tripped byte-for-byte by this builder.');
const model=toModel(new Uint8Array(origBytes));
const by=new Map<string,Block>(model.blocks.map(b=>[b.id,b]));
const baseEdges=new Map(baseline.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
const expectedReroutes=new Map<string,string>();
const added:string[]=[];
const repr=(v:unknown):string=>v==null?'':renderExpression(v as never);
function must(id:string,type?:number):Block {
  const b=by.get(id);
  if(!b||(type!==undefined&&b.typeId!==type))stop(`Expected block #${id} of type ${type??'any'}.`);
  return b;
}
function expectEdge(id:string,port:string,target:string):void {
  if(baseEdges.get(`${id}/${port}`)!==target)
    stop(`Unexpected route #${id}.${port}: ${String(baseEdges.get(`${id}/${port}`))} (expected #${target}).`);
}
function make(type:number,x:number,y:number):Block {
  const b=createBlock(model,type,x,y);
  if(by.has(b.id))stop('Allocated a duplicate block ID '+b.id);
  added.push(b.id);by.set(b.id,b);return b;
}
function setExpr(b:Block,field:string,value:string):void {
  if(fieldKind(b.typeId,field)!=='expression')stop(`Invalid expression argument #${b.id}.${field}`);
  b.raw[field]=parseExpression(value);
}
function setVar(b:Block,field:string,name:string):void {
  if(fieldKind(b.typeId,field)!=='variable')stop(`Invalid variable argument #${b.id}.${field}`);
  b.raw[field]=variableRef(name);
}
function assign(name:string,value:string,x:number,y:number):Block {
  const b=make(1012,x,y);setVar(b,'variable',name);setExpr(b,'value',value);return b;
}
function decide(value:string,x:number,y:number):Block {
  const b=make(1058,x,y);setExpr(b,'expression',value);return b;
}
function route(from:string,port:string,to:string):void {
  must(from);must(to);
  const key=`${from}/${port}`;
  if(baseEdges.has(key))expectedReroutes.set(key,to);
  connect(model,from,port,to);
}

// Validate exact manual entry, reset, and scan paths before changing anything.
for(const id of ['242','244'])expectEdge(id,'onComplete','223');
expectEdge('4','onPositive','245');
expectEdge('138','onComplete','10');
expectEdge('160','onPositive','161');
if(!baseEdges.get('160/onNegative'))stop('Normal nonroot scanning continuation missing.');
expectEdge('161','onNegative','4');
if(repr(must('160',1058).raw.expression)!=='replaceAll(sourceFolder, "/+$", "") = storage("primary")')
  stop('The mode 01/02 primary root predicate has changed.');
const normalEntry=must('245',1058);
const lateWarn=must('161',1053);
const rootListId=baseEdges.get('161/onPositive');
if(!rootListId)stop('Protected root exclusion picker entry is missing from #161.');
const rootList=must(rootListId,1064);
if(repr(rootList.raw.path)!=='sourceFolder'||repr(rootList.raw.varFiles)!=='rootSafetyFolders')
  stop('Cannot safely find the existing protected-root exclusion list.');
const safetyExclusionCandidates=baseline.blocks.filter(b=>
  b.typeId===1012 && repr(b.raw.variable)==='excludedFolders' &&
  repr(b.raw.value)==='union(excludedFolders, rootSafetyMandatory)');
if(safetyExclusionCandidates.length!==1)
  stop(`Expected one protected-exclusion union block; found ${safetyExclusionCandidates.length}.`);
const safetyUnion=must(safetyExclusionCandidates[0].id,1012);
const finalReviewId=baseEdges.get(`${safetyUnion.id}/onComplete`);
if(!finalReviewId)stop('Final protected-root review is missing.');
const finalReview=must(finalReviewId,1053);
if(!baseEdges.get(`${finalReviewId}/onPositive`))
  stop('Final protected-root review lacks a scan continuation.');
if(repr(lateWarn.raw.positive)!=='"PROCEED WITH CAUTION"'||
   repr(lateWarn.raw.negative)!=='"Choose another folder"')
  stop('Expected v3.7.8 caution choices were not found.');
// Safety: a saved preset bypasses #4. It must retain the old late warning.
// Reinitialize the early-approval flag whenever a new 01 or 02 run begins.
const reset=assign('rootEarlyApproved','0',2850,50);
route('242','onComplete',reset.id);
route('244','onComplete',reset.id);
route(reset.id,'onComplete','223');

const chooseRoot=decide('replaceAll(sourceFolder, "/+$", "") = storage("primary")',2870,50);
const earlyWarn=make(1053,2890,50);
// Clone the exact tested warning fields, including the Proceed/Choose buttons.
for(const field of ['startActivity','title','message','positive','negative']) {
  if(!lateWarn.raw[field])stop(`Missing caution-dialog argument ${field}`);
  earlyWarn.raw[field]=lateWarn.raw[field];
}
const initExclude=assign('excludedFolders','[]',2910,50);
const approved=assign('rootEarlyApproved','1',2930,50);
route('4','onPositive',chooseRoot.id);
route(chooseRoot.id,'onPositive',earlyWarn.id);
route(chooseRoot.id,'onNegative',normalEntry.id);
route(earlyWarn.id,'onPositive',initExclude.id);
route(earlyWarn.id,'onNegative','4');
route(initExclude.id,'onComplete',approved.id);
// Reuse the EXISTING full-root folder picker, with Android/SmartOrganizer
// preselected and protected from deselection. This is shown immediately.
route(approved.id,'onComplete',rootList.id);

// The shared existing picker merges mandatory exclusions at safetyUnion.
// On this early route, save the choices and return to naming/destination
// setup. On preset loading, keep the existing final review and scan path.
const followingEarlyPicker=decide('rootEarlyApproved = 1',2950,60);
const saveRootChoices=assign('rootEarlyExclusions','excludedFolders',2970,60);
route(safetyUnion.id,'onComplete',followingEarlyPicker.id);
route(followingEarlyPicker.id,'onPositive',saveRootChoices.id);
route(followingEarlyPicker.id,'onNegative',finalReview.id);
route(saveRootChoices.id,'onComplete',normalEntry.id);

// #138 clears excludedFolders as part of regular organizer setup. Restore
// the root selections and skip a second exclusion picker on this branch.
// Narrow folders still follow their original exclusion workflow untouched.
const earlyRun='rootEarlyApproved = 1 && replaceAll(sourceFolder, "/+$", "") = storage("primary")';
const keepRootSelections=decide(earlyRun,2980,80);
const restoreRootSelections=assign('excludedFolders','rootEarlyExclusions',3000,80);
route('138','onComplete',keepRootSelections.id);
route(keepRootSelections.id,'onPositive',restoreRootSelections.id);
route(keepRootSelections.id,'onNegative','10');
route(restoreRootSelections.id,'onComplete','236');

// At the original late root check, DO NOT repeat the caution dialog/picker
// for the already-approved manual root. We still display the final root
// exclusion review and preserve its existing 50K initializer continuation.
// Preset-loaded root sources (which bypassed #4) still receive the original
// #161 caution and protected exclusion picker before scanning.
const alreadyApproved=decide(earlyRun,3010,110);
route('160','onPositive',alreadyApproved.id);
route(alreadyApproved.id,'onPositive',finalReview.id);
route(alreadyApproved.id,'onNegative','161');

function verify(candidate:typeof model,stage:string):void {
  if(candidate.version!==baseline.version||
     candidate.blocks.length!==baseline.blocks.length+added.length)
    stop(`${stage}: version/block count unexpectedly changed.`);
  const expectedCount=baseEdges.size+candidate.connections.filter(e=>!baseEdges.has(`${e.from}/${e.port}`)).length;
  if(candidate.connections.length!==expectedCount)
    stop(`${stage}: duplicate or lost graph connections.`);
  const ids=new Set(candidate.blocks.map(b=>b.id));
  if(ids.size!==candidate.blocks.length)stop(stage+': repeated block IDs.');
  const next=new Map([...ids].map(id=>[id,[] as string[]]));
  const mappedEdges=new Map(candidate.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
  for(const e of candidate.connections) {
    if(!ids.has(e.from)||!ids.has(e.to))stop(`${stage}: dangling edge ${e.from}/${e.port} -> ${e.to}`);
    next.get(e.from)!.push(e.to);
  }
  for(const [key,target] of baseEdges) {
    const after=mappedEdges.get(key);
    if(after===undefined)stop(`${stage}: deleted original edge ${key}`);
    if(after!==target && after!==expectedReroutes.get(key))
      stop(`${stage}: unexpected change to ${key}: ${after}`);
  }
  const seen=new Set(['1']),q=['1'];
  for(let p=0;p<q.length;p++)for(const child of next.get(q[p])??[]) {
    if(!seen.has(child)){seen.add(child);q.push(child);}
  }
  if(seen.size!==candidate.blocks.length)
    stop(`${stage}: unreachable blocks ${candidate.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id).join(',')}`);
  const issues=validateModel(candidate),lint=lintFlow(candidate);
  if(issues.length||lint.length)
    stop(`${stage}: ${issues.length} model failures and ${lint.length} lint issues:\n`+
         issues.join('\n')+'\n'+formatFindings(lint));
  // Strict reversibility: remove only the added blocks/edges, restore every
  // original endpoint and allocation metadata, compare entire native bytes.
  const back=toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
  const blockById=new Map(back.blocks.map(b=>[b.id,b]));
  back.blocks=baseline.blocks.map(b=>{
    const kept=blockById.get(b.id);if(!kept)stop(stage+': lost block #'+b.id);
    return kept;
  });
  const edgeByKey=new Map(back.connections.map(e=>[`${e.from}/${e.port}`,e]));
  back.connections=baseline.connections.map(e=>{
    const kept=edgeByKey.get(`${e.from}/${e.port}`);
    if(!kept)stop(stage+': lost edge '+e.from+'/'+e.port);
    kept.to=e.to;return kept;
  });
  back.nextId=baseline.nextId;
  back.order=[...baseline.order];
  if(!origBytes.equals(Buffer.from(fromModel(back))))
    stop(`${stage}: native reversibility proof failed; refusing to write output.`);
  console.log(`${stage}: ${candidate.blocks.length} blocks, ${candidate.connections.length} edges, all reachable, lint-clean and byte-reversible.`);
}
verify(model,'Patched');
const outBytes=Buffer.from(fromModel(model));
const imported=toModel(new Uint8Array(outBytes));
verify(imported,'Export/reimport');
if(!outBytes.equals(Buffer.from(fromModel(imported))))
  stop('Exported native flow is not byte-stable.');
writeFileSync(output,outBytes,{flag:'wx'});
console.log('\nSUCCESS: '+output);
console.log('01/02 root warning and protected exclusion picker now appear IMMEDIATELY after source selection.');
console.log('05 and all existing 50K limit/progress/move/Undo routes are unchanged.');
console.log('Native runtime NOT verified: test safely on Android before using real data.');
'@
[System.IO.File]::WriteAllText($tsDest, $source, [System.Text.UTF8Encoding]::new($false))
Write-Host "INPUT:  $InputFlow" -ForegroundColor Cyan
Write-Host "OUTPUT: $out" -ForegroundColor Cyan
Write-Host "LOG:    $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $node $tsx $tsDest $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "v3.7.9 native build failed. See: $log"
    }
    if (!(Test-Path -LiteralPath $out -PathType Leaf)) {
        throw "Builder did not produce the output .flo; see: $log"
    }
    Write-Host "`nSUCCESS: $out" -ForegroundColor Green
    Write-Host 'Import into Automate; test root-warning and exclusion UI for 01/02 using disposable folders.' -ForegroundColor Yellow
    Write-Host 'Do not approve large or production moves during initial testing.' -ForegroundColor Yellow
} finally {
    Pop-Location
}