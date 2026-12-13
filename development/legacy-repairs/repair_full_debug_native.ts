/**
 * Smart File Organizer Pro — repair invalid variable targets in a native .flo.
 * Place this file at the root of SMUsamaShah/AutomateWebBuilder.
 * Run: npx tsx .\repair_full_debug_native.ts "C:\path\Smart-Organizer-Pro-FULL-DEBUG.flo"
 * No file operations from the Automate flow are executed by this script.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, join, dirname, extname, basename } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { fieldKind } from './src/flo/blocks';
import { variableRef, integerBox, renderExpression } from './src/flo/expr';

const source = process.argv[2];
if (!source || !existsSync(source)) {
  console.error('Usage: npx tsx .\\repair_full_debug_native.ts "C:\\path\\Smart-Organizer-Pro-FULL-DEBUG.flo"');
  process.exit(2);
}
if (extname(source).toLowerCase() !== '.flo') {
  throw new Error('This script requires a native .flo input, NOT the JSON export.');
}

const input = resolve(source);
const output = join(dirname(input), `${basename(input, '.flo')}-VARIABLES-FIXED.flo`);
if (existsSync(output)) throw new Error(`Refusing to overwrite existing output: ${output}`);
const model = toModel(new Uint8Array(readFileSync(input)));
const changes: string[] = [];
const skipped: string[] = [];

for (const block of model.blocks) {
  // The JSON import may store a string expression (type 106) where Automate
  // expects a variable reference. Only change fields whose schema says 'variable'.
  for (const field of Object.keys(block.raw)) {
    if (fieldKind(block.typeId, field) !== 'variable') continue;
    const node = block.raw[field];
    if (node == null) continue;
    if (typeof node !== 'object' || !('_type' in node)) continue;
    if (Number(node._type) !== 106) continue;

    const rendered = renderExpression(node as never);
    let name: unknown;
    try {
      name = JSON.parse(rendered);
    } catch {
      skipped.push(`#${block.id}.${field}: cannot decode literal ${rendered}`);
      continue;
    }
    if (typeof name !== 'string' || !/^[A-Za-z_][\w]*$/.test(name)) {
      skipped.push(`#${block.id}.${field}: not a simple variable name: ${rendered}`);
      continue;
    }
    block.raw[field] = variableRef(name);
    changes.push(`#${block.id}.${field}: ${name}`);
  }

  // FileExists.continuity is a boxed Integer, not an expression.
  // Default 0 is used in the user's original (pre-JSON) .flo.
  if (block.typeId === 1174 && block.raw.continuity == null) {
    if (fieldKind(1174, 'continuity') !== 'integer') {
      throw new Error('FileExists.continuity schema unexpectedly changed.');
    }
    block.raw.continuity = integerBox(0);
    changes.push(`#${block.id}.continuity: 0`);
  }
}

console.log(`Native input: ${input}`);
console.log(`Format: ${model.version}, blocks: ${model.blocks.length}`);
console.log(`Changes: ${changes.length}`);
console.log(changes.join('\n'));
if (skipped.length) console.warn('Skipped:\n' + skipped.join('\n'));
const validation = validateModel(model);
if (validation.length || skipped.length) {
  console.error('Validation problems:\n' + validation.join('\n'));
  console.error('No .flo exported. Repair remaining issues first.');
  process.exit(1);
}
const bytes = fromModel(model);
// Ensure the output can be read again and has no invalid argument types.
const reloaded = toModel(bytes);
const again = validateModel(reloaded);
if (again.length) throw new Error('Reload validation failed:\n' + again.join('\n'));
writeFileSync(output, bytes);
console.log(`\nSUCCESS: ${output}`);
console.log('Next: npm run lint -- "' + output + '"');
console.log('Do NOT run on important files; runtime sorting and Undo logic need separate tests.');
