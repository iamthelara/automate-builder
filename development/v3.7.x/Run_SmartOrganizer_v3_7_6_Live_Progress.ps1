# SmartOrganizer v3.7.6 — progress notifications.
# Single-file PowerShell 7 builder; does NOT modify your input .flo.
# If v3.7.5 is absent, compiles it from the v3.7.2 Desktop FLO first.
# Then adds throttled progress notifications to scanning, planning and moving.
[CmdletBinding()]
param([string]$InputFlow = '', [string]$Builder = '')
$ErrorActionPreference = 'Stop'
$desktop = [Environment]::GetFolderPath('Desktop')
if ([string]::IsNullOrWhiteSpace($Builder)) { $Builder = Join-Path $desktop 'AutomateWebBuilder' }
if (!(Test-Path -LiteralPath $Builder -PathType Container)) { throw "Builder folder missing: $Builder" }
$node = (Get-Command node -ErrorAction Stop).Source
$tsx = Join-Path $Builder 'node_modules\tsx\dist\cli.mjs'
if (!(Test-Path -LiteralPath $tsx -PathType Leaf)) { throw "Missing $tsx — install Node dependencies in AutomateWebBuilder" }
$input375 = Join-Path $desktop 'SmartOrganizer-v3_7_5-OVERFLOW-ONLY-LIMITS-TEST.flo'
$input372 = Join-Path $desktop 'SmartOrganizer-v3_7_2-NUMBERED-NAMED-FOLDERS-TEST.flo'
if ($InputFlow -ne '') {
  $custom = (Resolve-Path -LiteralPath $InputFlow -ErrorAction Stop).Path
  if ($custom -like '*v3_7_5*') { $input375 = $custom }
  else { $input372 = $custom }
}
$source375 = Join-Path $Builder 'SmartOrganizer_v3_7_5_Overflow_Only_Limits.ts'
$source376 = Join-Path $Builder 'SmartOrganizer_v3_7_6_Progress_Notifications.ts'
$log = Join-Path $desktop 'SmartOrganizer-v3_7_6-build-log.txt'
$flow376 = Join-Path (Split-Path -Parent $input375) 'SmartOrganizer-v3_7_6-LIVE-PROGRESS-TEST.flo'
if (Test-Path -LiteralPath $flow376) { throw "Refusing to overwrite existing output: $flow376" }

# Exact v3.7.5 TypeScript code from the previous test builder.
$stage375 = @'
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
# New v3.7.6 TypeScript code with live progress.
$stage376 = @'
/**
 * SmartOrganizer v3.7.6 — live progress notifications (test build).
 * Requires native v3.7.5 .flo, output v3.7.6 .flo. Adds no file-move logic.
 * Discovery: indeterminate bar; folder/file counts (unknown final total).
 * Planning/moving 01/02 and size/hash/moving 05: real phase-specific percentage.
 * Updates throttled to every 25 directories, 200 planned files, 20 moves,
 * 250 duplicate-size/hash checks, 10 duplicate moves; first item always shown.
 * Clears notification before confirmation/results, and on limit-cancel paths.
 */
import { existsSync,readFileSync,writeFileSync } from 'node:fs';
import { dirname,join,resolve } from 'node:path';
import { toModel,fromModel,createBlock,connect,validateModel,type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression,integerBox,variableRef } from './src/flo/expr';
import { lintFlow,formatFindings } from './src/flo/lint';
const outputName='SmartOrganizer-v3_7_6-LIVE-PROGRESS-TEST.flo';
function fail(msg:string):never {throw new Error('STOP: '+msg+'\nSource .flo remains unchanged.');}
const given=process.argv[2];
if(!given||!given.toLowerCase().endsWith('.flo')||!existsSync(given))fail('Supply native v3.7.5 .flo');
const src=resolve(given),dst=join(dirname(src),outputName);
if(src.toLowerCase()===dst.toLowerCase()||existsSync(dst))fail('Refusing to overwrite '+dst);
const originalBytes=Buffer.from(readFileSync(src));
const base=toModel(new Uint8Array(originalBytes));
if(base.version!==115||base.blocks.length!==489||base.connections.length!==674)
 fail(`Unexpected input size: v${base.version}, ${base.blocks.length} blocks / ${base.connections.length} connections. Expected v115, 489 / 674.`);
if(!originalBytes.equals(Buffer.from(fromModel(base))))fail('Input native .flo is not byte-for-byte roundtrip stable.');
const model=toModel(new Uint8Array(originalBytes));
const by=new Map(model.blocks.map(b=>[b.id,b]));
const origEdges=new Map(base.connections.map(e=>[`${e.from}/${e.port}`,e.to]));
const origBlockMap=new Map(base.blocks.map(b=>[b.id,b]));
const addedIds:string[]=[], reroutedKeys=new Set<string>();
const newRawFields:Array<{id:string;key:string}>=[];
const kind=(type:number,key:string)=>{try{return fieldKind(type,key);}catch{return null;}};
function block(id:string,type?:number):Block{
 const b=by.get(id);if(!b||(type&&b.typeId!==type))fail('Unexpected native block '+id+' (expected '+type+')');return b;
}
function create(type:number,x:number,y:number):Block{
 const b=createBlock(model,type,x,y);if(by.has(b.id))fail('Duplicate ID '+b.id);
 by.set(b.id,b);addedIds.push(b.id);return b;
}
function setExpr(b:Block,key:string,expr:string):void{
 if(kind(b.typeId,key)!=='expression')fail(`Unsupported field ${b.typeId}.${key} (${kind(b.typeId,key)}).`);
 b.raw[key]=parseExpression(expr);
}
function link(a:string,p:string,z:string):void{
 if(!by.has(a)||!by.has(z))fail(`Bad edge ${a}/${p}->${z}`);
 if(origEdges.has(`${a}/${p}`))reroutedKeys.add(`${a}/${p}`);
 connect(model,a,p,z);
}
function tap(a:string,p:string,first:string,last:string,exitPort:string='onComplete'):void{
 const old=model.connections.find(e=>e.from===a&&e.port===p)?.to;
 if(!old)fail(`Missing required edge ${a}/${p}`);
 link(a,p,first);link(last,exitPort,old);
}
function decision(condition:string,x:number,y:number):Block{
 const b=create(1058,x,y);setExpr(b,'expression',condition);return b;
}
function gate(a:string,p:string,condition:string,notify:Block,x:number,y:number):void{
 const old=model.connections.find(e=>e.from===a&&e.port===p)?.to;
 if(!old)fail(`Missing guarded edge ${a}/${p}`);
 const dec=decision(condition,x,y);
 link(a,p,dec.id);
 link(dec.id,'onPositive',notify.id);
 link(dec.id,'onNegative',old);
 link(notify.id,'onPositive',old);
}
function findProgressField():string {
 for(const name of ['progress','progressBar','progressPercent','progressPercentage','progressValue'])
  if(kind(1103,name)==='expression')return name;
 fail('Unable to identify Notification show progress argument. Run npm run blocks -- --id 1103 to inspect its field names.');
}
const progressField=findProgressField();
console.log('Notification show progress field:',progressField);
function notify(title:string,msg:string,percent:string,x:number,y:number):Block {
 const b=create(1103,x,y);
 setExpr(b,'title',title);setExpr(b,'message',msg);setExpr(b,progressField,percent);
 // Proceed IMMEDIATELY; a blocking Notification show would freeze sorting.
 if(kind(1103,'continuity')==='integer')b.raw['continuity']=integerBox(0);
 else if(kind(1103,'proceed')==='integer')b.raw['proceed']=integerBox(0);
 else fail('Could not configure Notification show to proceed immediately (expected an integer field).');
 // No ongoing flag: Notification cancel must work on the same fiber.
 return b;
}
function cancelBefore(a:string,p:string,x:number,y:number):void{
 const b=create(1102,x,y);tap(a,p,b.id,b.id);
}
// 01/02: discovery of nested folders cannot have a truthful percent; show
// an indeterminate progress bar and live directory/file counts instead.
const discover=notify('"SmartOrganizer | Discovering files"',
 '"Folders scanned: " ++ scanDirsVisited ++ " / queued: " ++ #scanQueue ++ " | Files found: " ++ #allFiles',
 '-1',1700,90);
gate('175','onComplete','scanDirsVisited = 1 || scanDirsVisited % 25 = 0',discover,1660,90);
const flatDiscover=notify('"SmartOrganizer | Listing files"','"Reading selected folder; total files not known yet"','-1',1700,100);
tap('168','onNegative',flatDiscover.id,flatDiscover.id,'onPositive');

// 01/02: a true denominator is available after list/discovery completes.
const plan=notify('"SmartOrganizer | Preparing file plan"',
 '"Processed " ++ fileIndex ++ " / " ++ #allFiles ++ " entries"',
 '#allFiles = 0 ? 100 : (fileIndex * 100 / #allFiles)',1700,115);
gate('23','onEachElement','fileIndex = 0 || fileIndex % 200 = 0 || fileIndex = #allFiles - 1',plan,1660,115);
cancelBefore('24','onComplete',1690,128); // preview: no distracting notification
const move=notify('"SmartOrganizer | Moving files"',
 '"Processed " ++ moveIndex ++ " / " ++ #movePlan ++ " planned moves | Moved: " ++ movedCount ++ " | Skipped: " ++ skippedCount',
 '#movePlan = 0 ? 100 : moveIndex * 100 / #movePlan',1700,145);
gate('26','onEachElement','moveIndex = 0 || moveIndex % 20 = 0 || moveIndex = #movePlan - 1',move,1660,145);
cancelBefore('26','onComplete',1700,155);
cancelBefore('171','onComplete',1700,165); // safe cancellation on queue/file overflow

// 05: scanning the recursive FileList is a single blocking block; show
// indeterminate progress until its full list is available.
const initialDup=notify('"SmartOrganizer | Listing duplicate candidates"',
 '"Reading folder tree. Total file count not known yet."','-1',1800,90);
// v3.7.5 has an initializer immediately ahead of #286; intercept all
// incoming routes without modifying the initialization order.
const inputs=model.connections.filter(e=>e.to==='286');
if(inputs.length!==1||!origEdges.has(`${inputs[0].from}/${inputs[0].port}`))
 fail('Unexpected duplicate FileList (#286) incoming flow; cannot insert progress safely.');
link(inputs[0].from,inputs[0].port,initialDup.id);link(initialDup.id,'onPositive','286');

// Allow the ForEach index to report progress without adding a new write on
// every one of 50,000 iterations. Both passes have their own fresh index.
for(const id of ['290','295']){
 const b=block(id,1073);
 if(kind(1073,'varEntryIndex')!=='variable'||b.raw['varEntryIndex'])
  fail('ForEach #'+id+' already has an index or schema is incompatible.');
 b.raw['varEntryIndex']=variableRef('dupProgressIndex');
 newRawFields.push({id,key:'varEntryIndex'});
}
const size=notify('"SmartOrganizer | Duplicate size pass"',
 '"Checked " ++ dupProgressIndex ++ " / " ++ #dupFiles ++ " file entries"',
 '#dupFiles = 0 ? 100 : dupProgressIndex * 100 / #dupFiles',1800,115);
gate('290','onEachElement','dupProgressIndex = 0 || dupProgressIndex % 250 = 0 || dupProgressIndex = #dupFiles - 1',size,1760,115);
const hashes=notify('"SmartOrganizer | SHA-256 duplicate scan"',
 '"Inspected " ++ dupProgressIndex ++ " / " ++ #dupFiles ++ " entries | Verified extras: " ++ #dupCandidates ++ " | Hash failures: " ++ dupHashFailures',
 '#dupFiles = 0 ? 100 : dupProgressIndex * 100 / #dupFiles',1800,140);
gate('295','onEachElement','dupProgressIndex = 0 || dupProgressIndex % 250 = 0 || dupProgressIndex = #dupFiles - 1',hashes,1760,140);
cancelBefore('295','onComplete',1800,153);
const dupMove=notify('"SmartOrganizer | Collecting duplicates"',
 '"Processed " ++ dupFileIndex ++ " / " ++ #dupCandidates ++ " copies | Moved: " ++ dupMovedCount ++ " | Skipped: " ++ dupSkippedMoved',
 '#dupCandidates = 0 ? 100 : dupFileIndex * 100 / #dupCandidates',1800,168);
gate('323','onEachElement','dupFileIndex = 0 || dupFileIndex % 10 = 0 || dupFileIndex = #dupCandidates - 1',dupMove,1760,168);
cancelBefore('323','onComplete',1800,180);
cancelBefore('289','onComplete',1800,195); // duplicate-limit cancellation

const fromCount=origEdges.size;
function audit(flow:typeof model,label:string):void{
 if(flow.version!==115||flow.blocks.length!==base.blocks.length+addedIds.length)
  fail(`${label}: unexpected block count ${flow.blocks.length}`);
 const expectedEdges=fromCount+flow.connections.filter(e=>!origEdges.has(`${e.from}/${e.port}`)).length;
 if(flow.connections.length!==expectedEdges)fail(`${label}: unexpected connection count ${flow.connections.length} expected ${expectedEdges}`);
 const ids=new Set(flow.blocks.map(b=>b.id));if(ids.size!==flow.blocks.length)fail(label+': duplicate block ID');
 const adj=new Map([...ids].map(id=>[id,[] as string[]]));
 for(const e of flow.connections){if(!ids.has(e.from)||!ids.has(e.to))fail(`${label}: dangling edge ${e.from}/${e.port}`);adj.get(e.from)!.push(e.to);}
 const seen=new Set(['1']),q=['1'];for(let i=0;i<q.length;i++)for(const z of adj.get(q[i])??[]){if(!seen.has(z)){seen.add(z);q.push(z);}}
 if(seen.size!==flow.blocks.length)fail(`${label}: unreachable blocks ${flow.blocks.filter(b=>!seen.has(b.id)).map(b=>b.id)}`);
 const errors=validateModel(flow),issues=lintFlow(flow);
 if(errors.length||issues.length)fail(`${label}: ${errors.length} native validation errors, ${issues.length} lint findings\n`+errors.join('\n')+'\n'+formatFindings(issues));
 console.log(`${label}: ${flow.blocks.length} blocks, ${flow.connections.length} edges; 0 lint findings`);
}
function prove(flow:typeof model,label:string):void{
 audit(flow,label);
 const restored=toModel(new Uint8Array(Buffer.from(fromModel(flow))));
 const bmap=new Map(restored.blocks.map(b=>[b.id,b]));
 for(const field of newRawFields){const b=bmap.get(field.id);if(!b)fail('Cannot restore original '+field.id);delete b.raw[field.key];}
 restored.blocks=base.blocks.map(b=>bmap.get(b.id)!);
 const emap=new Map(restored.connections.map(e=>[`${e.from}/${e.port}`,e]));
 restored.connections=base.connections.map(e=>{const v=emap.get(`${e.from}/${e.port}`);if(!v)fail('Lost original connection '+e.from+'/'+e.port);v.to=e.to;return v;});
 restored.nextId=base.nextId;restored.order=[...base.order];
 if(!originalBytes.equals(Buffer.from(fromModel(restored))))fail(label+': cannot reverse changes to exact original bytes');
}
prove(model,'Modified');
const bytes=Buffer.from(fromModel(model));
const reimport=toModel(new Uint8Array(bytes));
prove(reimport,'Native export/reimport');
if(!bytes.equals(Buffer.from(fromModel(reimport))))fail('Reimport not byte-stable');
writeFileSync(dst,bytes,{flag:'wx'});
console.log('\nSUCCESS: '+dst+'\nProgress is shown via throttled Android notifications; DO NOT use real files until phone tests pass.');

'@
Set-Content -LiteralPath $source375 -Value $stage375 -Encoding utf8
Set-Content -LiteralPath $source376 -Value $stage376 -Encoding utf8
Push-Location -LiteralPath $Builder
try {
  if (!(Test-Path -LiteralPath $input375 -PathType Leaf)) {
    if (!(Test-Path -LiteralPath $input372 -PathType Leaf)) { throw "Missing the Desktop v3.7.2 .flo: $input372" }
    Write-Host "Building intermediate v3.7.5 (file-limit editor) from v3.7.2..." -ForegroundColor Cyan
    & $node $tsx $source375 $input372 2>&1 | Tee-Object -FilePath $log
    if ($LASTEXITCODE -ne 0) { throw "v3.7.5 native build failed (exit $LASTEXITCODE). See $log" }
    $input375 = Join-Path (Split-Path -Parent $input372) 'SmartOrganizer-v3_7_5-OVERFLOW-ONLY-LIMITS-TEST.flo'
  }
  if (!(Test-Path -LiteralPath $input375 -PathType Leaf)) { throw "v3.7.5 input missing after build: $input375" }
  Write-Host "Adding live progress to: $input375" -ForegroundColor Cyan
  & $node $tsx $source376 $input375 2>&1 | Tee-Object -FilePath $log -Append
  if ($LASTEXITCODE -ne 0) { throw "v3.7.6 native build failed (exit $LASTEXITCODE). See $log" }
  $result = Join-Path (Split-Path -Parent $input375) 'SmartOrganizer-v3_7_6-LIVE-PROGRESS-TEST.flo'
  if (!(Test-Path -LiteralPath $result -PathType Leaf)) { throw "Output missing: $result" }
  Write-Host "`nSUCCESS: $result" -ForegroundColor Green
  Write-Host "ANDROID TEST ONLY. Allow Automate notifications, scan disposable files, and cancel before approving moves." -ForegroundColor Yellow
}
finally { Pop-Location }