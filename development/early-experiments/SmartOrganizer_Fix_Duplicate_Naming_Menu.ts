/**
 * Smart File Organizer Pro — remove duplicate filename modes in Robust v1.
 * Target: native AutomateWebBuilder v115 FLO, 127 blocks / 172 connections.
 * Supports either ROBUST-MENUS-TEST or PRIMARY-STORAGE-TEST as input.
 *
 * The former five menu entries had only three distinct behaviors:
 *   0: keep name; 1: name+date; 2: date+name; 3: name+date; 4: keep name.
 * This patch exposes only 0, 1, 2 and sets Name+date as the default.
 * It does not move or rename any files on the PC or Android device.
 *
 * Usage from AutomateWebBuilder repository root:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Fix_Duplicate_Naming_Menu.ts "C:\path\current.flo"
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname, join, basename } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  throw new Error('Supply a valid Robust v1 .flo file as the first argument.');
}
const input = resolve(supplied);
const output = join(dirname(input), basename(input, '.flo') + '-NAMING-MENU-FIX.flo');
if (existsSync(output)) throw new Error('Refusing to overwrite existing output: ' + output);

const source = Buffer.from(readFileSync(input));
const flow = toModel(new Uint8Array(source));
if (flow.version !== 115 || flow.blocks.length !== 127 || flow.connections.length !== 172) {
  throw new Error(`Expected v115 / 127 blocks / 172 connections; got v${flow.version} / ${flow.blocks.length} blocks / ${flow.connections.length} connections.`);
}
if (!source.equals(Buffer.from(fromModel(flow)))) {
  throw new Error('Original input failed byte-for-byte round trip; no file was written.');
}
const view = (value: unknown): string => value == null ? '' : renderExpression(value as never);
function findOne(typeId: number, condition: (block: Block) => boolean, role: string): Block {
  const found = flow.blocks.filter(block => block.typeId === typeId && condition(block));
  if (found.length !== 1) throw new Error(`${role}: expected 1 match; found ${found.length}.`);
  return found[0];
}
function setExpr(block: Block, key: string, sourceExpression: string) {
  if (fieldKind(block.typeId, key) !== 'expression') {
    throw new Error(`Unexpected field kind for block ${block.id}.${key}.`);
  }
  block.raw[key] = parseExpression(sourceExpression);
}

// Identify by content rather than block ID because the editor renumbers blocks.
const naming = findOne(1052, block =>
  view(block.raw.title).includes('Filename style') &&
  view(block.raw.choiceTitles).includes('Keep original name (mode 5)'),
  'five-choice naming menu');
const newFileName = findOne(1012, block => view(block.raw.variable) === 'newFileName',
  'filename composition');
const preview = findOne(1053, block => view(block.raw.title).includes('Confirm file moves'),
  'sorting preview');

const existingChoices = view(naming.raw.choiceTitles);
if (!existingChoices.includes('Name + date (default)')) {
  throw new Error('Naming choices differ from expected Robust v1; refusing to patch blindly.');
}

// Three unique, actual behaviors. Their indexes match the existing selectedModes[0].
setExpr(naming, 'title', JSON.stringify('ORGANIZE  |  Filename style'));
setExpr(naming, 'choiceTitles', JSON.stringify([
  'Keep original filename',
  'Name + date  (recommended)',
  'Date + name'
]));
setExpr(naming, 'choiceDescriptions', JSON.stringify([
  'Report.pdf  ->  Report.pdf',
  'Report.pdf  ->  Report_2026-12-13.pdf',
  'Report.pdf  ->  2026-12-13_Report.pdf'
]));
setExpr(naming, 'preselected', '[1]');
setExpr(naming, 'multiselect', '0');
setExpr(naming, 'sort', '0');

// Simplify the filename expression to exactly the three reachable modes.
// Always keep the original basename and extension. Avoid appending a date twice.
setExpr(newFileName, 'value', String.raw`sortMode = 0 ? fileName : matches(baseName, ".*_[0-9]{4}-[0-9]{2}-[0-9]{2}$") != null ? fileName : sortMode = 1 ? baseName ++ "_" ++ dateText ++ (extension = "" ? "" : "." ++ extension) : dateText ++ "_" ++ baseName ++ (extension = "" ? "" : "." ++ extension)`);

// Update the preview to show exactly the three available choices.
setExpr(preview, 'message', String.raw`"SOURCE: " ++ sourceFolder ++ "\n\nPlanned moves: " ++ plannedCount ++ "\nSkipped: " ++ skippedCount ++ "\nNaming: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++ "\n\nSorted category folders are protected. Filename collisions go to Duplicates/<Category>. No overwrite is intended.\n\nMove these files now?"`);

const structural = validateModel(flow);
if (structural.length) throw new Error('Structural validation failed:\n' + structural.join('\n'));
const findings = lintFlow(flow);
const errors = findings.filter(issue => issue.severity === 'error');
if (errors.length) throw new Error('Lint errors:\n' + formatFindings(errors));
const encoded = Buffer.from(fromModel(flow));
const reloaded = toModel(new Uint8Array(encoded));
if (reloaded.blocks.length !== 127 || reloaded.connections.length !== 172) {
  throw new Error(`Unexpected block/connection counts after reload: ${reloaded.blocks.length}/${reloaded.connections.length}`);
}
const secondPass = validateModel(reloaded);
if (secondPass.length) throw new Error('Reload validation failed:\n' + secondPass.join('\n'));

// The flow can be renumbered when serialized. Check the reloaded choice list by content.
const reloadedChoiceMenus = reloaded.blocks.filter(b => b.typeId === 1052 &&
  view(b.raw.choiceTitles).includes('Name + date  (recommended)'));
if (reloadedChoiceMenus.length !== 1 ||
    view(reloadedChoiceMenus[0].raw.choiceTitles).includes('Keep original name (mode 5)')) {
  throw new Error('Reloaded menu content is incorrect.');
}
writeFileSync(output, encoded);
console.log('SUCCESS:', output);
console.log('Native FLO v115; blocks:', reloaded.blocks.length, '; connections:', reloaded.connections.length);
console.log('Filename choices: 1 Keep original | 2 Name + Date (default) | 3 Date + Name');
console.log('Lint findings:', findings.length, '(errors:', errors.length, ')');
console.log('Original flow was not changed. Test with disposable files first.');
