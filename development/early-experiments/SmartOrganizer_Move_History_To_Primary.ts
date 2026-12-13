/**
 * Smart File Organizer Pro — put History in the root of Android shared storage.
 * Input: native Robust v1 Automate .flo (v115, 127 blocks, 172 connections).
 * Output: <input-name>-PRIMARY-STORAGE-TEST.flo beside input. Never overwrites.
 * Only changes the three historyFolder variable assignments:
 *     storage("documents", "SmartOrganizer/History")
 *  -> storage("primary", "SmartOrganizer/History")
 * Does not move or delete existing Android history files.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const source = process.argv[2];
if (!source || !source.toLowerCase().endsWith('.flo') || !existsSync(source)) {
  throw new Error('Usage: tsx SmartOrganizer_Move_History_To_Primary.ts "C:\\path\\Robust-v1.flo"');
}
const input = resolve(source);
const output = join(dirname(input), basename(input, '.flo') + '-PRIMARY-STORAGE-TEST.flo');
if (existsSync(output)) throw new Error('Refusing to overwrite existing file: ' + output);

const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
if (model.version !== 115 || model.blocks.length !== 127 || model.connections.length !== 172) {
  throw new Error(`Expected Robust v1 (v115, 127 blocks, 172 connections), got v${model.version}, ${model.blocks.length} blocks, ${model.connections.length} connections. Nothing changed.`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Original flow does not round-trip byte-for-byte; refusing to edit.');
}

const render = (value: unknown) => value == null ? '' : renderExpression(value as never);
const historyAssignments = model.blocks.filter(b => b.typeId === 1012 && render(b.raw.variable) === 'historyFolder');
if (historyAssignments.length !== 3) {
  throw new Error(`Expected exactly 3 historyFolder assignments (Organize, Undo, View History), got ${historyAssignments.length}. No output created.`);
}
const oldExpr = 'storage("documents", "SmartOrganizer/History")';
const newExpr = 'storage("primary", "SmartOrganizer/History")';
for (const block of historyAssignments) {
  const previous = render(block.raw.value);
  if (previous !== oldExpr) {
    throw new Error(`Block ${block.id} has unexpected historyFolder expression: ${previous}. No changes saved.`);
  }
  block.raw.value = parseExpression(newExpr);
}

const issues = validateModel(model);
if (issues.length) throw new Error('Model validation failed:\n' + issues.join('\n'));
const findings = lintFlow(model);
const errors = findings.filter(f => f.severity === 'error');
if (errors.length) throw new Error('Lint errors:\n' + formatFindings(errors));

const bytes = Buffer.from(fromModel(model));
const reload = toModel(new Uint8Array(bytes));
if (reload.version !== 115 || reload.blocks.length !== 127 || reload.connections.length !== 172) {
  throw new Error('Save/reload changed the format, block count, or connections. No output created.');
}
const updated = reload.blocks.filter(b => b.typeId === 1012 && render(b.raw.variable) === 'historyFolder');
if (updated.length !== 3 || updated.some(b => render(b.raw.value) !== newExpr)) {
  throw new Error('Saved flow failed the location-change verification. No output created.');
}
const postIssues = validateModel(reload);
if (postIssues.length) throw new Error('Reload validation failed:\n' + postIssues.join('\n'));
const postLint = lintFlow(reload);
const postErrors = postLint.filter(f => f.severity === 'error');
if (postErrors.length) throw new Error('Reload lint errors:\n' + formatFindings(postErrors));

writeFileSync(output, bytes, { flag: 'wx' });
console.log('SUCCESS:', output);
console.log(`Format v${reload.version}; ${reload.blocks.length} blocks; ${reload.connections.length} connections`);
console.log('Updated historyFolder assignments (3):', updated.map(b => '#' + b.id).join(', '));
console.log('New journal folder: /storage/emulated/0/SmartOrganizer/History (typical Android primary storage)');
console.log('Remaining lint findings:', postLint.length);
console.log('IMPORTANT: Existing journals in Documents/SmartOrganizer/History are NOT migrated by this patch.');
