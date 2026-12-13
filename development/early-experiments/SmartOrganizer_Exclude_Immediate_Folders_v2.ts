/**
 * Smart File Organizer Pro — exclusion picker v2
 *
 * Lists ONLY directories immediately beneath the selected source folder.
 * Existing exclusion logic still skips all descendants when a parent is selected.
 * The separate actual file-scan recursion setting is NOT changed.
 *
 * Run from AutomateWebBuilder project directory:
 *   .\node_modules\.bin\tsx.cmd .\SmartOrganizer_Exclude_Immediate_Folders_v2.ts "C:\path\current.flo"
 *
 * A new .flo is written beside the input: SmartOrganizer-Exclude-Immediate-Folders-v2.flo
 * Original file is never overwritten.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

function main() {
  const arg = process.argv[2];
  if (!arg) throw new Error('Missing input .flo. Supply your most recent SmartOrganizer flow path.');
  const input = resolve(arg);
  if (!existsSync(input)) throw new Error('Input does not exist: ' + input);
  if (!input.toLowerCase().endsWith('.flo')) throw new Error('Input must be a .flo file.');
  const output = join(dirname(input), 'SmartOrganizer-Exclude-Immediate-Folders-v2.flo');
  if (existsSync(output)) throw new Error('Output already exists; will not overwrite: ' + output);

  const bytes = Buffer.from(readFileSync(input));
  const model = toModel(new Uint8Array(bytes));
  const count = model.blocks.length;
  const links = model.connections.length;
  if (count < 60) throw new Error('Unexpectedly small flow; use the full organizer, not a test flow.');
  if (!bytes.equals(Buffer.from(fromModel(model)))) {
    throw new Error('Input does not pass an unchanged native .flo round-trip. No edits made.');
  }
  const show = (v: unknown) => v == null ? '<unset>' : renderExpression(v as never);
  const listBlocks = model.blocks.filter(b => b.typeId === 1064);
  console.log('Input:', input);
  console.log(`Format v${model.version}; blocks=${count}; connections=${links}`);
  console.log('File list blocks:');
  for (const b of listBlocks) {
    console.log(`  #${b.id} path=${show(b.raw.path)} types=${show(b.raw.types)} recursive=${show(b.raw.recursive)} output=${show(b.raw.varFiles)}`);
  }

  // Match the exclusion picker by the variable holding its result; tolerate
  // small changes in title, block ID or UI menu layout across organizer builds.
  let targets = listBlocks.filter(b => show(b.raw.varFiles).trim() === 'directoryPaths');
  if (targets.length !== 1) {
    // Secondary match when a fork uses a different variable-expression rendering.
    targets = listBlocks.filter(b => show(b.raw.path).trim() === 'sourceFolder' &&
      show(b.raw.types).trim() === '2');
  }
  if (targets.length !== 1) {
    throw new Error(`Cannot identify the unique exclusion-picker File list (matched ${targets.length}). See the File list diagnostics above. No output created.`);
  }
  const picker = targets[0];
  const previous = show(picker.raw.recursive).trim();
  if (previous === '0') {
    console.log(`Block #${picker.id} already lists immediate folders (recursive=0).`);
  } else if (previous === '1') {
    picker.raw.recursive = parseExpression('0');
    console.log(`Changed exclusion picker block #${picker.id}: recursive 1 -> 0`);
  } else {
    throw new Error(`Unexpected recursion value for exclusion picker #${picker.id}: ${previous}. No file created.`);
  }

  // Cosmetic change only: remove the repeated full path description when the
  // same expression is already being used as the choice title.
  const choices = model.blocks.filter(b => b.typeId === 1052 &&
    show(b.raw.varSelectedIndices).trim() === 'excludedIndices');
  if (choices.length === 1 &&
      show(choices[0].raw.choiceTitles) === 'directoryPaths' &&
      show(choices[0].raw.choiceDescriptions) === 'directoryPaths') {
    delete choices[0].raw.choiceDescriptions;
    console.log(`Removed duplicated full-path descriptions from exclusion dialog #${choices[0].id}.`);
  } else {
    console.log('Exclusion-dialog descriptions unchanged (no exact redundant match).');
  }

  // The actual sorting scan must never accidentally become nonrecursive.
  const mainScan = listBlocks.find(b => show(b.raw.varFiles).trim() === 'allFiles');
  if (mainScan) {
    console.log(`Sorting scan #${mainScan.id}: recursion unchanged (${show(mainScan.raw.recursive)}).`);
  }

  const issues = validateModel(model);
  if (issues.length) throw new Error('Model validation failed:\n' + issues.join('\n'));
  const findings = lintFlow(model);
  if (findings.length) throw new Error('Lint findings:\n' + formatFindings(findings));
  const exported = Buffer.from(fromModel(model));
  const reloaded = toModel(new Uint8Array(exported));
  if (reloaded.blocks.length !== count || reloaded.connections.length !== links) {
    throw new Error('Native export changed block/connection counts; no output created.');
  }
  const savedPicker = reloaded.blocks.find(b => b.id === picker.id);
  if (!savedPicker || show(savedPicker.raw.recursive).trim() !== '0') {
    throw new Error('Exclusion recursion fix did not survive native export; no output created.');
  }
  const reIssues = validateModel(reloaded);
  const reFindings = lintFlow(reloaded);
  if (reIssues.length || reFindings.length) {
    throw new Error('Native re-import did not validate: ' + reIssues.join('; ') + ' ' + formatFindings(reFindings));
  }
  writeFileSync(output, exported, {flag:'wx'});
  console.log('SUCCESS:', output);
  console.log(`Validated: ${reloaded.blocks.length} blocks, ${reloaded.connections.length} connections, zero lint findings.`);
  console.log('In the exclusion picker you will see immediate children only (e.g. Download/1DM, not Download/1DM/Videos).');
}

try { main(); }
catch (error) {
  console.error('EXCLUSION PICKER PATCH FAILED:', error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
