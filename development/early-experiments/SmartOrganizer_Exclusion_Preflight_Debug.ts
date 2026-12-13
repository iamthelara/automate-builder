/**
 * Smart File Organizer Pro — read-only exclusion preflight.
 *
 * Adds a confirmation BEFORE the actual file scan. The confirmation shows
 * the source folder, current excluded paths, and a warning if the source
 * itself was selected as an exclusion. NO file move/write block is changed.
 *
 * Usage from the AutomateWebBuilder repository:
 *  .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Exclusion_Preflight_Debug.ts "C:\path\SmartOrganizer-HIERARCHICAL-EXCLUSIONS-TEST.flo"
 *
 * Output: SmartOrganizer-EXCLUSION-PREFLIGHT-TEST.flo alongside input.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const arg=process.argv[2];
if (!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg))
  throw new Error('Provide an existing native .flo file as the first argument.');
const input=resolve(arg);
const output=join(dirname(input),'SmartOrganizer-EXCLUSION-PREFLIGHT-TEST.flo');
if (existsSync(output)) throw new Error(`Output already exists; no changes made: ${output}`);
const original=Buffer.from(readFileSync(input));
const model=toModel(new Uint8Array(original));
if (model.version!==115 || model.blocks.length<115)
  throw new Error(`Expected a recent SmartOrganizer flow in format v115; got v${model.version}, ${model.blocks.length} blocks.`);
if (!original.equals(Buffer.from(fromModel(model))))
  throw new Error('Unchanged native round-trip is not byte-for-byte identical; refusing to edit.');
const repr=(v:unknown)=>v===undefined?'':renderExpression(v as never);
const find=(typeId:number,pred:(b:Block)=>boolean,name:string):Block=>{
  const matches=model.blocks.filter(b=>b.typeId===typeId && pred(b));
  if(matches.length!==1) throw new Error(`${name}: expected one block, found ${matches.length}.`);
  return matches[0];
};
const mainList=find(1064,b=>repr(b.raw.varFiles)==='allFiles','Actual sorting scan');
const mainMenu=find(1052,b=>repr(b.raw.varSelectedIndices)==='mainMenuSelection','Main menu');
const inbound=model.connections.filter(c=>c.to===mainList.id);
if(inbound.length!==1) throw new Error(`Expected one connection into file scan, found ${inbound.length}.`);
if(model.blocks.some(b=>b.typeId===1053 && repr(b.raw.title).includes('Exclusion preflight')))
  throw new Error('This preflight has already been inserted.');
const outgoingMoveCount=model.blocks.filter(b=>b.typeId===1067).length;
const journalWriteCount=model.blocks.filter(b=>b.typeId===1070).length;
const originalBlockCount=model.blocks.length;
const originalConnectionCount=model.connections.length;
function expr(b:Block,field:string,value:string){
  if(fieldKind(b.typeId,field)!=='expression') throw new Error(`${b.id}.${field}: not an expression field.`);
  b.raw[field]=parseExpression(value);
}
function add(typeId:number,x:number,y:number,args:Record<string,string>):Block{
  const b=createBlock(model,typeId,x,y);
  for(const [k,v] of Object.entries(args)) expr(b,k,v);
  return b;
}
const verify=add(1058,mainList.x-26,mainList.y-15,{
  expression:'contains(excludedFolders, sourceFolder)'
});
const bad=add(1335,mainList.x-10,mainList.y-10,{
  startActivity:'1',title:'"Unsafe exclusion"',
  message:'"Your entire source folder appears in the exclusion list:\\n" ++ sourceFolder ++ "\\n\\nSorting is cancelled. Go back and choose only the folders to exclude."'
});
const confirm=add(1053,mainList.x-25,mainList.y-6,{
  startActivity:'1',title:'"Exclusion preflight | review"',
  message:'"Source folder:\\n" ++ sourceFolder ++ "\\n\\nSelected exclusions (" ++ #excludedFolders ++ "):\\n" ++ (#excludedFolders = 0 ? "(none)" : join(excludedFolders, "\\n")) ++ "\\n\\nContinue to scan? No files are moved until the later sorting preview is approved."',
  positive:'"Scan files"', negative:'"Cancel"'
});
connect(model,inbound[0].from,inbound[0].port,verify.id);
connect(model,verify.id,'onPositive',bad.id);
connect(model,bad.id,'onComplete',mainMenu.id);
connect(model,verify.id,'onNegative',confirm.id);
connect(model,confirm.id,'onPositive',mainList.id);
connect(model,confirm.id,'onNegative',mainMenu.id);
const problems=validateModel(model);
if(problems.length) throw new Error('Invalid model: '+problems.join('; '));
const findings=lintFlow(model);
if(findings.some(f=>f.severity==='error')) throw new Error('Lint errors: '+formatFindings(findings));
const result=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(result));
if(reload.blocks.length!==originalBlockCount+3 ||
   reload.connections.length!==originalConnectionCount+5 ||
   reload.blocks.filter(b=>b.typeId===1067).length!==outgoingMoveCount ||
   reload.blocks.filter(b=>b.typeId===1070).length!==journalWriteCount)
  throw new Error(`Unexpected structural change (${reload.blocks.length} blocks, ${reload.connections.length} links). No output written.`);
const reloadProblems=validateModel(reload);
const reloadLint=lintFlow(reload);
if(reloadProblems.length || reloadLint.some(f=>f.severity==='error'))
  throw new Error('Reload validation failed: '+reloadProblems.join('; ')+' '+formatFindings(reloadLint));
writeFileSync(output,result,{flag:'wx'});
console.log('SUCCESS:',output);
console.log(`Native v${reload.version}; blocks ${reload.blocks.length}; connections ${reload.connections.length}`);
console.log('Checks: source-folder exclusion guard; review selected exclusion paths before full scan.');
console.log('No sorting logic, journal-write or file-move blocks were modified.');
console.log('Lint findings:',formatFindings(reloadLint) || 'none');
