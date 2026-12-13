/**
 * Smart File Organizer Pro — v3.2 scan-audit upgrade.
 *
 * INPUT: The native v115 SmartOrganizer-PRUNED-SCAN-v3_1-TEST.flo
 * OUTPUT: SmartOrganizer-SCAN-AUDIT-v3_2-TEST.flo, next to input.
 *
 * Changes ONLY the scanner's classification/accounting and final preview:
 *  - Explicit exclusions take priority over automatic protection.
 *  - Count hidden, root-system and category protections separately.
 *  - Show up to six representative paths in each excluded/protected group.
 *  - Keep the directory traversal pruned, non-recursive per directory.
 * Preserves all original file moves, journal writes, Undo, menus and scan quotas.
 * Never overwrites files.  Requires AutomateWebBuilder at repository root.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  toModel, fromModel, validateModel, createBlock, connect, type Block,
} from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const arg = process.argv[2];
if (!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg)) {
  throw new Error('Usage: tsx SmartOrganizer_Scan_Audit_v3_2.ts "C:\\...\\SmartOrganizer-PRUNED-SCAN-v3_1-TEST.flo"');
}
const input = resolve(arg);
const output = join(dirname(input), 'SmartOrganizer-SCAN-AUDIT-v3_2-TEST.flo');
if (existsSync(output)) throw new Error('Output exists; refusing to overwrite: ' + output);
const bytes = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(bytes));
if (model.version !== 115 || model.blocks.length < 170 || model.blocks.length > 280) {
  throw new Error(`Expected v3.1 native v115 flow (170–280 blocks); got v${model.version}, ${model.blocks.length}.`);
}
if (!bytes.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Unmodified .flo did not round-trip byte-for-byte. No changes made.');
}
const startBlocks = model.blocks.length;
const startLinks = model.connections.length;
const repr = (value: unknown): string => value == null ? '' : renderExpression(value as never);
function ensure(condition: unknown, reason: string): asserts condition {
  if (!condition) throw new Error(reason + ' No output was created.');
}
const only = (type: number, predicate: (b: Block) => boolean, label: string): Block => {
  const hits = model.blocks.filter(b => b.typeId === type && predicate(b));
  if (hits.length !== 1) throw new Error(`${label}: expected 1 block, found ${hits.length}.`);
  return hits[0];
};
const byId = (id: string | undefined, label: string): Block => {
  const b = model.blocks.find(b => b.id === id);
  if (!b) throw new Error(`Missing ${label} (id=${id}).`);
  return b;
};
const dest = (b: Block, port: string) => model.connections.find(c => c.from === b.id && c.port === port)?.to;
const expression = (b: Block, field: string, src: string): void => {
  ensure(fieldKind(b.typeId, field) === 'expression', `#${b.id}.${field} is not an expression`);
  b.raw[field] = parseExpression(src);
};
const variable = (b: Block, field: string, name: string): void => {
  ensure(fieldKind(b.typeId, field) === 'variable', `#${b.id}.${field} is not a variable output`);
  b.raw[field] = variableRef(name);
};
const add = (type: number, x: number, y: number, inputs: Record<string, string>, outputs: Record<string, string> = {}): Block => {
  const b = createBlock(model, type, x, y);
  for (const [k, v] of Object.entries(inputs)) expression(b, k, v);
  for (const [k, v] of Object.entries(outputs)) variable(b, k, v);
  return b;
};
const assign = (name: string, value: string, x: number, y: number) =>
  add(1012, x, y, { value }, { variable: name });
const branch = (source: string, x: number, y: number) =>
  add(1058, x, y, { expression: source });
const arrayAdd = (name: string, value: string, x: number, y: number) =>
  add(1009, x, y, { value }, { varArray: name });

// Identify EXISTING working v3.1 blocks by role and their verified edges.
const dirLoop = only(1073, b => repr(b.raw.varEntryValue) === 'scanChildFolder', 'directory traversal loop');
const protect = byId(dest(dirLoop, 'onEachElement'), 'automatic protection decision');
ensure(protect.typeId === 1058 && repr(protect.raw.expression).includes('scanChildFolder'),
       'Expected v3.1 protected-directory decision after directory traversal DO');
const protectedCount = byId(dest(protect, 'onPositive'), 'automatic protected-count increment');
ensure(protectedCount.typeId === 1012 && repr(protectedCount.raw.variable) === 'scanPrunedProtected',
       'Protected count block changed');
const clearExcluded = byId(dest(protect, 'onNegative'), 'explicit-exclusion state reset');
ensure(clearExcluded.typeId === 1012 && repr(clearExcluded.raw.variable) === 'scanChildExcluded',
       'Expected v3.1 explicit-exclusion search after auto-protection NO');
const excludesLoop = byId(dest(clearExcluded, 'onComplete'), 'excluded-folders loop');
ensure(excludesLoop.typeId === 1073 && repr(excludesLoop.raw.varEntryValue) === 'scanExcludeFolder',
       'Expected v3.1 excluded-folders loop');
const matched = byId(dest(excludesLoop, 'onComplete'), 'excluded-folder match decision');
ensure(matched.typeId === 1058 && repr(matched.raw.expression) === 'scanChildExcluded = 1',
       'Expected v3.1 excluded-folder decision');
const excludedCount = byId(dest(matched, 'onPositive'), 'user-excluded subtree count');
ensure(excludedCount.typeId === 1012 && repr(excludedCount.raw.variable) === 'scanPrunedExcluded',
       'Expected v3.1 user-excluded count increment');
const queueChild = byId(dest(matched, 'onNegative'), 'queue next allowed directory');
ensure(queueChild.typeId === 1009 && repr(queueChild.raw.varArray) === 'scanQueue',
       'Expected v3.1 queue append for allowed subfolders');
ensure(dest(protectedCount, 'onComplete') === dirLoop.id &&
       dest(excludedCount, 'onComplete') === dirLoop.id,
       'Skip paths do not return to directory traversal loop');
const initialization = only(1012, b => repr(b.raw.variable) === 'scanPrunedProtected' && repr(b.raw.value) === '0',
                            'scanner protection count initialization');
const nextInit = byId(dest(initialization, 'onComplete'), 'scanner initialization continuation');
const preview = only(1053, b => repr(b.raw.title).includes('REVIEW | Sorting plan'), 'final sorting preview');
const scan = only(1064, b => repr(b.raw.varFiles) === 'allFiles', 'nonrecursive source File list');
ensure(repr(scan.raw.recursive) === '0', 'Source File list unexpectedly recursive');
const browserBlocks = model.blocks.filter(b => b.typeId === 1012 && repr(b.raw.variable) === 'excludeBrowsePath');
ensure(browserBlocks.length >= 3, 'The hierarchical exclusion browser was not preserved in input');
const preservedBrowserIds = browserBlocks.map(b => b.id).sort().join(',');
const moves = model.blocks.filter(b => b.typeId === 1067).map(b => b.id).sort().join(',');
const writes = model.blocks.filter(b => b.typeId === 1070).map(b => b.id).sort().join(',');
const beforeMoveData = model.blocks.filter(b=>b.typeId===1067).map(b=>
  [b.id, repr(b.raw.sourcePath), repr(b.raw.targetPath), repr(b.raw.recursive)].join('|')).sort().join('\n');
const beforeWriteData = model.blocks.filter(b=>b.typeId===1070).map(b=>
  [b.id, repr(b.raw.targetFile), repr(b.raw.content), repr(b.raw.append)].join('|')).sort().join('\n');
ensure(!model.blocks.some(b => b.typeId === 1012 && repr(b.raw.variable) === 'scanPrunedHidden'),
       'This scan-audit patch is already installed');

// New variables are initialized on BOTH recursive and nonrecursive paths.
const xx = initialization.x, yy = initialization.y;
const initHidden = assign('scanPrunedHidden', '0', xx + 9, yy + 4);
const initRoot = assign('scanPrunedRoot', '0', xx + 9, yy + 8);
const initCategory = assign('scanPrunedCategory', '0', xx + 9, yy + 12);
const initExcludedExamples = assign('scanExcludedExamples', '[]', xx + 9, yy + 16);
const initProtectedExamples = assign('scanProtectedExamples', '[]', xx + 9, yy + 20);
connect(model, initialization.id, 'onComplete', initHidden.id);
for (const [a, b] of [[initHidden, initRoot], [initRoot, initCategory],
                      [initCategory, initExcludedExamples], [initExcludedExamples, initProtectedExamples]] as const) {
  connect(model, a.id, 'onComplete', b.id);
}
connect(model, initProtectedExamples.id, 'onComplete', nextInit.id);

// Explicit user exclusions now take priority. This repairs misleading counts:
// a user-selected Android/DCIM/hidden directory counts as "User excluded"
// rather than silently being attributed to automatic protection.
connect(model, dirLoop.id, 'onEachElement', clearExcluded.id);
connect(model, matched.id, 'onNegative', protect.id);
connect(model, protect.id, 'onNegative', queueChild.id);

// Record at most six user-excluded subtree roots, to keep the preview compact.
const x = protect.x, y = protect.y;
const userSampleGate = branch('#scanExcludedExamples < 6', x + 36, y + 18);
const userSample = arrayAdd('scanExcludedExamples', 'scanChildFolder', x + 46, y + 18);
connect(model, excludedCount.id, 'onComplete', userSampleGate.id);
connect(model, userSampleGate.id, 'onPositive', userSample.id);
connect(model, userSampleGate.id, 'onNegative', dirLoop.id);
connect(model, userSample.id, 'onComplete', dirLoop.id);

// Split automatically protected folders by the reason used in v3.1.
// Do not change *which* folders are protected, just why/how they are counted.
const basenameExpr = 'lowerCase(split(scanChildFolder, "/")[-1])';
const protectedRootNames = [
  'android','dcim','pictures','movies','music','alarms','ringtones',
  'notifications','podcasts','audiobooks','recordings',
];
const hidden = branch(`substr(${basenameExpr}, 0, 1) = "."`, x + 14, y - 14);
const root = branch(
  `replaceAll(sourceFolder, "/+$", "") = storage("primary") && ` +
  `scanCurrentFolder = sourceFolder && contains(${JSON.stringify(protectedRootNames)}, ${basenameExpr})`,
  x + 28, y - 14);
const hiddenWhy = assign('scanProtectionReason', '"Hidden or app metadata"', x + 30, y - 8);
const rootWhy = assign('scanProtectionReason', '"Protected storage folder"', x + 42, y - 8);
const categoryWhy = assign('scanProtectionReason', '"Recognized category folder"', x + 42, y - 2);
const countHidden = assign('scanPrunedHidden', 'scanPrunedHidden + 1', x + 52, y - 8);
const countRoot = assign('scanPrunedRoot', 'scanPrunedRoot + 1', x + 54, y - 2);
const countCategory = assign('scanPrunedCategory', 'scanPrunedCategory + 1', x + 54, y + 4);
connect(model, protect.id, 'onPositive', hidden.id);
connect(model, hidden.id, 'onPositive', hiddenWhy.id);
connect(model, hidden.id, 'onNegative', root.id);
connect(model, root.id, 'onPositive', rootWhy.id);
connect(model, root.id, 'onNegative', categoryWhy.id);
for (const [why, counter] of [[hiddenWhy, countHidden], [rootWhy, countRoot],
                             [categoryWhy, countCategory]] as const) {
  connect(model, why.id, 'onComplete', counter.id);
  connect(model, counter.id, 'onComplete', protectedCount.id);
}

const autoSampleGate = branch('#scanProtectedExamples < 6', x + 64, y + 8);
const autoSample = arrayAdd('scanProtectedExamples',
                             'scanProtectionReason ++ ": " ++ scanChildFolder', x + 74, y + 8);
connect(model, protectedCount.id, 'onComplete', autoSampleGate.id);
connect(model, autoSampleGate.id, 'onPositive', autoSample.id);
connect(model, autoSampleGate.id, 'onNegative', dirLoop.id);
connect(model, autoSample.id, 'onComplete', dirLoop.id);

// A concise explanation and specific skipped paths at the final preview.
// This replaces the preview message only; its YES/NO wiring is preserved.
expression(preview, 'message', String.raw`
"SOURCE: " ++ sourceFolder ++ "\n\nSCAN SUMMARY\nFolders opened: " ++ scanDirsVisited ++
"\nUser-excluded subtrees: " ++ scanPrunedExcluded ++
"\nAuto-protected subtrees: " ++ scanPrunedProtected ++
"\n  - System/root: " ++ scanPrunedRoot ++
"\n  - Organized category: " ++ scanPrunedCategory ++
"\n  - Hidden/app metadata: " ++ scanPrunedHidden ++
"\nFiles found: " ++ #allFiles ++
"\nFiles skipped during planning: " ++ skippedCount ++
"\nMOVES PLANNED: " ++ plannedCount ++
"\nNaming: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++
"\n\nUSER EXCLUSIONS (up to 6)\n" ++ (#scanExcludedExamples = 0 ? "(none reached)" : join(scanExcludedExamples, "\n")) ++
"\n\nAUTO-PROTECTED (up to 6)\n" ++ (#scanProtectedExamples = 0 ? "(none reached)" : join(scanProtectedExamples, "\n")) ++
"\n\nNothing has moved yet. Review protection carefully, especially category-named folders. Start sorting?"
`.trim());

const problems = validateModel(model);
if (problems.length) throw new Error('Model validation failed:\n' + problems.join('\n'));
const findings = lintFlow(model);
if (findings.length) throw new Error('Lint findings before export:\n' + formatFindings(findings));
const result = Buffer.from(fromModel(model));
const reload = toModel(new Uint8Array(result));
const differences = validateModel(reload);
const reloadFindings = lintFlow(reload);
if (reload.version !== 115 || reload.blocks.length !== model.blocks.length ||
    reload.connections.length !== model.connections.length || differences.length || reloadFindings.length) {
  throw new Error('Reload validation failed: ' + differences.join('; ') + ' ' + formatFindings(reloadFindings));
}
const reloadRepr = (v:unknown) => v == null ? '' : renderExpression(v as never);
const same = (type: number, field: string, value: string) =>
  reload.blocks.filter(b=>b.typeId===type && reloadRepr(b.raw[field])===value);
ensure(same(1012, 'variable', 'excludeBrowsePath').map(b=>b.id).sort().join(',')===preservedBrowserIds,
       'Hierarchical exclusion browser was changed');
ensure(reload.blocks.filter(b => b.typeId === 1067).map(b=>b.id).sort().join(',') === moves,
       'File move blocks were changed');
ensure(reload.blocks.filter(b => b.typeId === 1070).map(b=>b.id).sort().join(',') === writes,
       'History write blocks were changed');
const afterMoveData = reload.blocks.filter(b=>b.typeId===1067).map(b=>
  [b.id, reloadRepr(b.raw.sourcePath), reloadRepr(b.raw.targetPath), reloadRepr(b.raw.recursive)].join('|')).sort().join('\n');
const afterWriteData = reload.blocks.filter(b=>b.typeId===1070).map(b=>
  [b.id, reloadRepr(b.raw.targetFile), reloadRepr(b.raw.content), reloadRepr(b.raw.append)].join('|')).sort().join('\n');
ensure(beforeMoveData === afterMoveData && beforeWriteData === afterWriteData,
       'Original file move or journal argument changed');
ensure(same(1012,'variable','scanPrunedRoot').length >= 2, 'Root protection counter missing');
ensure(same(1012,'variable','scanPrunedCategory').length >= 2, 'Category protection counter missing');
ensure(same(1012,'variable','scanPrunedHidden').length >= 2, 'Hidden protection counter missing');
ensure(dest(dirLoop,'onEachElement') === clearExcluded.id, 'Explicit exclusions not checked first');
ensure(dest(matched,'onNegative') === protect.id, 'Automatic protection not reached after exclusion check');
writeFileSync(output, result, { flag: 'wx' });
console.log('SUCCESS:', output);
console.log(`Native v${reload.version}: ${reload.blocks.length} blocks (+${reload.blocks.length-startBlocks}), ${reload.connections.length} connections (+${reload.connections.length-startLinks}).`);
console.log('0 errors, 0 warnings; original move/Undo/journal blocks preserved.');
console.log('New summary: user exclusions, system/root, categories, hidden, and sample paths.');
console.log('Next: npm run lint -- "' + output + '"');
console.log('On Android: scan a disposable folder, REVIEW the summary, then CANCEL.');
