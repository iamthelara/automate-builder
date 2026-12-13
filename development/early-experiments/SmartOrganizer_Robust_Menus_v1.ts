/**
 * Smart File Organizer Pro — robust menu + safe re-scan protections (v1).
 * Input: the successful native 120-block, 160-connection -NAMES-DUPLICATES-TEST.flo.
 * Run from AutomateWebBuilder project root:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Robust_Menus_v1.ts "C:\path\120-block-flow.flo"
 * Creates a new -ROBUST-MENUS-TEST.flo alongside the input. Never overwrites.
 * Does NOT run Android file operations; only modifies the native flow graph.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const source = process.argv[2];
if (!source || !existsSync(source) || !source.toLowerCase().endsWith('.flo'))
  throw new Error('Usage: tsx SmartOrganizer_Robust_Menus_v1.ts "C:\\path\\120-block-flow.flo"');
const input = resolve(source);
const output = join(dirname(input), basename(input,'.flo') + '-ROBUST-MENUS-TEST.flo');
if (existsSync(output)) throw new Error('Refusing to overwrite: '+output);
const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
if (model.version !== 115 || model.blocks.length !== 120 || model.connections.length !== 160)
  throw new Error(`Expected v115 / 120 blocks / 160 connections, got v${model.version} / ${model.blocks.length} / ${model.connections.length}`);
if (!original.equals(Buffer.from(fromModel(model))))
  throw new Error('Input does not round-trip byte-for-byte. No changes made.');
const r = (e:unknown) => e == null ? '' : renderExpression(e as never);
function one(type:number,pred:(b:Block)=>boolean,description:string): Block {
  const results = model.blocks.filter(b=>b.typeId===type && pred(b));
  if(results.length!==1) throw new Error(`${description}: expected one block, got ${results.length}`);
  return results[0];
}
function expr(b:Block,key:string,value:string) {
  if(fieldKind(b.typeId,key)!=='expression') throw new Error(`#${b.id}.${key}: not an expression`);
  b.raw[key]=parseExpression(value);
}
function variable(b:Block,key:string,value:string) {
  if(fieldKind(b.typeId,key)!=='variable') throw new Error(`#${b.id}.${key}: not a variable output`);
  b.raw[key]=variableRef(value);
}
function target(b:Block,port:string) {return model.connections.find(c=>c.from===b.id && c.port===port)?.to;}
function add(type:number,x:number,y:number,fields:Record<string,string>={},vars:Record<string,string>={}) {
  const b=createBlock(model,type,x,y);
  for(const [key,value] of Object.entries(fields)) expr(b,key,value);
  for(const [key,value] of Object.entries(vars)) variable(b,key,value);
  return b;
}
function message(title:string,content:string,x:number,y:number) {
  return add(1335,x,y, {startActivity:'1',title:JSON.stringify(title),message:JSON.stringify(content)});
}
function expect(b:Block,port:string,expected:string|undefined,reason:string) {
  if(target(b,port)!==expected) throw new Error(`${reason}: #${b.id}.${port} -> ${target(b,port)}, expected ${expected}`);
}
const main = one(1052,b=>r(b.raw.choiceTitles).includes('Undo Previous Sorting') && r(b.raw.choiceTitles).includes('View Sorting History'),'main menu');
const undoCheck = one(1058,b=>r(b.raw.expression).replaceAll(' ','')==='mainMenuSelection[0]=1','Undo menu condition');
const fileLoop=one(1073,b=>r(b.raw.container)==='allFiles','file planning loop');
const oldEntry = target(fileLoop,'onEachElement');
if (!oldEntry) throw new Error('File loop has no DO connector.');
const prior = model.blocks.find(b=>b.id===oldEntry);
if(!prior || prior.typeId!==1058 || !r(prior.raw.expression).includes('Duplicates/'))
  throw new Error('Expected previously installed Duplicates-bin guard at loop DO.');
const oldHistory = target(undoCheck,'onNegative');
if(!oldHistory) throw new Error('Undo NO branch is not connected to History.');

// 1. Protect existing outputs: recursing from an already-sorted parent should
// not rescan and date-rename the contents of Documents/, Videos/, etc.
// This intentionally protects top-level category folders only.
const protectedNames = ['Documents','Images','Videos','Audio','Spreadsheets','Presentations',
  'Archives','Applications','Ebooks','Code','Fonts','No Extension','Unknown Extensions',
  'Subtitles','Databases','Design','Configurations','Disk Images','Backups','Torrents',
  'Duplicates','SmartOrganizer'];
const protectedExpr =
  `contains(${JSON.stringify(protectedNames)}, split(substr(currentFile, #sourceFolder + 1), "/")[0])`;
const skipOrganized=add(1058, prior.x-12, prior.y-8, {expression:protectedExpr});
connect(model,fileLoop.id,'onEachElement',skipOrganized.id);
connect(model,skipOrganized.id,'onPositive',fileLoop.id);
connect(model,skipOrganized.id,'onNegative',prior.id);

// 2. Rename protection: if a filename already ends in _YYYY-MM-DD, don't append
// a second timestamp. Preserve all extensions, including multiple-dot names.
const newName=one(1012,b=>r(b.raw.variable)==='newFileName','filename builder');
const dateSuffix = String.raw`matches(baseName, ".*_[0-9]{4}-[0-9]{2}-[0-9]{2}$") != null`;
const ext = '(extension = "" ? "" : "." ++ extension)';
expr(newName,'value',
  `sortMode = 0 ? fileName : (${dateSuffix}) ? fileName : sortMode = 1 ? baseName ++ "_" ++ dateText ++ ${ext} : sortMode = 2 ? dateText ++ "_" ++ baseName ++ ${ext} : sortMode = 3 ? baseName ++ "_" ++ dateText ++ ${ext} : fileName`);

// 3. Expand offline extension categories without replacing existing rules.
const category=one(1012,b=>r(b.raw.variable)==='category','category classifier');
const existingCat=r(category.raw.value);
const anchor='extension = "" ? "No Extension"';
if(!existingCat.includes(anchor)) throw new Error('Category expression has changed; refusing to patch blindly.');
const more = [
 ['Subtitles','srt|vtt|ass|ssa|sub|smi'],
 ['Databases','db|sqlite|sqlite3|sql|mdb|accdb'],
 ['Design','psd|ai|eps|svg|fig|sketch|blend|dwg|dxf'],
 ['Configurations','json|yaml|yml|xml|toml|ini|cfg|conf|properties'],
 ['Disk Images','iso|img|vhd|vhdx|vmdk'],
 ['Backups','bak|backup|ab|tib|bkf'],
 ['Torrents','torrent']
 ];
const insertion=more.map(([folder,extensions])=>
 `matches(extension, "^(${extensions})$") != null ? ${JSON.stringify(folder)} : `).join('');
expr(category,'value',existingCat.replace(anchor,insertion+anchor));

// 4. Clearer dialog labels and descriptions. Keep original indices (0/1/2).
expr(main,'title','"SMART FILE ORGANIZER  |  Home"');
expr(main,'choiceTitles',JSON.stringify([
 '01  |  Organize files','02  |  Undo previous sort',
 '03  |  View sorting history','04  |  Tools & safety'
]));
expr(main,'choiceDescriptions',JSON.stringify([
 'Preview, categorize and rename files', 'Restore a prior sorting session',
 'Inspect sorting journals', 'Safeguards, available features and guidance'
]));
expr(main,'preselected','[0]');
expr(main,'sort','0');
const namingMenu=one(1052,b=>r(b.raw.choiceTitles).includes('No sort / rename'),'naming menu');
expr(namingMenu,'title','"ORGANIZE  |  Filename style"');
expr(namingMenu,'choiceTitles',JSON.stringify([
 'Keep original name', 'Name + date', 'Date + name', 'Name + date (default)', 'Keep original name (mode 5)'
]));
expr(namingMenu,'choiceDescriptions',JSON.stringify([
 'No renaming', 'Example: Report_2026-12-13.pdf',
 'Example: 2026-12-13_Report.pdf', 'Example: Report_2026-12-13.pdf', 'No renaming'
]));
expr(namingMenu,'preselected','[3]');
// Preserve existing sortMode indices even though modes 1 and 3 both retain Name + Date.

const preview=one(1053,b=>r(b.raw.title).includes('Smart Organizer - Preview'),'preview dialog');
expr(preview,'title','"REVIEW  |  Confirm file moves"');
expr(preview,'message',String.raw`"SOURCE: " ++ sourceFolder ++ "\n\nPlanned moves: " ++ plannedCount ++ "\nSkipped: " ++ skippedCount ++ "\nNaming: " ++ ["Original", "Name + Date", "Date + Name", "Name + Date", "Original"][sortMode] ++ "\n\nSorted category folders are protected. Filename collisions go to Duplicates/<Category>. No overwrite is intended.\n\nMove these files now?"`);

// 5. Add a fourth home option: a nested, read-only Tools & safety menu.
// Reuse existing routes: old option 0 -> Sort, 1 -> Undo, 2 -> History.
const toolsRoute=add(1058, undoCheck.x+15,undoCheck.y+6, {expression:'mainMenuSelection[0] = 3'});
connect(model,undoCheck.id,'onNegative',toolsRoute.id);
connect(model,toolsRoute.id,'onNegative',oldHistory);
const toolsMenu=add(1052, main.x+34,main.y+12,{
  startActivity:'1',title:'"TOOLS & SAFETY  |  Information"',
  choiceTitles:JSON.stringify(['Safety checklist','Supported categories','Back to home']),
  choiceDescriptions:JSON.stringify(['Before sorting or restoring files','Offline file-type classification','Return without changes']),
  multiselect:'0',preselected:'[0]',sort:'0'
 },{varSelectedIndices:'organizerToolsChoice'});
connect(model,toolsRoute.id,'onPositive',toolsMenu.id);
connect(model,toolsMenu.id,'onNegative',main.id);
const safetyRoute=add(1058,toolsMenu.x+5,toolsMenu.y+6,{expression:'organizerToolsChoice[0] = 0'});
connect(model,toolsMenu.id,'onPositive',safetyRoute.id);
const safetyMessage=message('Safety checklist',
  '1. Start with disposable files.\n2. Review planned count and source folder.\n3. Do not select system or app-data folders.\n4. Keep sorting journals.\n5. Undo checks file size, not content hash.\n6. Duplicates means name collision, not confirmed identical bytes.\n7. Avoid repeated sorting of the same source during execution.',
  toolsMenu.x+5,toolsMenu.y+12);
connect(model,safetyRoute.id,'onPositive',safetyMessage.id);
connect(model,safetyMessage.id,'onComplete',toolsMenu.id);
const rulesRoute=add(1058,toolsMenu.x+20,toolsMenu.y+12,{expression:'organizerToolsChoice[0] = 1'});
connect(model,safetyRoute.id,'onNegative',rulesRoute.id);
const rulesMessage=message('Available features',
  'Categories include media, documents, archives, code, eBooks, fonts, subtitles, databases, configurations, design files, backups and more.\n\nIncludes folder exclusions, recursive option, pre-move preview, name-collision bin, journals, History and Undo.\n\nNo scheduled monitoring, content-hash duplicate verification or trash cleanup in this build.',
  toolsMenu.x+20,toolsMenu.y+18);
connect(model,rulesRoute.id,'onPositive',rulesMessage.id);
connect(model,rulesMessage.id,'onComplete',toolsMenu.id);
connect(model,rulesRoute.id,'onNegative',main.id);

const issues=validateModel(model);
if(issues.length) throw new Error('Validation failed:\n'+issues.join('\n'));
const lint=lintFlow(model);
const errors=lint.filter(x=>x.severity==='error');
if(errors.length) throw new Error('Lint errors:\n'+formatFindings(errors));
const bytes=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(bytes));
if(reload.blocks.length!==model.blocks.length || reload.connections.length!==model.connections.length)
  throw new Error('Save/reload lost blocks or connections.');
const again=validateModel(reload);
if(again.length) throw new Error('Reload validation failed:\n'+again.join('\n'));
if(reload.blocks.length!==127 || reload.connections.length!==172)
  throw new Error(`Unexpected block/connection count ${reload.blocks.length}/${reload.connections.length}; no output created`);
writeFileSync(output,bytes);
console.log('SUCCESS:',output);
console.log('Blocks:',reload.blocks.length,'Connections:',reload.connections.length);
console.log('Added: organized-folder re-scan guard, expanded categories, idempotent date suffix, structured home and tools menu.');
console.log('NOTE: Static validation only. Do not run against valuable files until Android test and Undo verification.');

