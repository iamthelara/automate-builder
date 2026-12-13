/**
 * SmartOrganizer v3.6.10 — SHA-256 output validation fix (TEST).
 *
 * Input: the native v3.6.9 .flo, 477 blocks and 657 connections.
 * Output: SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo
 *
 * The Android sha256sum command has exit 0 and a valid 64-digit hex hash.
 * The v3.6.9 validator also required a very specific two-space separator.
 * Some sha256sum implementations/outputs do not satisfy that assumption.
 *
 * This build validates the ONLY part used as the digest:
 *   - command exit 0,
 *   - at least 64 output characters,
 *   - first 64 characters contain *only* ASCII hexadecimal digits.
 *
 * It does not use matches() or assume whitespace formatting.
 * The pre-move rehash must also match the saved digest exactly.
 *
 * No blocks or edges are added or deleted. No Android files are modified
 * by this Windows builder. The original .flo is never overwritten.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, type Block } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const OUTPUT = 'SmartOrganizer-v3_6_10-SHA256-OUTPUT-FIX-TEST.flo';
function stop(msg: string): never {
  throw new Error('STOP: ' + msg + '\nOriginal FLO was not modified.');
}
const arg = process.argv[2];
if (!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg)) {
  stop('Pass your native v3.6.9 .flo as the first argument.');
}
const input = resolve(arg);
const output = join(dirname(input), OUTPUT);
if (input.toLowerCase() === output.toLowerCase() || existsSync(output)) {
  stop('Refusing to overwrite: ' + output);
}
const inputBytes = Buffer.from(readFileSync(input));
const baseline = toModel(new Uint8Array(inputBytes));
if (
  baseline.version !== 115 ||
  baseline.blocks.length !== 477 ||
  baseline.connections.length !== 657
) {
  stop('Wrong input: expected native Automate v115, 477 blocks and 657 connections.');
}
if (!inputBytes.equals(Buffer.from(fromModel(baseline)))) {
  stop('Input does not round-trip byte-for-byte through this AutomateWebBuilder checkout.');
}

function check(stage: string, m: typeof baseline): void {
  if (
    m.version !== baseline.version ||
    m.blocks.length !== baseline.blocks.length ||
    m.connections.length !== baseline.connections.length
  ) stop(stage + ': flow structure changed.');
  const invalid = validateModel(m);
  const lint = lintFlow(m);
  if (invalid.length || lint.length) {
    stop(stage + ': native validation/lint failed:\n' +
      invalid.join('\n') + '\n' + formatFindings(lint));
  }
  console.log(`${stage}: ${m.blocks.length} blocks, ${m.connections.length} connections, 0 lint findings.`);
}
check('Input', baseline);
const model = toModel(new Uint8Array(inputBytes));
const byId = new Map(model.blocks.map(b => [b.id, b]));
const view = (n: unknown) => n == null ? '' : renderExpression(n as never);

type Target = {id:string; before:string; after:string; field:'expression'|'value'};

// replaceAll regex [0-9a-fA-F] has no literal braces, escaped punctuation,
// or assumptions about the spaces or filename after the digest.
// It removes all hex characters; a valid 64-hex digest leaves zero characters.
const digestOK = (stdout:string, exit:string) =>
  `${exit} = 0 && #${stdout} >= 64 && ` +
  `#replaceAll(substr(${stdout}, 0, 64), "[0-9a-fA-F]", "") = 0`;

const targets:Target[] = [
  {
    id:'300', field:'expression',
    before:'dupHashExit = 0 && #dupHashOut >= 66 && substr(dupHashOut, 64, 2) = "  " && matches(substr(dupHashOut, 0, 64), "[0-9a-fA-F]+") != null',
    after:digestOK('dupHashOut','dupHashExit')
  },
  {
    id:'330', field:'expression',
    before:'dupMoveHashExit = 0 && #dupMoveHashOut >= 66 && substr(dupMoveHashOut, 64, 2) = "  " && matches(substr(dupMoveHashOut, 0, 64), "[0-9a-fA-F]+") != null && lowerCase(substr(dupMoveHashOut, 0, 64)) = dupCandidateHashes[dupFileIndex]',
    after: digestOK('dupMoveHashOut','dupMoveHashExit') +
      ' && lowerCase(substr(dupMoveHashOut, 0, 64)) = dupCandidateHashes[dupFileIndex]'
  },
  {
    id:'477', field:'value',
    before:'dupHashDiagnostics ++ "\\n\\nAttempt " ++ (dupHashFailures + 1) ++ "\\nFILE: " ++ dupCurrent ++ "\\nEXIT: " ++ dupHashExit ++ "\\nSTDERR: " ++ substr("" ++ dupHashErr, 0, 240) ++ "\\nSTDOUT: " ++ substr("" ++ dupHashOut, 0, 120)',
    after:'dupHashDiagnostics ++ "\\n\\nAttempt " ++ (dupHashFailures + 1) ++ "\\nFILE: " ++ dupCurrent ++ "\\nEXIT: " ++ dupHashExit ++ "\\nSTDERR: " ++ substr("" ++ dupHashErr, 0, 240) ++ "\\nSTDOUT: " ++ substr("" ++ dupHashOut, 0, 120) ++ "\\nOUT-LENGTH: " ++ #dupHashOut ++ "\\nNONHEX-FIRST64: " ++ replaceAll(substr(dupHashOut, 0, 64), "[0-9a-fA-F]", "") ++ "\\nAFTER-FIRST64: [" ++ substr(dupHashOut, 64, 6) ++ "]"'
  }
];

for (const t of targets) {
  const b: Block | undefined = byId.get(t.id);
  if (!b || (t.id === '477' ? b.typeId !== 1012 : b.typeId !== 1058)) {
    stop(`Unexpected block #${t.id}; use your v3.6.9 input only.`);
  }
  if (fieldKind(b.typeId, t.field) !== 'expression') {
    stop(`#${t.id}.${t.field} schema changed unexpectedly.`);
  }
  const before = view(b.raw[t.field]);
  if (before !== t.before) {
    stop(`#${t.id} has an unexpected existing expression:\n${before}`);
  }
  b.raw[t.field] = parseExpression(t.after);
  console.log(`#${t.id}: updated ${t.field}`);
}

function verifyEdits(stage: string, m: typeof model): void {
  check(stage, m);
  const by = new Map(m.blocks.map(b => [b.id, b]));
  for (const t of targets) {
    const b = by.get(t.id);
    if (!b || view(b.raw[t.field]) !== t.after) {
      stop(`${stage}: #${t.id} did not retain the new expression.`);
    }
  }
  // Revert the three modifications in an in-memory copy. Its exact
  // exported bytes must match the ORIGINAL native input, proving that
  // nothing else in the native flow changed.
  const undone = toModel(new Uint8Array(Buffer.from(fromModel(m))));
  const undoMap = new Map(undone.blocks.map(b => [b.id,b]));
  const initial = new Map(baseline.blocks.map(b=>[b.id,b]));
  for (const t of targets) {
    const b=undoMap.get(t.id), old=initial.get(t.id);
    if (!b || !old) stop('Reversion missing block #'+t.id);
    b.raw[t.field] = old.raw[t.field];
  }
  if (!inputBytes.equals(Buffer.from(fromModel(undone)))) {
    stop(`${stage}: strict reversible-byte preservation proof failed.`);
  }
}
verifyEdits('Patched', model);
const exported = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(exported));
verifyEdits('Export/reimport', reloaded);
if (!exported.equals(Buffer.from(fromModel(reloaded)))) {
  stop('New output does not round-trip byte-for-byte.');
}
writeFileSync(output, exported, {flag:'wx'});
console.log('\nSUCCESS: ' + output);
console.log('All 477 blocks and 657 edges preserved. Updated #300, #330, #477 only.');
console.log('ANDROID TEST: scan identical disposable copies, CANCEL all move prompts.');
