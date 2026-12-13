/**
 * Smart File Organizer Pro — exclude only immediate child directories.
 *
 * Purpose:
 *  - When the user picks /storage/emulated/0/Download, the exclusion picker
 *    offers Download/1DM, Download/Pictures, etc., NOT nested 1DM/Photos,
 *    1DM/Videos, etc.
 *  - Selecting Download/1DM still excludes all files inside that folder,
 *    including nested descendants, using the EXISTING exclusion check.
 *  - Sorting recursion (the actual file scan) is not changed.
 *  - Keeps all blocks, edges, History, Undo and prior naming fixes intact.
 *
 * Usage from AutomateWebBuilder root:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Exclude_Immediate_Folders.ts "C:\path\latest.flo"
 *
 * Output: SmartOrganizer-Exclude-Immediate-Folders-TEST.flo in input's folder.
 * Never overwrites existing files.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const sourceArg = process.argv[2];
if (!sourceArg || !sourceArg.toLowerCase().endsWith('.flo') || !existsSync(sourceArg)) {
  throw new Error('Pass the EXISTING .flo file as an argument. No files changed.');
}
const sourcePath = resolve(sourceArg);
const outputPath = join(dirname(sourcePath), 'SmartOrganizer-Exclude-Immediate-Folders-TEST.flo');
if (sourcePath.toLowerCase() === outputPath.toLowerCase() || existsSync(outputPath)) {
  throw new Error('Refusing to overwrite: ' + outputPath);
}

const original = Buffer.from(readFileSync(sourcePath));
const model = toModel(new Uint8Array(original));
const oldBlockCount = model.blocks.length;
const oldConnectionCount = model.connections.length;
if (model.version !== 115 || oldBlockCount < 100) {
  throw new Error(`Unexpected flow: v${model.version} / ${oldBlockCount} blocks. Use the current organizer FLO.`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Input fails byte-exact native FLO round-trip; no output created.');
}
const readable = (value: unknown): string => value == null ? '' : renderExpression(value as never);
function findOne(typeId: number, predicate: (block: Block) => boolean, label: string): Block {
  const found = model.blocks.filter(b => b.typeId === typeId && predicate(b));
  if (found.length !== 1) {
    throw new Error(`${label}: expected one block, found ${found.length}. No output created.`);
  }
  return found[0];
}
function setExpression(block: Block, field: string, value: string): void {
  if (fieldKind(block.typeId, field) !== 'expression') {
    throw new Error(`Unexpected type for #${block.id}.${field}. No output created.`);
  }
  block.raw[field] = parseExpression(value);
}

// This is the list for the CHECKBOX EXCLUSION PICKER only.
// The separate list with varFiles=allFiles must remain recursiveMode.
const immediateFolderList = findOne(
  1064,
  b => readable(b.raw.varFiles) === 'directoryPaths' &&
       readable(b.raw.path) === 'sourceFolder',
  'Exclusion-directory File list',
);
if (readable(immediateFolderList.raw.types) !== '2') {
  throw new Error('Expected the exclusion list to contain directories (types=2).');
}
if (readable(immediateFolderList.raw.recursive) !== '1') {
  throw new Error(`Expected exclusion-list recursive=1; got ${readable(immediateFolderList.raw.recursive)}. Perhaps already patched.`);
}
setExpression(immediateFolderList, 'recursive', '0');

const exclusionChoice = findOne(
  1052,
  b => readable(b.raw.varSelectedIndices) === 'excludedIndices' &&
       readable(b.raw.choiceTitles) === 'directoryPaths',
  'Exclude-folders dialog',
);
setExpression(exclusionChoice, 'title', '"Exclude immediate subfolders"');
// Duplicating the full path in both the title and description made the Android
// list unnecessarily tall. The descriptions are optional in Dialog choice.
if (readable(exclusionChoice.raw.choiceDescriptions) === 'directoryPaths') {
  delete exclusionChoice.raw.choiceDescriptions;
}

const exclusionPrompt = model.blocks.filter(b =>
  b.typeId === 1053 && readable(b.raw.title).includes('Exclude Folders?')
);
if (exclusionPrompt.length === 1) {
  setExpression(exclusionPrompt[0], 'message',
    '"Select folders directly inside the chosen source. Selecting one excludes all its nested folders and files."');
}

// Protect against accidentally changing the actual file-scan recursion or the
// selected-index -> full-path mapping that supplies the recursive exclusion rule.
const fileScan = findOne(1064, b => readable(b.raw.varFiles) === 'allFiles', 'Actual file scan');
if (readable(fileScan.raw.recursive) !== 'recursiveMode') {
  throw new Error('Actual file scan recursion has an unexpected expression. No output created.');
}
const selectedPathAssignment = findOne(1012, b =>
  readable(b.raw.variable) === 'excludedFolders', 'Excluded-folder assignment');
if (readable(selectedPathAssignment.raw.value) !== 'sift(directoryPaths, excludedIndices)') {
  throw new Error('Selected folder index mapping differs from the expected implementation.');
}
const descendantCheck = model.blocks.filter(b =>
  b.typeId === 1058 && readable(b.raw.expression).includes('excludedPath ++ "/"')
);
if (descendantCheck.length !== 1) {
  throw new Error('Expected one descendant-exclusion expression; refusing to alter an unfamiliar flow.');
}

function verify(phase: string, candidate: typeof model): void {
  if (candidate.version !== 115 || candidate.blocks.length !== oldBlockCount ||
      candidate.connections.length !== oldConnectionCount) {
    throw new Error(`${phase}: changed flow size or connections unexpectedly.`);
  }
  const modelIssues = validateModel(candidate);
  if (modelIssues.length) throw new Error(`${phase}: model invalid:\n` + modelIssues.join('\n'));
  const findings = lintFlow(candidate);
  if (findings.length) throw new Error(`${phase}: lint warnings/errors:\n` + formatFindings(findings));
}
verify('After editing', model);
const bytes = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(bytes));
verify('After native export/reload', reloaded);
const listAgain = reloaded.blocks.find(b => b.id === immediateFolderList.id);
const fileScanAgain = reloaded.blocks.find(b => b.id === fileScan.id);
if (!listAgain || readable(listAgain.raw.recursive) !== '0' ||
    !fileScanAgain || readable(fileScanAgain.raw.recursive) !== 'recursiveMode') {
  throw new Error('Folder-recursion edit did not survive native export. No output created.');
}
writeFileSync(outputPath, bytes, { flag: 'wx' });
console.log('SUCCESS:', outputPath);
console.log(`Format v115, ${oldBlockCount} blocks, ${oldConnectionCount} connections, 0 lint findings.`);
console.log(`Exclusion list #${immediateFolderList.id}: recursive 1 -> 0 (immediate children only).`);
console.log(`Actual sorting scan #${fileScan.id}: recursiveMode UNCHANGED.`);
console.log('Choosing 1DM excludes its descendants; no sorting/Undo/move logic changed.');
