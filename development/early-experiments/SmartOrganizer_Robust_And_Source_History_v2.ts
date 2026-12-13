/**
 * Smart File Organizer Pro - Robustness + history source-name upgrade (native .flo).
 *
 * Requires the working native AutomateWebBuilder model, NOT JSON import.
 * Accepts the History-DateTime-LABELS-FIX or Exclude-Immediate-Folders-v2
 * version (and compatible 135+ block variants). Input is NEVER overwritten.
 *
 * Changes:
 *   - Add chosen source folder to NEW journal filenames and History/Undo labels.
 *   - Prevent recursive re-sorting of existing category/legacy category folders.
 *   - Keep original extension including `.flo (1)` while classifying as FLO.
 *   - Normalize duplicated terminal dates only when user selected a naming mode.
 *   - Expand recognition of frequently encountered backup/config/automation files.
 *   - Present exclusion choices as immediate child directories only.
 *   - Leave journal record layout, duplicate collision routes and Undo logic intact.
 *
 * Run from C:\Users\YOUR_USERNAME\Desktop\AutomateWebBuilder:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Robust_And_Source_History_v2.ts "C:\path\latest.flo"
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  throw new Error('Provide the absolute path to your latest native Smart Organizer .flo.');
}
const input = resolve(supplied);
const output = join(dirname(input), 'SmartOrganizer-Robust-v2-FOLDER-HISTORY-TEST.flo');
if (existsSync(output)) {
  throw new Error(`Output exists: ${output}. Keep or rename it before rerunning; refusing overwrite.`);
}

const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
if (model.version !== 115 || model.blocks.length < 130 || model.blocks.length > 175) {
  throw new Error(`Expected a v115 History-DateTime organizer of ~135 blocks; found v${model.version} with ${model.blocks.length} blocks. No changes.`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Input failed byte-exact native round-trip. Nothing written.');
}
const oldBlocks = model.blocks.length;
const oldConnections = model.connections.length;
const r = (node: unknown): string => node == null ? '' : renderExpression(node as never);
function one(type: number, predicate: (b:Block)=>boolean, label:string): Block {
  const found = model.blocks.filter(b => b.typeId === type && predicate(b));
  if (found.length !== 1) {
    throw new Error(`${label}: expected 1 block, matched ${found.length}. Nothing written.`);
  }
  return found[0];
}
function setExpr(b:Block, key:string, source:string) {
  if (fieldKind(b.typeId,key) !== 'expression') {
    throw new Error(`#${b.id}.${key} is not an expression field.`);
  }
  b.raw[key] = parseExpression(source);
}
function linkFrom(b:Block, port:string) {
  return model.connections.find(c=>c.from === b.id && c.port === port)?.to;
}
function assertSafe(stage: string, candidate: typeof model) {
  const structural = validateModel(candidate);
  if (structural.length) throw new Error(`${stage} model error:\n` + structural.join('\n'));
  const findings = lintFlow(candidate);
  if (findings.length) throw new Error(`${stage} lint findings:\n` + formatFindings(findings));
}

const mainScan = one(1064, b=>r(b.raw.varFiles)==='allFiles', 'actual sorting scan');
if (r(mainScan.raw.recursive) !== 'recursiveMode') {
  throw new Error('Sorting scan recursion changed unexpectedly. Refusing to edit.');
}
const folders = model.blocks.filter(b=>b.typeId===1012 && r(b.raw.variable)==='historyFolder');
if (folders.length !== 3 || folders.some(b=>r(b.raw.value)!=='storage("primary", "SmartOrganizer/History")')) {
  throw new Error('All three History folders must already use primary/SmartOrganizer/History.');
}

// A. Exclusion dialog: only direct children of selected source. This is
// deliberately separate from the actual recursive file scan above.
const excludeList = one(1064, b=>r(b.raw.varFiles)==='directoryPaths', 'exclusion directory list');
if (r(excludeList.raw.recursive)==='1') {
  setExpr(excludeList, 'recursive', '0');
  console.log(`Exclusion File list #${excludeList.id}: recursive 1 -> 0.`);
} else if (r(excludeList.raw.recursive)==='0') {
  console.log(`Exclusion File list #${excludeList.id}: already immediate-only.`);
} else {
  throw new Error(`Unexpected exclusion recursion: ${r(excludeList.raw.recursive)}`);
}
const exclusionMenu = one(1052, b=>r(b.raw.varSelectedIndices)==='excludedIndices', 'exclude choice');
if (r(exclusionMenu.raw.choiceDescriptions)==='directoryPaths') {
  delete exclusionMenu.raw.choiceDescriptions;
}

// B. Idempotent folder guard. Include category spellings from older builds as
// well as newer folders. Only the FIRST path segment under selected source is
// tested, so choosing Download/1DM directly remains possible.
const guard = one(1058, b=>{
  const e = r(b.raw.expression);
  return e.includes('contains(') && e.includes('sourceFolder') &&
         e.includes('currentFile') && e.includes('split(') && e.includes('Documents');
}, 'already-organized-folder guard');
const protectedFolders = [
  'documents','images','videos','audio','spreadsheets','presentations',
  'archives','applications','ebooks','e-books','code','fonts','no extension',
  'unknown extensions','others','other','subtitles','databases','design',
  'configurations','disk images','backups','torrents','duplicates','smartorganizer',
  'automation','widgets','vpn','certificates','audio presets',
  'android','.thumbnails'
];
const firstSegment = 'lowerCase(split(substr(currentFile, #sourceFolder + 1), "/")[0])';
const guardExpression = `contains(${JSON.stringify(protectedFolders)}, ${firstSegment})`;
setExpr(guard, 'expression', guardExpression);

// C. Handle a number appended AFTER an extension, e.g. .flo (1), without
// losing '(1)' or misclassifying the extension as 'FLO (1)'.
const ext = one(1012, b=>r(b.raw.variable)==='extension', 'extension extraction');
const basename = one(1012, b=>r(b.raw.variable)==='baseName', 'base name extraction');
const naming = one(1012, b=>r(b.raw.variable)==='newFileName', 'final filename expression');
setExpr(ext,'value', String.raw`matches(fileName, ".*\\.[^. ]+( \\([0-9]+\\))?$") != null ? lowerCase(replaceAll(fileName, "^.*\\.([^. ]+)( \\([0-9]+\\))?$", "$1")) : ""`);
setExpr(basename,'value', String.raw`extension = "" ? fileName : replaceAll(fileName, "\\.[^. ]+( \\([0-9]+\\))?$", "")`);

// Normalize doubled terminal YYYY-MM-DD dates and add the missing separator.
// We do NOT alter names in 'Keep original filename' mode, nor rewrite any
// existing category directories that are blocked by the guard above.
if (model.blocks.some(b=>b.typeId===1012 && r(b.raw.variable)==='normalizedBaseName')) {
  throw new Error('normalizedBaseName already exists. This upgrade should run only once.');
}
const afterBase = linkFrom(basename, 'onComplete');
if (!afterBase || afterBase !== naming.id) {
  throw new Error(`Expected baseName -> newFileName, found ${afterBase}. Refusing to change an unknown route.`);
}
const norm = createBlock(model,1012,basename.x+5,basename.y+3);
norm.raw.variable = variableRef('normalizedBaseName');
setExpr(norm, 'value', String.raw`replaceAll(replaceAll(baseName, "([0-9]{4}-[0-9]{2}-[0-9]{2})\\1$", "$1"), "(?<!_)([0-9]{4}-[0-9]{2}-[0-9]{2})$", "_$1")`);
connect(model,basename.id,'onComplete',norm.id);
connect(model,norm.id,'onComplete',naming.id);

// The original extension text is extracted from fileName; this retains case
// and duplicate suffixes, e.g. Report.PDF (1) -> Report_DATE.PDF (1).
const originalExtension = '(extension = "" ? "" : substr(fileName, #baseName))';
const alreadyDated = String.raw`matches(normalizedBaseName, ".*_[0-9]{4}-[0-9]{2}-[0-9]{2}$") != null`;
const alreadyPrefixed = String.raw`matches(normalizedBaseName, "[0-9]{4}-[0-9]{2}-[0-9]{2}_.*") != null`;
setExpr(naming,'value',
  `sortMode = 0 ? fileName : (${alreadyDated}) || (${alreadyPrefixed}) ? ` +
  `normalizedBaseName ++ ${originalExtension} : sortMode = 1 ? ` +
  `normalizedBaseName ++ "_" ++ dateText ++ ${originalExtension} : ` +
  `dateText ++ "_" ++ normalizedBaseName ++ ${originalExtension}`);

// D. Additional useful file type categories seen in real Android downloads.
const category = one(1012,b=>r(b.raw.variable)==='category','extension classifier');
const current = r(category.raw.value);
const anchor = 'extension = "" ? "No Extension"';
if (!current.includes(anchor)) throw new Error('Cannot locate the unknown-extension classification anchor.');
const supplemental: Array<[string,string]> = [
  ['Automation', 'flo|floz|tasker|prf'],
  ['Widgets', 'kwgt|klwp|kwch'],
  ['VPN', 'ovpn|wireguard'],
  ['Certificates', 'crt|cer|pem|p12|pfx|der|key'],
  ['Audio Presets', 'peq-settings|preset|peace'],
  ['Backups', '1dmbak|poweramp-backup|backup|bak|ab|tib|bkf']
];
const supplementalExpression = supplemental.map(([folder, regex]) =>
  `matches(extension, "^(${regex})$") != null ? ${JSON.stringify(folder)} : `
).join('');
setExpr(category,'value',current.replace(anchor,supplementalExpression+anchor));

// E. Add the selected folder name to the NEW journal ID while retaining the
// timestamp FIRST, so descending lexical sorting remains newest-first.
// Old journals (including UUID names and the timestamp+UUID format) remain
// unchanged. ASCII-safe source label, max 36 chars, UUID avoids collisions.
const session = one(1012,b=>r(b.raw.variable)==='sessionId','history journal ID');
const oldSession = r(session.raw.value);
if (!oldSession.includes('dateFormat(Now,') || !oldSession.includes('uuid4()')) {
  throw new Error(`Unexpected history ID expression: ${oldSession}`);
}
const folderName = String.raw`substr(replaceAll(split(replaceAll(sourceFolder, "/+$", ""), "/")[-1], "[^A-Za-z0-9._-]", "_"), 0, 36)`;
const sessionIdExpr = `"session_" ++ dateFormat(Now, "yyyy-MM-dd_HH-mm-ss") ++ "_" ++ ${folderName} ++ "_" ++ substr(uuid4(), 0, 8)`;
setExpr(session,'value',sessionIdExpr);

// F. Show source names in BOTH history menus. Keep the path arrays untouched
// so selectedIndices still addresses the correct journal during Undo.
const labelTargets: Array<[string,string]> = [
  ['undoHistoryLabels','undoHistoryEntry'],
  ['historyDisplayLabels','historyDisplayEntry']
];
for (const [array, entry] of labelTargets) {
  const append = one(1009,b=>r(b.raw.varArray)===array,`${array} menu label builder`);
  const file = `split(${entry}, "/")[-1]`;
  const timestamp = `substr(${file}, 8, 10) ++ " " ++ replaceAll(substr(${file}, 19, 8), "-", ":")`;
  const isTimestamp = `substr(${file}, 0, 8) = "session_" && substr(${file}, 18, 1) = "_" && substr(${file}, 27, 1) = "_"`;
  const source = `substr(${file}, 28, #(${file}) - 43)`;
  const value =
    `(${isTimestamp}) && #(${file}) > 43 ? ` +
    `(${timestamp}) ++ "  |  " ++ ${source} : ` +
    `(${isTimestamp}) ? (${timestamp}) ++ "  |  previous format" : ` +
    `"Legacy  |  " ++ substr(${file}, 0, 8)`;
  setExpr(append,'value',value);
}

// Verify the normal plan/commit/journal and Undo blocks were retained. No
// blocks of these types are removed and no file-move connections are changed.
const originalMoves = model.blocks.filter(b=>b.typeId===1067).length;
if (originalMoves < 2) throw new Error('Expected both Sort and Undo File move blocks.');
assertSafe('before export',model);
const updated = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(updated));
if (reloaded.version!==115 || reloaded.blocks.length!==oldBlocks+1 ||
    reloaded.connections.length!==oldConnections+1) {
  throw new Error(`Reload changed block/link counts: ${reloaded.blocks.length}/${reloaded.connections.length}; expected ${oldBlocks+1}/${oldConnections+1}.`);
}
assertSafe('after reload',reloaded);
const rAssign = (variable:string)=>oneReload(1012,b=>r(b.raw.variable)===variable,variable);
function oneReload(type:number,pred:(b:Block)=>boolean,label:string):Block {
  const found = reloaded.blocks.filter(b=>b.typeId===type && pred(b));
  if (found.length!==1) throw new Error(`After reload: ${label}: ${found.length} matches`);
  return found[0];
}
if (!r(rAssign('sessionId').raw.value).includes('sourceFolder') ||
    !r(rAssign('normalizedBaseName').raw.value).includes('replaceAll(') ||
    r(oneReload(1064,b=>r(b.raw.varFiles)==='directoryPaths','exclusion scan').raw.recursive)!=='0') {
  throw new Error('One or more key patches did not survive serialization.');
}
if (reloaded.blocks.filter(b=>b.typeId===1067).length !== originalMoves) {
  throw new Error('A File move block changed unexpectedly.');
}
// Create ONLY after all checks, never overwrite existing test builds.
writeFileSync(output,updated,{flag:'wx'});
console.log('SUCCESS:',output);
console.log(`Native Automate FLO v${reloaded.version}; ${reloaded.blocks.length} blocks; ${reloaded.connections.length} connections; 0 lint findings.`);
console.log('New history: session_YYYY-MM-DD_HH-mm-ss_<SourceFolder>_<8hex>.jsonl');
console.log('Undo / History labels: YYYY-MM-DD HH:mm:ss | SourceFolder; older journals retained.');
console.log('Protected old category folders, numbered extensions, idempotent date normalization and added file categories.');
console.log('Only use disposable files for first Android test. Older incorrectly dated files inside organized folders are NOT automatically rewritten.');
