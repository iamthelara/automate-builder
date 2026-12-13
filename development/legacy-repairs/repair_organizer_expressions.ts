/**
 * Smart File Organizer Pro — repair JSON-imported expression text in native .flo.
 * Run from the AutomateWebBuilder repository root:
 *   .\node_modules\.bin\tsx.cmd .\repair_organizer_expressions.ts "C:\path\Smart-Organizer-Pro-FULL-DEBUG-VARIABLES-FIXED.flo"
 *
 * Only edits block argument nodes whose schema explicitly says 'expression'.
 * Refuses to overwrite any file. Does not execute Automate or move Android files.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname, basename } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { renderExpression } from './src/flo/expr';
import { parseExpression } from './src/flo/exprparse';

const supplied = process.argv[2];
if (!supplied || !existsSync(supplied) || !supplied.toLowerCase().endsWith('.flo')) {
  console.error('Usage: tsx repair_organizer_expressions.ts "C:\\path\\input.flo"');
  process.exit(2);
}
const input = resolve(supplied);
const output = join(dirname(input), basename(input, '.flo') + '-EXPRESSIONS-REPAIRED.flo');
if (existsSync(output)) {
  console.error('Refusing to overwrite: ' + output);
  process.exit(2);
}
const originalBytes = new Uint8Array(readFileSync(input));
const model = toModel(originalBytes);
const errors: string[] = [];
const edits: string[] = [];
let legitimateStrings = 0;
let alreadyNative = 0;
let expressionFields = 0;
const examples: string[] = [];

for (const block of model.blocks) {
  for (const field of Object.keys(block.raw)) {
    if (fieldKind(block.typeId, field) !== 'expression') continue;
    const node = block.raw[field];
    if (node == null) continue;
    expressionFields++;
    if (typeof node !== 'object' || !('_type' in node)) {
      errors.push(`#${block.id}.${field}: unexpected expression node ${String(node)}`);
      continue;
    }
    // JSON-imported source expressions were stored as string literal nodes (106).
    // Genuine expression trees already have their native node type and stay untouched.
    if (Number(node._type) !== 106) {
      alreadyNative++;
      continue;
    }
    const encoded = renderExpression(node as never);
    let source: unknown;
    try { source = JSON.parse(encoded); }
    catch (e) {
      errors.push(`#${block.id}.${field}: cannot decode string node ${encoded}: ${String(e)}`);
      continue;
    }
    if (typeof source !== 'string') {
      errors.push(`#${block.id}.${field}: decoded string was not text: ${encoded}`);
      continue;
    }
    try {
      // The actual source can itself be a quoted string literal, e.g. '"My title"',
      // or a variable, expression, list, concatenation, or function call.
      const fixed = parseExpression(source);
      if (fixed == null) throw new Error('parseExpression returned null');
      const displayed = renderExpression(fixed as never);
      if (Number((fixed as { _type?: unknown })._type) === 106) {
        legitimateStrings++;
      } else {
        edits.push(`#${block.id}.${field}: ${source.slice(0, 110)} -> ${displayed.slice(0, 110)}`);
      }
      block.raw[field] = fixed;
      if (examples.length < 24) examples.push(`#${block.id}.${field} => ${displayed.slice(0, 160)}`);
    } catch (e) {
      errors.push(`#${block.id}.${field}: cannot parse ${JSON.stringify(source)}: ${String(e)}`);
    }
  }
}

console.log(`Input: ${input}`);
console.log(`Flow version: ${model.version}; blocks: ${model.blocks.length}; connections: ${model.connections.length}`);
console.log(`Expression fields: ${expressionFields}; repaired non-string expressions: ${edits.length}; genuine strings: ${legitimateStrings}; already-native: ${alreadyNative}`);
console.log('Sample expressions:\n' + examples.join('\n'));
if (errors.length) {
  console.error(`\n${errors.length} expression conversion failures (NO FILE WRITTEN):\n${errors.join('\n')}`);
  process.exit(1);
}
const problems = validateModel(model);
if (problems.length) {
  console.error(`\n${problems.length} model validation problem(s), no file written:\n${problems.join('\n')}`);
  process.exit(1);
}
const outBytes = fromModel(model);
const reopened = toModel(outBytes);
const validation = validateModel(reopened);
if (validation.length) {
  console.error('Export does not validate after reload:\n' + validation.join('\n'));
  process.exit(1);
}
if (reopened.blocks.length !== model.blocks.length || reopened.connections.length !== model.connections.length) {
  console.error('Block/connection counts changed during serialization. NO FILE WRITTEN.');
  process.exit(1);
}
// Ensure the original binary source remains unchanged; output is always a separate filename.
writeFileSync(output, outBytes);
console.log(`\nSUCCESS: ${output}`);
console.log('Run npm run lint and npm run explain on this new file. Android execution is NOT validated.');
