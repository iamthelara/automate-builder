/**
 * SmartOrganizer v3.6.8 — diagnose duplicate-scan SHA-256 failures.
 *
 * Input: SmartOrganizer-v3_6_7-DUPLICATE-KEY-FIX-TEST.flo
 * Output: SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo
 *
 * Keeps the original hashing command, scanner, protections, and move/undo
 * logic intact. Adds a small, bounded diagnostic log showing PATH, EXIT,
 * STDERR and STDOUT for up to THREE hash failures in option 06.
 *
 * NO Android file operations occur during this patch. Source .flo is
 * never overwritten. Do not move any phone files until the cause is found.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  toModel, fromModel, createBlock, connect, validateModel,
  type Block
} from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const fileArg = process.argv[2];
const outputName = 'SmartOrganizer-v3_6_8-SHA256-DIAGNOSTICS-TEST.flo';
function stop(message: string): never {
  throw new Error('STOP: ' + message + '\nInput .flo was not modified.');
}
if (!fileArg || !existsSync(fileArg) || !fileArg.toLowerCase().endsWith('.flo')) {
  stop('Supply the existing v3.6.7 .flo file as the first argument.');
}
const inputPath = resolve(fileArg);
const outputPath = join(dirname(inputPath), outputName);
if (inputPath.toLowerCase() === outputPath.toLowerCase() || existsSync(outputPath)) {
  stop('Refusing to overwrite: ' + outputPath);
}
const source = Buffer.from(readFileSync(inputPath));
const model = toModel(new Uint8Array(source));
const originalBlocks = model.blocks.length;
const originalEdges = model.connections.length;
const supported = new Set(['418/571', '472/649', '420/575', '474/653']);
if (model.version !== 115 || !supported.has(`${originalBlocks}/${originalEdges}`)) {
  stop(`Expected v3.6.7 native v115, found v${model.version} ${originalBlocks}/${originalEdges}.`);
}
if (!source.equals(Buffer.from(fromModel(model)))) {
  stop('Original .flo cannot be exported byte-exact by this builder.');
}

function verify(stage: string, m: typeof model) {
  const issues = validateModel(m);
  const lint = lintFlow(m);
  if (issues.length || lint.length) {
    stop(`${stage}: ${issues.length} model problems, ${lint.length} lint findings.\n` +
      issues.join('\n') + '\n' + formatFindings(lint));
  }
}
verify('Input', model);
const byId = (id: string, type: number): Block => {
  const b = model.blocks.find(b => b.id === id);
  if (!b || b.typeId !== type) stop(`Expected block #${id} type ${type}, got ${b?.typeId ?? 'missing'}.`);
  return b;
};
const view = (v: unknown) => v == null ? '' : renderExpression(v as never);
const edgeTo = (id: string, port: string) => model.connections.find(c => c.from === id && c.port === port)?.to;
function assertEdge(id: string, port: string, expected: string) {
  const actual = edgeTo(id, port);
  if (actual !== expected) stop(`Unexpected #${id}.${port}: expected #${expected}, got #${actual}.`);
}
function setExpr(b: Block, key: string, value: string) {
  if (fieldKind(b.typeId, key) !== 'expression') stop(`Field #${b.id}.${key} is not an expression.`);
  b.raw[key] = parseExpression(value);
}
function add(type: number, x: number, y: number, expressions: Record<string,string>, outputs: Record<string,string> = {}): Block {
  const b = createBlock(model, type, x, y);
  for (const [key, val] of Object.entries(expressions)) setExpr(b, key, val);
  for (const [key, val] of Object.entries(outputs)) {
    if (fieldKind(type, key) !== 'variable') stop(`Field #${b.id}.${key} is not a variable.`);
    b.raw[key] = variableRef(val);
  }
  return b;
}

// Ensure patch is applied to the expected state, not an arbitrary .flo.
byId('280', 1012);  // initialize failure count
const shell = byId('299', 1159);
const validateHash = byId('300', 1058);
const failedCount = byId('301', 1012);
const complete = byId('317', 1335);
const review = byId('316', 1053);
byId('294', 1055); byId('298', 1058); byId('303', 1058);
if (!view(shell.raw.command).includes('sha256sum') ||
    !view(validateHash.raw.expression).includes('dupHashExit') ||
    view(failedCount.raw.variable) !== 'dupHashFailures' ||
    !view(byId('298',1058).raw.expression).includes('"k"') ||
    !view(byId('303',1058).raw.expression).includes('"k"')) {
  stop('Hashing sequence or v3.6.7 key lookup fix is not as expected.');
}
assertEdge('280', 'onComplete', '281');
assertEdge('299', 'onComplete', '300');
assertEdge('300', 'onNegative', '301');
assertEdge('301', 'onComplete', '295');

const oldCompleteExpr = view(complete.raw.message);
const oldReviewExpr = view(review.raw.message);
if (!oldCompleteExpr.includes('dupHashFailures') || !oldReviewExpr.includes('dupHashFailures')) {
  stop('Unexpected final dialog expressions.');
}

// Logging state reset once per 06 run.
const resetDebug = add(1012, 702, 302, {value:'""'}, {variable:'dupHashDiagnostics'});
connect(model, '280', 'onComplete', resetDebug.id);
connect(model, resetDebug.id, 'onComplete', '281');

// Every failed SHA-256 command (including malformed outputs) lands here.
// Save the first three examples. Don't dump enormous stdout/stderr payloads.
const logLimit = add(1058, 715, 309, {expression:'dupHashFailures < 3'});
const capture = add(1012, 728, 316, {
  value: `dupHashDiagnostics ++ "\\n\\nAttempt " ++ (dupHashFailures + 1) ++ "\\nFILE: " ++ dupCurrent ++ "\\nEXIT: " ++ dupHashExit ++ "\\nSTDERR: " ++ substr("" ++ dupHashErr, 0, 240) ++ "\\nSTDOUT: " ++ substr("" ++ dupHashOut, 0, 120)`
}, {variable:'dupHashDiagnostics'});
connect(model, '300', 'onNegative', logLimit.id);
connect(model, logLimit.id, 'onPositive', capture.id);
connect(model, logLimit.id, 'onNegative', '301');
connect(model, capture.id, 'onComplete', '301');

// Show the precise reason, rather than just "Hash failures: 20".
const suffix = ' ++ (dupHashFailures > 0 ? "\\n\\nFIRST HASH ERRORS:" ++ dupHashDiagnostics : "\\nAll candidate hashes succeeded.")';
setExpr(complete, 'message', `(${oldCompleteExpr})${suffix}`);
setExpr(review, 'message', `(${oldReviewExpr})${suffix}`);

// Direct move paths are NOT touched. Also guard against silently replacing
// unanticipated input blocks, by restoring our additions and proving the
// native encoding exactly matches the original.
verify('Patched', model);
const outputBytes = Buffer.from(fromModel(model));
const reload = toModel(new Uint8Array(outputBytes));
if (reload.blocks.length !== originalBlocks + 3 || reload.connections.length !== originalEdges + 4) {
  stop('Export changed unexpected block/link counts.');
}
verify('Reload', reload);
if (!outputBytes.equals(Buffer.from(fromModel(reload)))) {
  stop('Export/reimport is not byte-exact stable.');
}
const restored = toModel(new Uint8Array(outputBytes));
restored.blocks = restored.blocks.filter(b => !new Set([resetDebug.id, logLimit.id, capture.id]).has(b.id));
restored.connections = restored.connections.filter(c =>
  c.from !== resetDebug.id && c.from !== logLimit.id && c.from !== capture.id
);
for (const originalRoute of [
  {from:'280', port:'onComplete', to:'281'},
  {from:'300', port:'onNegative', to:'301'}
]) {
  const c = restored.connections.find(c => c.from === originalRoute.from && c.port === originalRoute.port);
  if (!c) stop('Cannot restore original connection for proof.');
  c.to = originalRoute.to;
}
const original = toModel(new Uint8Array(source));
// CRITICAL: createBlock() modifies more than model.blocks. Each allocation
// increments nextId and appends the new ID to order; the native writer
// serializes BOTH fields. Restoring only blocks and links cannot recover
// byte-identical input, even when all original settings are unchanged.
// Restore the original allocator counter and top-level emission order too.
restored.nextId = original.nextId;
restored.order = [...original.order];
for (const id of ['316','317']) {
  const before = original.blocks.find(b => b.id === id);
  const after = restored.blocks.find(b => b.id === id);
  if (!before || !after) stop('Dialog missing during restoration proof.');
  after.raw.message = before.raw.message;
}
if (!source.equals(Buffer.from(fromModel(restored)))) {
  stop('Preservation proof failed: reverting diagnostics did not reproduce input exactly.');
}
writeFileSync(outputPath, outputBytes, { flag:'wx' });
console.log('SUCCESS:', outputPath);
console.log(`Native Automate v${reload.version}; ${reload.blocks.length} blocks, ${reload.connections.length} links; 0 lint findings.`);
console.log('Diagnostics record at most THREE failure examples with exit code, stderr, stdout and path.');
console.log('All old blocks/edges are preserved apart from the intended debug detours.');
console.log('On Android, use disposable files, screenshot the final dialog, and DO NOT MOVE files.');
