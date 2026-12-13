/**
 * Smart File Organizer Pro — hierarchical, multi-level exclusion selector.
 *
 * Native AutomateWebBuilder .flo patch; input is never overwritten.
 * Preserve selection across branches: exclude Android AND Download/1DM while
 * sorting /storage/emulated/0. Selecting a parent excludes all descendants.
 *
 * Run from AutomateWebBuilder root:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Hierarchical_Exclusions.ts "C:\path\working.flo"
 *
 * Output: <same directory>/SmartOrganizer-HIERARCHICAL-EXCLUSIONS-TEST.flo
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const file = process.argv[2];
if (!file || !file.toLowerCase().endsWith('.flo') || !existsSync(file)) {
  throw new Error('Usage: tsx SmartOrganizer_Hierarchical_Exclusions.ts <existing .flo>');
}
const input = resolve(file);
const output = join(dirname(input), 'SmartOrganizer-HIERARCHICAL-EXCLUSIONS-TEST.flo');
if (existsSync(output)) throw new Error('Output already exists; rename it before rerunning: ' + output);
const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
const beforeBlocks = model.blocks.length, beforeLinks = model.connections.length;
if (model.version !== 115 || beforeBlocks < 115 || beforeBlocks > 200) {
  throw new Error(`Expected recent Smart Organizer native v115; found v${model.version}, ${beforeBlocks} blocks`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Input cannot be round-tripped byte-for-byte. Nothing changed.');
}
const show = (v: unknown) => v == null ? '' : renderExpression(v as never);
function one(type: number, predicate: (b:Block)=>boolean, label: string): Block {
  const found = model.blocks.filter(b=>b.typeId===type && predicate(b));
  if(found.length!==1) throw new Error(`${label}: expected 1 block, found ${found.length}. No output written.`);
  return found[0];
}
function expression(b: Block, key: string, value: string) {
  if(fieldKind(b.typeId,key)!=='expression') throw new Error(`#${b.id}.${key} not expression field`);
  b.raw[key] = parseExpression(value);
}
function varOut(b: Block, key: string, name: string) {
  if(fieldKind(b.typeId,key)!=='variable') throw new Error(`#${b.id}.${key} not output variable field`);
  b.raw[key] = variableRef(name);
}
function add(type: number, x: number, y: number, inputs: Record<string,string>={}, vars: Record<string,string>={}): Block {
  const b=createBlock(model,type,x,y);
  for(const [key,value] of Object.entries(inputs)) expression(b,key,value);
  for(const [key,value] of Object.entries(vars)) varOut(b,key,value);
  return b;
}
function next(b:Block,port:string):string|undefined {
  return model.connections.find(c=>c.from===b.id && c.port===port)?.to;
}
function ensure(ok:unknown, msg:string): asserts ok { if(!ok) throw new Error(msg); }

if(model.blocks.some(b=>b.typeId===1012 && show(b.raw.variable)==='excludeBrowsePath')) {
  throw new Error('Hierarchical exclusion browser is already installed in this file.');
}
const list=one(1064,b=>show(b.raw.varFiles)==='directoryPaths','exclusion File list');
const mainScan=one(1064,b=>show(b.raw.varFiles)==='allFiles','actual sorting File list');
ensure(show(mainScan.raw.recursive)==='recursiveMode','Main scan recursion changed unexpectedly');
const confirmId=next(list,'onComplete');
const gate=model.blocks.find(b=>b.id===confirmId);
ensure(gate?.typeId===1053 && show(gate.raw.title).includes('Exclude'),
       'Expected exclusion confirmation after directory File list');
const choiceId=next(gate,'onPositive');
const choice=model.blocks.find(b=>b.id===choiceId);
ensure(choice?.typeId===1052 && show(choice.raw.varSelectedIndices)==='excludedIndices',
       'Expected existing multiselect exclusion choice');
const accumulateId=next(choice,'onPositive');
const accumulate=model.blocks.find(b=>b.id===accumulateId);
ensure(accumulate?.typeId===1012 && show(accumulate.raw.variable)==='excludedFolders',
       'Expected assignment after exclusion choice');
const continueId=next(accumulate,'onComplete');
ensure(continueId && model.blocks.some(b=>b.id===continueId),
       'Missing sorting continuation after exclusions');
const bypassId=next(gate,'onNegative');
ensure(bypassId && model.blocks.some(b=>b.id===bypassId),
       'Missing No-exclusions branch');
const inbound = model.connections.filter(c=>c.to===list.id).map(c=>({from:c.from,port:c.port}));
ensure(inbound.length>=1 && inbound.length<=4,
       `Unexpected incoming connections to exclusion File list: ${inbound.length}`);
const oldActualMoves=model.blocks.filter(b=>b.typeId===1067).length;
const oldJournalWrites=model.blocks.filter(b=>b.typeId===1070).length;

// Move the YES/NO exclusion confirmation BEFORE the directory list. When the
// user navigates deeper, the directory list can loop without asking again.
const initBrowse=add(1012,list.x-29,list.y-12,{value:'sourceFolder'},{variable:'excludeBrowsePath'});
const initExcluded=add(1012,list.x-29,list.y-6,{value:'[]'},{variable:'excludedFolders'});
for(const edge of inbound) connect(model,edge.from,edge.port,initBrowse.id);
connect(model,initBrowse.id,'onComplete',initExcluded.id);
connect(model,initExcluded.id,'onComplete',gate.id);
connect(model,gate.id,'onPositive',list.id);
// gate.NO remains connected to its old path, which initializes [] then sorts.
expression(list,'path','excludeBrowsePath');
expression(list,'recursive','0'); // Only immediate folders for this browse level.

// Build readable names and preselected checkbox indices each time we browse.
const resetLabels=add(1012,list.x+9,list.y+6,{value:'[]'},{variable:'excludeFolderLabels'});
const resetSelected=add(1012,list.x+9,list.y+12,{value:'[]'},{variable:'excludePreselected'});
const each=add(1073,list.x+9,list.y+18,{container:'directoryPaths'},
               {varEntryValue:'excludeCandidatePath',varEntryIndex:'excludeCandidateIndex'});
const appendLabel=add(1009,list.x+23,list.y+18,
                      {value:'split(excludeCandidatePath, "/")[-1]'},
                      {varArray:'excludeFolderLabels'});
const isSelected=add(1058,list.x+23,list.y+24,
                     {expression:'contains(excludedFolders, excludeCandidatePath)'});
const appendPreselected=add(1009,list.x+23,list.y+30,
                            {value:'excludeCandidateIndex'},
                            {varArray:'excludePreselected'});
connect(model,list.id,'onComplete',resetLabels.id);
connect(model,resetLabels.id,'onComplete',resetSelected.id);
connect(model,resetSelected.id,'onComplete',each.id);
connect(model,each.id,'onEachElement',appendLabel.id);
connect(model,appendLabel.id,'onComplete',isSelected.id);
connect(model,isSelected.id,'onPositive',appendPreselected.id);
connect(model,isSelected.id,'onNegative',each.id);
connect(model,appendPreselected.id,'onComplete',each.id);
const hasFolders=add(1058,list.x+10,list.y+38,{expression:'#directoryPaths > 0'});
connect(model,each.id,'onComplete',hasFolders.id);

// Multi-select works on ONE level. Use set operations so unchecking a folder
// during a later visit really removes it, without erasing another level's picks.
expression(choice,'title','"EXCLUDE | " ++ excludeBrowsePath');
expression(choice,'choiceTitles','excludeFolderLabels');
expression(choice,'preselected','excludePreselected');
expression(choice,'multiselect','1');
expression(choice,'noselect','1');
expression(choice,'sort','0');
expression(choice,'startActivity','1');
delete choice.raw.choiceDescriptions;
expression(accumulate,'value',
  'union(except(excludedFolders, directoryPaths), sift(directoryPaths, excludedIndices))');
connect(model,hasFolders.id,'onPositive',choice.id);

// Choose what to do after checking folders at the current level.
const action=add(1052,gate.x+50,gate.y+15,{
  startActivity:'1',
  title:'"EXCLUDE | " ++ #excludedFolders ++ " selected"',
  choiceTitles:JSON.stringify([
    'Finish — use selected exclusions',
    'Browse inside another folder',
    'Up one folder',
    'Review selected exclusions'
  ]),
  choiceDescriptions:JSON.stringify([
    'Continue to sorting with all saved selections',
    'Select a folder to open and choose more exclusions',
    'Return toward the originally selected source folder',
    'See all selected paths; change selections by revisiting a level'
  ]),
  preselected:'[0]',multiselect:'0',sort:'0'
},{varSelectedIndices:'excludeActionChoice'});
connect(model,accumulate.id,'onComplete',action.id);
connect(model,choice.id,'onNegative',action.id);
connect(model,hasFolders.id,'onNegative',action.id);
connect(model,action.id,'onNegative',continueId); // cancel action menu goes to preview with saved picks
const finished=add(1058,action.x+7,action.y+6,{expression:'excludeActionChoice[0] = 0'});
const wantsBrowse=add(1058,action.x+7,action.y+12,{expression:'excludeActionChoice[0] = 1'});
const wantsUp=add(1058,action.x+7,action.y+18,{expression:'excludeActionChoice[0] = 2'});
connect(model,action.id,'onPositive',finished.id);
connect(model,finished.id,'onPositive',continueId);
connect(model,finished.id,'onNegative',wantsBrowse.id);
connect(model,wantsBrowse.id,'onNegative',wantsUp.id);

// Browse current level using readable folder names, not full internal paths.
const browseHasChildren=add(1058,action.x+20,action.y+12,
                            {expression:'#directoryPaths > 0'});
const browse=add(1052,action.x+34,action.y+12,{
  startActivity:'1',title:'"OPEN | " ++ excludeBrowsePath',
  choiceTitles:'excludeFolderLabels',multiselect:'0',sort:'0',preselected:'[0]'
},{varSelectedIndices:'excludeBrowseSelection'});
const enter=add(1012,action.x+34,action.y+18,
                {value:'directoryPaths[excludeBrowseSelection[0]]'},
                {variable:'excludeBrowsePath'});
const empty=add(1335,action.x+34,action.y+5,{
  startActivity:'1',title:'"No subfolders"',
  message:'"This folder has no direct subfolders. Use Up or Finish."'
});
connect(model,wantsBrowse.id,'onPositive',browseHasChildren.id);
connect(model,browseHasChildren.id,'onPositive',browse.id);
connect(model,browseHasChildren.id,'onNegative',empty.id);
connect(model,empty.id,'onComplete',action.id);
connect(model,browse.id,'onPositive',enter.id);
connect(model,browse.id,'onNegative',action.id);
connect(model,enter.id,'onComplete',list.id);

// Up never leaves the chosen source folder (including internal-storage root).
const atRoot=add(1058,action.x+20,action.y+24,
                 {expression:'excludeBrowsePath = sourceFolder'});
const goUp=add(1012,action.x+34,action.y+26,
               {value:'replaceAll(excludeBrowsePath, "/[^/]+$", "")'},
               {variable:'excludeBrowsePath'});
connect(model,wantsUp.id,'onPositive',atRoot.id);
connect(model,atRoot.id,'onPositive',action.id);
connect(model,atRoot.id,'onNegative',goUp.id);
connect(model,goUp.id,'onComplete',list.id);

const review=add(1335,action.x+20,action.y+31,{
  startActivity:'1',title:'"Selected folder exclusions"',
  message:'#excludedFolders = 0 ? "No folders excluded yet." : join(excludedFolders, "\\n")'
});
connect(model,wantsUp.id,'onNegative',review.id);
connect(model,review.id,'onComplete',action.id);

const structural=validateModel(model);
if(structural.length) throw new Error('Model validation failed:\n'+structural.join('\n'));
const lint=lintFlow(model);
if(lint.some(x=>x.severity==='error')) throw new Error('Lint before save:\n'+formatFindings(lint));
const bytes=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(bytes));
if(reload.version!==115 || reload.blocks.length!==model.blocks.length ||
   reload.connections.length!==model.connections.length) {
  throw new Error('Native export changed blocks or connections. No output saved.');
}
if(reload.blocks.filter(b=>b.typeId===1067).length!==oldActualMoves ||
   reload.blocks.filter(b=>b.typeId===1070).length!==oldJournalWrites) {
  throw new Error('File-move/journal-write block count unexpectedly changed.');
}
const outputExclusionList=reload.blocks.find(b=>b.id===list.id);
if(!outputExclusionList || show(outputExclusionList.raw.path)!=='excludeBrowsePath' ||
   show(outputExclusionList.raw.recursive)!=='0') {
  throw new Error('Browse path or nonrecursive listing failed to survive export.');
}
const reIssues=validateModel(reload), reLint=lintFlow(reload);
if(reIssues.length || reLint.some(x=>x.severity==='error')) {
  throw new Error('Reload validation failed:\n'+reIssues.join('\n')+'\n'+formatFindings(reLint));
}
const gainedBlocks=reload.blocks.length-beforeBlocks;
const gainedLinks=reload.connections.length-beforeLinks;
if(gainedBlocks!==20) {
  throw new Error(`Unexpected added blocks: ${gainedBlocks} (expected 20). No output saved.`);
}
writeFileSync(output,bytes,{flag:'wx'});
console.log('SUCCESS:',output);
console.log(`Native FLO v${reload.version}; ${reload.blocks.length} blocks (${gainedBlocks} new); ${reload.connections.length} connections (${gainedLinks>=0?'+':''}${gainedLinks}).`);
console.log(`Lint: ${reLint.filter(x=>x.severity==='error').length} errors, ${reLint.filter(x=>x.severity==='warning').length} warnings`);
console.log('Multi-level selection: check Android at root -> Browse into Download -> check 1DM -> Finish.');
console.log('A checked parent automatically excludes its descendants during sorting; no Android files are touched by this patch.');
