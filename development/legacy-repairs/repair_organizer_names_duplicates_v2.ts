/**
 * Smart File Organizer Pro — filename/date preservation and collision routing.
 * Place in AutomateWebBuilder repository root.
 * Run: .\node_modules\.bin\tsx.cmd .\repair_organizer_names_duplicates.ts "C:\path\input.flo"
 *
 * Creates a new FLO; never overwrites the input. Routes *filename collisions*
 * into sourceFolder/Duplicates/<Category>/ with numeric suffixes. This is not
 * byte-identical content deduplication. Never runs Android file operations.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type FlowModel, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';

const name = process.argv[2];
if (!name || !existsSync(name) || !name.toLowerCase().endsWith('.flo')) {
  throw new Error('Usage: tsx repair_organizer_names_duplicates.ts "C:\\path\\input.flo"');
}
const input = resolve(name);
const output = join(dirname(input), basename(input, '.flo') + '-NAMES-DUPLICATES-TEST.flo');
if (existsSync(output)) throw new Error(`Output already exists. Refusing to overwrite: ${output}`);
const bytes = new Uint8Array(readFileSync(input));
const m = toModel(bytes);
if (m.version !== 115 || m.blocks.length !== 113 || m.connections.length !== 151) {
  throw new Error(`Expected the validated v115 113-block/151-connection baseline; found v${m.version} ${m.blocks.length} blocks ${m.connections.length} connections.`);
}
const originalReencoded = fromModel(m);
if (!Buffer.from(bytes).equals(Buffer.from(originalReencoded))) {
  throw new Error('Input was not a byte-exact round-trip. No output generated.');
}
function render(node: unknown): string {
  if (node === null || node === undefined) return '';
  return renderExpression(node as never);
}
function hasAssignedVar(b: Block, varName: string) {
  return b.typeId === 1012 && render(b.raw.variable) === varName;
}
function one(typeId: number, predicate: (b:Block)=>boolean, description:string): Block {
  const found = m.blocks.filter(b => b.typeId === typeId && predicate(b));
  if (found.length !== 1) throw new Error(`${description}: expected exactly one block; found ${found.length}`);
  return found[0];
}
function setExpr(b: Block, field: string, source: string) {
  if (fieldKind(b.typeId, field) !== 'expression') throw new Error(`#${b.id}.${field} isn't an expression`);
  b.raw[field] = parseExpression(source);
}
function edge(from: Block, port: string) {
  return m.connections.find(c => c.from === from.id && c.port === port)?.to;
}
function expectEdge(from: Block, port: string, to: Block) {
  if (edge(from,port) !== to.id) throw new Error(`Unexpected connection from #${from.id}.${port}: ${edge(from,port)} (expected ${to.id})`);
}
function add(typeId: number, x:number, y:number, expressions:Record<string,string>, targets:Record<string,string> = {}) {
  const b=createBlock(m,typeId,x,y);
  for (const [key,value] of Object.entries(expressions)) setExpr(b,key,value);
  for (const [key,value] of Object.entries(targets)) {
    if (fieldKind(typeId,key) !== 'variable') throw new Error(`Unexpected variable field ${key} on ${typeId}`);
    b.raw[key]=variableRef(value);
  }
  return b;
}
// Identify by semantic role, never by fragile renumbered block IDs.
const extension = one(1012, b=>hasAssignedVar(b,'extension'), 'extension assignment');
const baseName = one(1012, b=>hasAssignedVar(b,'baseName'), 'baseName assignment');
const newFileName = one(1012, b=>hasAssignedVar(b,'newFileName'), 'newFileName assignment');
const categoryPath = one(1012, b=>hasAssignedVar(b,'categoryPath'), 'categoryPath assignment');
const destFile = one(1012, b=>hasAssignedVar(b,'destinationFile') && render(b.raw.value).trim() === 'categoryPath ++ "/" ++ newFileName', 'initial destination assignment');
const loop = one(1073, b=>render(b.raw.container)==='allFiles', 'per-file loop');
const resetExclude = one(1012, b=>hasAssignedVar(b,'isExcluded') && render(b.raw.value)==='0', 'per-file exclude reset');
const exclusionDecision = one(1058, b=>render(b.raw.expression).includes('isExcluded') && render(b.raw.expression).includes('1'), 'exclusion decision');
const filename = one(1012, b=>hasAssignedVar(b,'fileName'), 'filename assignment');
const existingDest = one(1174, b=>render(b.raw.path)==='destinationFile', 'destination exists check');
const plannedDup = one(1058, b=>render(b.raw.expression).includes('plannedDestinations') && render(b.raw.expression).includes('destinationFile'), 'planned destination collision check');
const suffix = one(1012, b=>hasAssignedVar(b,'destinationFile') && render(b.raw.value).includes('collisionNumber'), 'collision suffix assignment');
const collisionInit = one(1012, b=>hasAssignedVar(b,'collisionNumber') && render(b.raw.value)==='1', 'collision number init');
const choice = one(1052, b=>render(b.raw.choiceTitles).includes('No sort / rename'), 'rename mode choice');

expectEdge(loop,'onEachElement', resetExclude);
expectEdge(exclusionDecision,'onNegative',filename);
expectEdge(existingDest,'onPositive',suffix);
expectEdge(plannedDup,'onPositive',suffix);

// Why this fixes the original Android test: split(fileName, ".") used '.' as a
// regular expression wildcard. Use regex explicitly and preserve suffix.
setExpr(extension, 'value', String.raw`matches(fileName, ".*\\.[^.]+$") != null ? lowerCase(replaceAll(fileName, "^.*\\.", "")) : ""`);
setExpr(baseName, 'value', String.raw`extension = "" ? fileName : replaceAll(fileName, "\\.[^.]+$", "")`);
// Mode 1 (Date): preserve original name too, rather than replacing it with a bare date.
// Mode 2: Date_Name. Mode 3: Name_Date (default). Mode 0/4: original filename.
setExpr(newFileName, 'value', String.raw`sortMode = 0 ? fileName : sortMode = 1 ? baseName ++ "_" ++ dateText ++ (extension = "" ? "" : "." ++ extension) : sortMode = 2 ? dateText ++ "_" ++ baseName ++ (extension = "" ? "" : "." ++ extension) : sortMode = 3 ? baseName ++ "_" ++ dateText ++ (extension = "" ? "" : "." ++ extension) : fileName`);
setExpr(choice,'preselected','[3]');

// Never reprocess the dedicated duplicate bin during recursive scans.
const skipDuplicateBin = add(1058,resetExclude.x-13,resetExclude.y-3,{
  expression:'substr(currentFile, 0, #(sourceFolder ++ "/Duplicates/")) = sourceFolder ++ "/Duplicates/"'
});
connect(m,loop.id,'onEachElement',skipDuplicateBin.id);
connect(m,skipDuplicateBin.id,'onPositive',loop.id);
connect(m,skipDuplicateBin.id,'onNegative',resetExclude.id);

// Expose a fresh flag for each source file. DO NOT reset it while checking
// collisions within the same file, otherwise the rerouting would loop forever.
const initFlag=add(1012, filename.x-8, filename.y-4, {value:'0'}, {variable:'isDuplicateCollision'});
connect(m, exclusionDecision.id,'onNegative',initFlag.id);
connect(m,initFlag.id,'onComplete',filename.id);

// Collisions can arise from a file already on disk OR another planned move.
// First collision: send into Duplicates/<category> using original proposed name.
// More collisions there: numeric suffix using the existing collision loop.
const firstConflict=add(1058,suffix.x-15,suffix.y-3,{expression:'isDuplicateCollision = 0'});
const markConflict=add(1012,suffix.x-15,suffix.y+3,{value:'1'},{variable:'isDuplicateCollision'});
const duplicatesPath=add(1012,suffix.x-15,suffix.y+9,{value:'sourceFolder ++ "/Duplicates/" ++ category'},{variable:'categoryPath'});
const duplicatesFile=add(1012,suffix.x-15,suffix.y+15,{value:'categoryPath ++ "/" ++ newFileName'},{variable:'destinationFile'});
const resetCounter=add(1012,suffix.x-15,suffix.y+21,{value:'1'},{variable:'collisionNumber'});
connect(m,existingDest.id,'onPositive',firstConflict.id);
connect(m,plannedDup.id,'onPositive',firstConflict.id);
connect(m,firstConflict.id,'onPositive',markConflict.id);
connect(m,firstConflict.id,'onNegative',suffix.id);
connect(m,markConflict.id,'onComplete',duplicatesPath.id);
connect(m,duplicatesPath.id,'onComplete',duplicatesFile.id);
connect(m,duplicatesFile.id,'onComplete',resetCounter.id);
connect(m,resetCounter.id,'onComplete',existingDest.id);

// In case of source under the Duplicates directory when recursive mode is on,
// leave unchanged: the user must exclude Duplicates before subsequent runs.
const issues=validateModel(m);
if (issues.length) throw new Error('Model validation failed:\n'+issues.join('\n'));
const changed=fromModel(m);
const reload=toModel(changed);
const again=validateModel(reload);
if (again.length) throw new Error('Reload validation failed:\n'+again.join('\n'));
if (reload.blocks.length!==m.blocks.length || reload.connections.length!==m.connections.length) throw new Error('Block or connection loss during serialization.');
if (reload.blocks.length!==120 || reload.connections.length!==160) {
  // Guard against accidental branch edits; 7 new blocks + 9 net connections.
  throw new Error(`Unexpected output counts: ${reload.blocks.length} blocks / ${reload.connections.length} edges; no file written`);
}
writeFileSync(output, changed);
console.log('SUCCESS:',output);
console.log('Blocks:',reload.blocks.length,'Connections:',reload.connections.length);
console.log('Fixed: literal-dot extension extraction, original basename+date+extension, date default, filename conflicts to Duplicates/<Category>.');
console.log('CAUTION: filename collision is not proof of identical content; test with disposable files only.');
