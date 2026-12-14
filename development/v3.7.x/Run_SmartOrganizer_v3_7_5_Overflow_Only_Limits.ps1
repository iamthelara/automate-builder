# SmartOrganizer v3.7.5 - Overflow-only manual limits, source v3.7.2.
# SINGLE-FILE launcher: no ZIP, no extra TypeScript download needed.
# Does not overwrite the original .flo; refuses to overwrite output.
[CmdletBinding()]
param(
    [string] $InputFlow = '',
    [string] $Builder = ''
)
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
if ([string]::IsNullOrWhiteSpace($Builder)) {
    $Builder = Join-Path $desktop 'AutomateWebBuilder'
}
if (!(Test-Path -LiteralPath $Builder -PathType Container)) {
    throw "AutomateWebBuilder not found: $Builder"
}
if ([string]::IsNullOrWhiteSpace($InputFlow)) {
    $InputFlow = Join-Path $desktop 'SmartOrganizer-v3_7_2-NUMBERED-NAMED-FOLDERS-TEST.flo'
}
if (!(Test-Path -LiteralPath $InputFlow -PathType Leaf)) {
    throw "Input .flo not found at $InputFlow (use -InputFlow to specify another location)."
}
$InputFlow = (Resolve-Path -LiteralPath $InputFlow).Path
$outputName = 'SmartOrganizer-v3_7_5-OVERFLOW-ONLY-LIMITS-TEST.flo'
$output = Join-Path (Split-Path -Parent $InputFlow) $outputName
if (Test-Path -LiteralPath $output) {
    throw "Output already exists, refusing to overwrite it: $output"
}
$nodeExe = (Get-Command node -ErrorAction Stop).Source
$tsxCli = Join-Path $Builder 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsxCli -PathType Leaf)) {
    throw "Missing tsx runner. Run npm ci in $Builder first."
}
$tsPath = Join-Path $Builder 'SmartOrganizer_v3_7_5_Overflow_Only_Limits.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_7_5-build-log.txt'

# The exact TypeScript source is embedded below and also available
# as a separate standalone .ts for development/review.
$source = @'
/**
 * SmartOrganizer v3.7.5 — interactive, overflow-only scan limits.
 *
 * Input : SmartOrganizer-v3_7_2-NUMBERED-NAMED-FOLDERS-TEST.flo
 *         native Automate v115, 471 blocks / 647 edges.
 * Output: SmartOrganizer-v3_7_5-OVERFLOW-ONLY-LIMITS-TEST.flo
 *
 * Default file limit: 50,000 for modes 01, 02, and 05.
 * The numeric-entry dialog appears ONLY when the collected-file count
 * exceeds the current cap. The operator can increase that limit (at most
 * 500,000 files), or cancel and return to the home menu, without moving.
 *
 * Modes 01/02 also have a separate pending-directory queue limit (5,000).
 * That limit gets the same overflow-only manual editor.
 *
 * No sorting, duplicate matching, file-move, preset, journal, Undo, or
 * storage-selection algorithms are modified. Changes are limited to scan
 * limits and their control flow. This is a TEST build, not a stable release.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, createBlock, connect, validateModel, type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const outputName = 'SmartOrganizer-v3_7_5-OVERFLOW-ONLY-LIMITS-TEST.flo';
const MAX_FILE_LIMIT = 500000;
const MAX_QUEUE_LIMIT = 200000;
const START_FILE_LIMIT = 50000;
const START_QUEUE_LIMIT = 5000;
function fail(message: string): never {
  throw new Error('STOP: ' + message + '\nThe input .flo has NOT been overwritten.');
}
const userInput = process.argv[2];
if (!userInput || !userInput.toLowerCase().endsWith('.flo') || !existsSync(userInput)) {
  fail('Pass the existing Desktop v3.7.2 native .flo file as an argument.');
}
const srcPath = resolve(userInput);
const outputPath = join(dirname(srcPath), outputName);
if (srcPath.toLowerCase() === outputPath.toLowerCase() || existsSync(outputPath)) {
  fail('Refusing to overwrite a file: ' + outputPath);
}
const beforeBytes = Buffer.from(readFileSync(srcPath));
const before = toModel(new Uint8Array(beforeBytes));
if (before.version !== 115 || before.blocks.length !== 471 || before.connections.length !== 647) {
  fail(`Wrong native flow. Expected v115, 471 blocks/647 edges, got v${before.version}, ` +
    `${before.blocks.length} blocks/${before.connections.length} edges.`);
}
if (!beforeBytes.equals(Buffer.from(fromModel(before)))) {
  fail('Input flow is not byte-stable under native read/write with this AutomateWebBuilder installation.');
}
const originalMap = new Map(before.blocks.map(b => [b.id,b]));
const model = toModel(new Uint8Array(beforeBytes));
const byId = new Map(model.blocks.map(b => [b.id,b]));
const show = (node: unknown): string => node == null ? '' : renderExpression(node as never);
const changedFields: Array<{id:string;field:string;from:string;to:string}> = [];
const alteredRouteKeys = new Set<string>();
const addedIds: string[] = [];
const originalEdges = new Map(before.connections.map(e => [`${e.from}/${e.port}`,e.to]));
let addedEdges = 0;

function get(id:string,typeId:number):Block {
  const b=byId.get(id);
  if (!b || b.typeId !== typeId) fail(`Expected block #${id} type ${typeId} was not found.`);
  return b;
}
function edit(id:string,typeId:number,field:string,expected:string,replacement:string):void {
  const b=get(id,typeId);
  if (fieldKind(typeId,field)!=='expression') fail(`#${id}.${field} is not an expression field.`);
  const actual=show(b.raw[field]);
  if(actual!==expected)fail(`#${id}.${field} did not match expected source:\n${actual}\nExpected:\n${expected}`);
  b.raw[field]=parseExpression(replacement);
  changedFields.push({id,field,from:expected,to:replacement});
  console.log(`Modified #${id}.${field}`);
}
function add(typeId:number,x:number,y:number):Block {
  const b=createBlock(model,typeId,x,y);
  if(byId.has(b.id))fail('Allocated duplicate block ID: '+b.id);
  byId.set(b.id,b);addedIds.push(b.id);
  return b;
}
function expr(b:Block,key:string,value:string):void {
  if(fieldKind(b.typeId,key)!=='expression')fail(`Field ${key} on type ${b.typeId} is not an expression.`);
  b.raw[key]=parseExpression(value);
}
function varField(b:Block,key:string,value:string):void {
  if(fieldKind(b.typeId,key)!=='variable')fail(`Field ${key} on type ${b.typeId} is not a variable.`);
  b.raw[key]=variableRef(value);
}
function link(from:string,port:string,to:string):void {
  if(!byId.has(from)||!byId.has(to))fail('Invalid new edge '+from+'/'+port+' -> '+to);
  const key=from+'/'+port;
  const existed = model.connections.some(c=>c.from===from && c.port===port);
  connect(model,from,port,to);
  if(!existed)addedEdges++;
  else if(originalEdges.has(key))alteredRouteKeys.add(key);
}
function replaceIncoming(target:string,newTarget:string):void {
  const incoming=model.connections.filter(c=>c.to===target);
  if(!incoming.length)fail('No original incoming routes into '+target);
  for(const edge of incoming){
    if(!originalEdges.has(`${edge.from}/${edge.port}`))fail('Unexpected additional incoming into '+target);
    alteredRouteKeys.add(`${edge.from}/${edge.port}`);
    edge.to=newTarget;
  }
}
function assign(variable:string,value:string,x:number,y:number):Block {
  const b=add(1012,x,y);
  expr(b,'value',value);varField(b,'variable',variable);
  return b;
}
function decision(condition:string,x:number,y:number):Block {
  const b=add(1058,x,y);expr(b,'expression',condition);return b;
}
function message(title:string,body:string,x:number,y:number):Block {
  const b=add(1335,x,y);
  expr(b,'startActivity','1');expr(b,'title',title);expr(b,'message',body);
  return b;
}
function numericPrompt(title:string, variable:string, x:number,y:number):Block {
  const b=add(1054,x,y); // Automate Dialog input?
  expr(b,'startActivity','1');
  expr(b,'title',title);
  // The precise native variable field is discovered from the installed
  // builder's block schema (no hardcoded unvalidated output-variable node).
  const possible=[
    'varText','varEnteredText','varInputText','varInput','varValue','varResult',
    'varTextEntered','varEntered','varInputValue','varResultText','varTextInput',
    'varOutputText','varOutput','varEnteredValue','varInputResult','varTextInputValue',
    'varUserInput','varPickedText','varAnswer','varInputResultText'
  ];
  const matches=possible.filter(f=>{try{return fieldKind(1054,f)==='variable';}catch{return false;}});
  if(matches.length!==1)fail('Cannot identify Dialog input output variable field. Found: '+matches.join(', ')+
    '. Run `npm run blocks -- --id 1054` in AutomateWebBuilder and inspect its output.');
  varField(b,matches[0],variable);
  // Plain text keyboard is intentional; the next decision validates
  // decimal digits before numeric conversion. No fixed regex length.
  return b;
}
function buildLimitEditor(opts:{name:string;title:string;varText:string;varLimit:string;
                         count:string;max:number; x:number;y:number;
                         success:string;cancel:string;}):{input:Block,confirm:Block,assignment:Block} {
  const p=numericPrompt(opts.title,opts.varText,opts.x,opts.y);
  const legal=`matches(${opts.varText}, "[0-9]+") != null && +${opts.varText} >= ${opts.count} && `+
    `+${opts.varText} > ${opts.varLimit} && +${opts.varText} <= ${opts.max}`;
  const check=decision(legal,opts.x+12,opts.y+8);
  const set=assign(opts.varLimit,'+'+opts.varText,opts.x+24,opts.y+12);
  const invalid=message('"Invalid limit"',
    '"Enter a whole number larger than the previous limit and at least " ++ '+opts.count+
    ' ++ ". Maximum permitted is '+opts.max+'. Cancel to stop safely."',opts.x+12,opts.y+20);
  link(p.id,'onPositive',check.id);
  link(p.id,'onNegative',opts.cancel);
  link(check.id,'onPositive',set.id);
  link(check.id,'onNegative',invalid.id);
  link(invalid.id,'onComplete',p.id);
  link(set.id,'onComplete',opts.success);
  return {input:p,confirm:check,assignment:set};
}
// Match exactly the v3.7.2 expressions, never patch an unknown model blindly.
edit('170',1058,'expression',
  '#scanQueue > 5000 || #allFiles > 20000',
  '#scanQueue > scanMaxFolders || #allFiles > scanMaxFiles');
edit('171',1335,'message',
  '"The safety limit was reached BEFORE moving files.\\n\\nPending folders: " ++ #scanQueue ++ "\\nFiles collected: " ++ #allFiles ++ "\\n\\nChoose a smaller source or exclude more directories. No files have been moved in this session."',
  '"Scan stopped safely; the limit increase was cancelled.\\n\\nPending folders: " ++ #scanQueue ++ " (limit " ++ scanMaxFolders ++ ")\\nFiles collected: " ++ #allFiles ++ " (limit " ++ scanMaxFiles ++ ")\\n\\nNo files have been moved."');
edit('288',1058,'expression','#dupFiles > 5000','#dupFiles > dupMaxFiles');
edit('289',1335,'message',
  '"Scanned list has " ++ #dupFiles ++ " files. Limit is 5000. Choose a smaller folder. Nothing has moved."',
  '"Scanned list contains " ++ #dupFiles ++ " files. Increase cancelled (limit " ++ dupMaxFiles ++ "). No duplicates moved."');

// Initialize values ONCE per scan; do not reset after an overflow retry.
get('162',1012);get('285',1012);get('286',1064);
const initScanFile=assign('scanMaxFiles',String(START_FILE_LIMIT),1210,12);
const initScanFolders=assign('scanMaxFolders',String(START_QUEUE_LIMIT),1220,12);
replaceIncoming('162',initScanFile.id);
link(initScanFile.id,'onComplete',initScanFolders.id);
link(initScanFolders.id,'onComplete','162');

const initDuplicateFile=assign('dupMaxFiles',String(START_FILE_LIMIT),1230,80);
link('285','onComplete',initDuplicateFile.id);
link(initDuplicateFile.id,'onComplete','286');

// Non-recursive 01/02 previously bypassed the #170 guard altogether.
// Check the list immediately after FileList #22, too.
get('22',1064);get('169',1012);
const flatGuard=decision('#allFiles > scanMaxFiles',1250,100);
link('22','onComplete',flatGuard.id);
link(flatGuard.id,'onNegative','169');

// Shared file-limit prompt for recursive and non-recursive organizer modes.
const returnToScan=decision('recursiveMode = 1',1290,110);
link(returnToScan.id,'onPositive','170');
link(returnToScan.id,'onNegative',flatGuard.id);
const scanFiles=buildLimitEditor({
  name:'organize',
  title:'(organizeAction = 0 ? "01" : "02") ++ " | File limit exceeded (" ++ #allFiles ++ "). Enter new cap"',
  varText:'scanNewFileLimitText',varLimit:'scanMaxFiles',count:'#allFiles',
  max:MAX_FILE_LIMIT,x:1250,y:120,success:returnToScan.id,cancel:'171'
});
link(flatGuard.id,'onPositive',scanFiles.input.id);

// The 5,000-item pending-folder queue has a separate configurable guard.
const scanFolders=buildLimitEditor({
  name:'folder queue',
  title:'"01/02 | Folder queue limit exceeded (" ++ #scanQueue ++ "). Enter new cap"',
  varText:'scanNewFolderLimitText',varLimit:'scanMaxFolders',count:'#scanQueue',
  max:MAX_QUEUE_LIMIT,x:1280,y:165,success:'170',cancel:'171'
});
const limitKind=decision('#allFiles > scanMaxFiles',1240,140);
link('170','onPositive',limitKind.id);
link(limitKind.id,'onPositive',scanFiles.input.id);
link(limitKind.id,'onNegative',scanFolders.input.id);

// 05: one FileList already contains the files. Increasing the cap resumes
// from that list; it does NOT re-list or duplicate the scan/move plan.
const duplicateFiles=buildLimitEditor({
  name:'duplicates',
  title:'"05 | File limit exceeded (" ++ #dupFiles ++ "). Enter new cap"',
  varText:'dupNewFileLimitText',varLimit:'dupMaxFiles',count:'#dupFiles',
  max:MAX_FILE_LIMIT,x:1350,y:210,success:'288',cancel:'289'
});
link('288','onPositive',duplicateFiles.input.id);

function audit(candidate:typeof model,label:string):void {
  const blockIds=new Set(candidate.blocks.map(b=>b.id));
  if(candidate.version!==115||candidate.blocks.length!==before.blocks.length+addedIds.length||
     candidate.connections.length!==before.connections.length+addedEdges)
    fail(`${label}: graph cardinality changed unexpectedly. Blocks=${candidate.blocks.length}, links=${candidate.connections.length}`);
  if(blockIds.size!==candidate.blocks.length)fail(label+': duplicate block IDs.');
  const adj=new Map(candidate.blocks.map(b=>[b.id,[] as string[]]));
  for(const e of candidate.connections){
    if(!blockIds.has(e.from)||!blockIds.has(e.to))fail(label+': dangling edge '+e.from+'/'+e.port);
    adj.get(e.from)!.push(e.to);
  }
  const seen=new Set<string>(['1']);const q=['1'];
  for(let i=0;i<q.length;i++)for(const to of adj.get(q[i])??[]){
    if(!seen.has(to)){seen.add(to);q.push(to);}
  }
  if(seen.size!==candidate.blocks.length)
    fail(label+': unreachable blocks '+candidate.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id).join(', '));
  const errors=validateModel(candidate), lint=lintFlow(candidate);
  if(errors.length||lint.length)fail(label+': '+errors.length+' model errors and '+lint.length+ ' lint findings.\n'+
    errors.join('\n')+'\n'+formatFindings(lint));
  for(const c of changedFields){
    const b=candidate.blocks.find(b=>b.id===c.id);
    if(!b||show(b.raw[c.field])!==c.to)fail(label+': lost modification at #'+c.id+'.'+c.field);
  }
  console.log(`${label}: v115 ${candidate.blocks.length} blocks, ${candidate.connections.length} connections, zero lint findings`);
}
function proveNoOtherChanges(candidate:typeof model,label:string):void {
  audit(candidate,label);
  const currentEdges=new Map(candidate.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
  for(const [key,target] of originalEdges){
    const newTarget=currentEdges.get(key);
    if(newTarget==null)fail(label+': lost original connection '+key);
    if(newTarget!==target&&!alteredRouteKeys.has(key))fail(label+': unexpected reroute '+key);
  }
  // Reverse only our new blocks/edges, four field edits, allocator state
  // and changed routes. The recovered native bytes must equal the source.
  const restored=toModel(new Uint8Array(Buffer.from(fromModel(candidate))));
  const restoredMap=new Map(restored.blocks.map(b=>[b.id,b]));
  for(const c of changedFields){
    const b=restoredMap.get(c.id), orig=originalMap.get(c.id);
    if(!b||!orig)fail(label+': block vanished before proof');
    b.raw[c.field]=orig.raw[c.field];
  }
  restored.blocks=before.blocks.map(b=>restoredMap.get(b.id)!);
  const currentLinkMap=new Map(restored.connections.map(e=>[`${e.from}/${e.port}`,e]));
  restored.connections=before.connections.map(e=>{
    const c=currentLinkMap.get(`${e.from}/${e.port}`);
    if(!c)fail(label+': missing original edge before proof');
    c.to=e.to;
    return c;
  });
  restored.nextId=before.nextId;
  restored.order=[...before.order];
  if(!beforeBytes.equals(Buffer.from(fromModel(restored))))
    fail(label+': STRICT native byte-preservation proof failed.');
}
proveNoOtherChanges(model,'Modified');
const exported=Buffer.from(fromModel(model));
const reloaded=toModel(new Uint8Array(exported));
proveNoOtherChanges(reloaded,'Native export/reimport');
if(!exported.equals(Buffer.from(fromModel(reloaded))))fail('Exported v3.7.5 flow is not byte-stable.');
writeFileSync(outputPath,exported,{flag:'wx'});
console.log('\nSUCCESS: '+outputPath);
console.log('Default 50,000 files (01/02/05), editable only when exceeded.');
console.log('01/02 directory queue defaults to 5,000; editable only when exceeded.');
console.log('All existing file moves, sorting, hashing, history and Undo logic preserved.');
console.log('ANDROID TEST ONLY; verify behavior on disposable files before publishing.');

'@
[System.IO.File]::WriteAllText($tsPath, $source, [System.Text.UTF8Encoding]::new($false))
Write-Host "SOURCE:  $InputFlow" -ForegroundColor Cyan
Write-Host "BUILDER: $Builder" -ForegroundColor Cyan
Write-Host "OUTPUT:  $output" -ForegroundColor Cyan
Write-Host "LOG:     $log" -ForegroundColor Cyan
Push-Location -LiteralPath $Builder
try {
    & $nodeExe $tsxCli $tsPath $InputFlow 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) {
        throw "Native build failed (exit $LASTEXITCODE). See $log"
    }
    if (!(Test-Path -LiteralPath $output -PathType Leaf)) {
        throw "Native builder exited without producing output: $output"
    }
    Write-Host "`nSUCCESS: $output" -ForegroundColor Green
    Write-Host 'TEST only: use disposable files; cancel at the final move prompt.' -ForegroundColor Yellow
} finally {
    Pop-Location
}