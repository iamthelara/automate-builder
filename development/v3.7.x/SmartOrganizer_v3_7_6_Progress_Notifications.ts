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