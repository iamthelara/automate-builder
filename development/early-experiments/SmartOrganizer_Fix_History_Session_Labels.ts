/**
 * Smart File Organizer Pro — fix date/time labels on native Automate session menus.
 *
 * Input : SmartOrganizer-History-DateTime-TEST.flo (v115 / 135 blocks / 182 connections)
 * Output: SmartOrganizer-History-DateTime-LABELS-FIX.flo next to the input.
 *
 * Fixes: a new session_YYYY-MM-DD_HH-mm-ss_XXXXXXXX.jsonl was wrongly shown as
 *        "Older session | session_" because the earlier regex did not match.
 *        This patch uses fixed-position substrings instead of regex matching.
 *
 * Does NOT change journal paths, sorting, menu order, undo logic or any files on the phone.
 * Refuses to overwrite an existing output or to alter unexpected flows.
 *
 * Usage (from the AutomateWebBuilder repository root):
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Fix_History_Session_Labels.ts "C:\path\SmartOrganizer-History-DateTime-TEST.flo"
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  throw new Error('Supply your existing SmartOrganizer-History-DateTime-TEST.flo as the first argument.');
}
const input = resolve(supplied);
const output = join(dirname(input), 'SmartOrganizer-History-DateTime-LABELS-FIX.flo');
if (existsSync(output)) throw new Error('Refusing to overwrite existing output: ' + output);

const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
const expectedBlocks = 135;
const expectedConnections = 182;
if (model.version !== 115 || model.blocks.length !== expectedBlocks || model.connections.length !== expectedConnections) {
  throw new Error(`Expected native v115 / 135 blocks / 182 connections, found v${model.version} / ${model.blocks.length} / ${model.connections.length}.`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Input does not pass byte-for-byte native round-trip. Nothing changed.');
}
const view = (node: unknown): string => node == null ? '' : renderExpression(node as never);

// A new filename has exactly this structure:
//   session_2026-12-13_11-45-32_a1b2c3d4.jsonl
//           ^ date begins at 8
//                      ^ time begins at 19
// No regex or backslash escaping is needed to extract it.
function makeLabelExpr(pathVariable: string): string {
  const name = `split(${pathVariable}, "/")[-1]`;
  const isTimestamped =
    `substr(${name}, 0, 8) = "session_" && ` +
    `substr(${name}, 18, 1) = "_" && ` +
    `substr(${name}, 27, 1) = "_"`;
  const readableTime = `replaceAll(substr(${name}, 19, 8), "-", ":")`;
  return `${isTimestamped} ? ` +
    `substr(${name}, 8, 10) ++ "  " ++ ${readableTime} : ` +
    `"Legacy journal  |  " ++ substr(${name}, 0, 8)`;
}

const targets: Array<{labelsVar: string; pathVar: string; title: string}> = [
  { labelsVar: 'undoHistoryLabels', pathVar: 'undoHistoryEntry', title: 'Undo' },
  { labelsVar: 'historyDisplayLabels', pathVar: 'historyDisplayEntry', title: 'View History' },
];
for (const target of targets) {
  const candidates = model.blocks.filter((block: Block) =>
    block.typeId === 1009 && view(block.raw.varArray) === target.labelsVar);
  if (candidates.length !== 1) {
    throw new Error(`${target.title}: expected one Array add for ${target.labelsVar}, found ${candidates.length}.`);
  }
  const block = candidates[0];
  if (fieldKind(block.typeId, 'value') !== 'expression') {
    throw new Error(`Block ${block.id}.value is not an expression.`);
  }
  const currentExpr = view(block.raw.value);
  if (!currentExpr.includes('Older session') || !currentExpr.includes('session_')) {
    throw new Error(`${target.title}: unexpected prior label expression; refusing to patch blindly: ${currentExpr}`);
  }
  const nextExpr = makeLabelExpr(target.pathVar);
  block.raw.value = parseExpression(nextExpr);
  console.log(`${target.title}: replaced regex-dependent label with date/time substring extraction.`);
}

// Check the journal naming expression and all three storage locations remain untouched.
const sessionIdBlocks = model.blocks.filter((block: Block) =>
  block.typeId === 1012 && view(block.raw.variable) === 'sessionId');
if (sessionIdBlocks.length !== 1 ||
    !view(sessionIdBlocks[0].raw.value).includes('dateFormat(Now,')) {
  throw new Error('Timestamped session naming was not found; no file exported.');
}
const historyPathBlocks = model.blocks.filter((block: Block) =>
  block.typeId === 1012 && view(block.raw.variable) === 'historyFolder');
if (historyPathBlocks.length !== 3 || historyPathBlocks.some(block =>
    view(block.raw.value) !== 'storage("primary", "SmartOrganizer/History")')) {
  throw new Error('Expected the 3 primary-storage history paths to be preserved.');
}

function assertValid(flow: typeof model, stage: string) {
  const problems = validateModel(flow);
  if (problems.length) throw new Error(`${stage}: invalid model:\n` + problems.join('\n'));
  const findings = lintFlow(flow);
  if (findings.length) throw new Error(`${stage}: lint findings:\n` + formatFindings(findings));
}
assertValid(model, 'Before saving');
const bytes = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(bytes));
if (reloaded.version !== 115 || reloaded.blocks.length !== expectedBlocks ||
    reloaded.connections.length !== expectedConnections) {
  throw new Error(`Reload mismatch: v${reloaded.version}, ${reloaded.blocks.length} blocks / ${reloaded.connections.length} connections.`);
}
assertValid(reloaded, 'After reloading');
for (const target of targets) {
  const restored = reloaded.blocks.filter((block: Block) =>
    block.typeId === 1009 && view(block.raw.varArray) === target.labelsVar);
  if (restored.length !== 1 ||
      !view(restored[0].raw.value).includes('replaceAll(substr(') ||
      !view(restored[0].raw.value).includes('Legacy journal')) {
    throw new Error(`${target.title}: repaired expression was lost in the native round-trip.`);
  }
}
writeFileSync(output, bytes, { flag: 'wx' });
console.log('SUCCESS:', output);
console.log('Native FLO v115; 135 blocks; 182 connections; 0 lint findings.');
console.log('New journals appear as YYYY-MM-DD  HH:MM:SS. Existing UUID files remain marked Legacy journal.');
console.log('No journal files were renamed or deleted. Test menu display before using Undo.');
