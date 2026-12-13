/**
 * SmartOrganizer v3.7.0 — FINAL RELEASE PACKAGER (NO FLOW MODIFICATIONS)
 *
 * Input: the real, user-tested SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo
 * Format: native Automate v115 / 477 blocks / 657 connections.
 *
 * This script validates the input using the installed AutomateWebBuilder,
 * performs a stable native round-trip and a reachability audit, checks the
 * identified v3.6.11 fixes, and writes a BYTE-IDENTICAL release copy.
 *
 * No block settings, expressions, files, or edges are changed. The original
 * v3.6.11 file is never overwritten. The Android phone is never accessed.
 *
 * Usage, from AutomateWebBuilder root:
 * npx tsx .\SmartOrganizer_v3_7_0_Release_Finalizer.ts "C:\...\SmartOrganizer-v3_6_11-PRESET-TYPE-FIX-TEST.flo"
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel } from './src/flo/model';
import { renderExpression } from './src/flo/expr';
import { lintFlow, formatFindings } from './src/flo/lint';

const PREFIX = 'SmartOrganizer-v3_7_0';
const FLO_NAME = `${PREFIX}-FINAL.flo`;
const AUDIT_NAME = `${PREFIX}-BLOCK-MAP.json`;
const VALIDATION_NAME = `${PREFIX}-VALIDATION.txt`;
const SHA_NAME = `${PREFIX}-SHA256SUMS.txt`;
const NOTES_NAME = `${PREFIX}-RELEASE-NOTES.txt`;

function stop(message: string): never {
  throw new Error(`STOP: ${message}\nThe input .flo was not modified.`);
}
function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}
const arg = process.argv[2];
if (!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg)) {
  stop('Provide the user-tested v3.6.11 native .flo as the first argument.');
}
const sourcePath = resolve(arg);
const folder = dirname(sourcePath);
const dest = [FLO_NAME, AUDIT_NAME, VALIDATION_NAME, SHA_NAME, NOTES_NAME]
  .map(name => join(folder, name));
for (const file of dest) {
  if (resolve(file).toLowerCase() === sourcePath.toLowerCase() || existsSync(file)) {
    stop(`Output exists or collides with source; refusing overwrite: ${file}`);
  }
}

const originalBytes = Buffer.from(readFileSync(sourcePath));
const model = toModel(new Uint8Array(originalBytes));
if (model.version !== 115 || model.blocks.length !== 477 || model.connections.length !== 657) {
  stop(`Expected native v115 / 477 blocks / 657 connections; got v${model.version}, ` +
    `${model.blocks.length} blocks and ${model.connections.length} connections.`);
}

// Byte-exact native roundtrip: unlike a JSON text export, this proves the
// local native parser/exporter preserves the real uploaded .flo exactly.
const roundTrip = Buffer.from(fromModel(model));
if (!originalBytes.equals(roundTrip)) {
  stop('Your native .flo is not byte-exact round-trippable with this AutomateWebBuilder installation.');
}
const errors = validateModel(model);
const findings = lintFlow(model);
if (errors.length !== 0 || findings.length !== 0) {
  stop(`Native validation: ${errors.length} errors / ${findings.length} lint findings:\n` +
    errors.join('\n') + '\n' + formatFindings(findings));
}
const reloaded = toModel(new Uint8Array(roundTrip));
if (!originalBytes.equals(Buffer.from(fromModel(reloaded))) ||
    validateModel(reloaded).length !== 0 || lintFlow(reloaded).length !== 0) {
  stop('Reload validation or second native byte-exact round-trip failed.');
}

const byId = new Map(model.blocks.map(b => [b.id, b]));
if (byId.size !== model.blocks.length) stop('Duplicate block IDs exist.');
if (!byId.has('1') || byId.get('1')?.typeId !== 1072) stop('Flow beginning #1 is missing.');

const edges = model.connections;
const incoming = new Map<string, number>(model.blocks.map(b => [b.id, 0]));
const out = new Map<string, string[]>(model.blocks.map(b => [b.id, []]));
const routeNames = new Set<string>();
for (const c of edges) {
  if (!byId.has(c.from) || !byId.has(c.to)) stop(`Invalid edge: ${c.from}.${c.port} -> ${c.to}`);
  const route = `${c.from}/${c.port}`;
  if (routeNames.has(route)) stop(`Duplicate connection from one port: ${route}`);
  routeNames.add(route);
  out.get(c.from)!.push(c.to);
  incoming.set(c.to, (incoming.get(c.to) ?? 0) + 1);
}
const seen = new Set<string>(['1']);
const pending = ['1'];
while (pending.length) {
  const id = pending.shift()!;
  for (const target of out.get(id) ?? []) {
    if (!seen.has(target)) { seen.add(target); pending.push(target); }
  }
}
if (seen.size !== model.blocks.length) {
  const missing = [...byId.keys()].filter(id => !seen.has(id));
  stop('Unreachable blocks: ' + missing.join(', '));
}
const orphan = [...incoming.entries()].filter(([id, n]) => id !== '1' && n === 0);
if (orphan.length) stop('Orphan blocks: ' + orphan.map(([id]) => id).join(', '));

// Render expression nodes to plaintext individually. Never JSON.stringify the
// interconnected Automate block objects: that caused earlier circular errors.
function expression(id: string, field: string, type: number): string {
  const block = byId.get(id);
  if (!block || block.typeId !== type || block.raw[field] == null) {
    stop(`Expected block #${id}, type ${type}, field ${field} is missing.`);
  }
  return renderExpression(block.raw[field] as never);
}
function needs(id: string, field: string, type: number, fragments: string[]): void {
  const source = expression(id, field, type);
  for (const fragment of fragments) {
    if (!source.includes(fragment)) {
      stop(`Required v3.6.11 feature missing: #${id}.${field} lacks ${fragment}\nActual: ${source}`);
    }
  }
}

// Six category/collision dictionary key fixes.
for (const [id, key] of [
  ['50', 'contains(folderAliasMap, lowerCase(category), "k")'],
  ['118', 'contains(collisionAliasMap, lowerCase(category), "k")'],
  ['344', 'contains(folderAliasMap, destAliasKey, "k")'],
  ['346', 'contains(folderAliasMap, "duplicates", "k")'],
  ['348', 'contains(folderAliasMap, "duplicates", "k")'],
  ['352', 'contains(collisionAliasMap, collisionAliasKey, "k")']
] as const) {
  needs(id, ['50','118','346'].includes(id) ? 'value' : 'expression',
    ['50','118','346'].includes(id) ? 1012 : 1058, [key]);
}
// Dictionary key fixes in duplicate scanning.
needs('294','value',1055, ['contains(dupSizeCounts', '"k"']);
needs('298','expression',1058, ['contains(dupSizeCounts', '"k"']);
needs('303','expression',1058, ['contains(dupHashes, dupDigest, "k")']);
// v3.6.10: successful sha256sum, hex validation, and pre-move equality.
needs('299', 'command', 1159, ['sha256sum', 'cliEncode(dupCurrent)']);
needs('300', 'expression', 1058, ['dupHashExit = 0', '#dupHashOut >= 64', 'replaceAll(substr(dupHashOut, 0, 64)']);
needs('329', 'command', 1159, ['sha256sum', 'cliEncode(dupMoveSource)']);
needs('330', 'expression', 1058, ['dupMoveHashExit = 0', 'replaceAll(substr(dupMoveHashOut, 0, 64)', 'dupCandidateHashes[dupFileIndex]']);
// v3.6.11: text type for profiles and duplicate exclusions.
for (const [id, part] of [
  ['436', 'type(profileData[1]) = "text"'],
  ['230', 'type(profileData[6]) = "text"'],
  ['463', 'type(dupPresetData[1]) = "text"'],
  ['403', 'type(dupExclusionPath) = "text"'],
  ['411', 'type(dupExcludeFolder) = "text"'],
  ['416', 'type(dupExcludeFolder) = "text"']
] as const) needs(id, 'expression', 1058, [part]);

// Required menu, mode folders, undo, diagnostics and journal safeguards.
needs('2', 'choiceTitles', 1052, ['01 | Organize files', '02 | Move & organize', '03 | Undo', '04 | View', '05 | Tools', '06 | Find duplicates']);
needs('14', 'value', 1012, ['SmartOrganizer/History', '"/01"', '"/02"']);
needs('77', 'value', 1012, ['SmartOrganizer/History', '"/01"', '"/02"', '"/06"']);
needs('68', 'value', 1012, ['SmartOrganizer/History', '"/01"', '"/02"', '"/06"']);
needs('449', 'value', 1012, ['SmartOrganizer/Settings/06']);
needs('472', 'value', 1012, ['SmartOrganizer/Settings/06']);
needs('211', 'value', 1012, ['SmartOrganizer/Settings', '"/01"', '"/02"']);
needs('317', 'message', 1335, ['dupHashFailures', 'dupHashDiagnostics']);
needs('477', 'value', 1012, ['NONHEX-FIRST64:', 'OUT-LENGTH:']);
needs('334', 'sourcePath', 1067, ['dupMoveSource']);
needs('334', 'targetPath', 1067, ['dupMoveTarget']);
needs('335', 'targetFile', 1070, ['dupJournalPath']);
needs('335', 'content', 1070, ['COMPLETED']);
for (const id of ['292','297','306','325','331']) {
  if (byId.get(id)?.typeId !== 1174 || byId.get(id)?.raw.continuity == null) {
    stop(`FileExists #${id} no longer explicitly defines Proceed: Immediately.`);
  }
}

const checksum = sha256(originalBytes);
// Flatten a READ-ONLY native graph index for future inspection; every value is
// rendered as a primitive text field before JSON.stringify is called.
function printable(v: unknown): string | number | boolean | null {
  if (v == null) return null;
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'bigint') return v.toString();
  try { return renderExpression(v as never); }
  catch { return '[unrenderable native field]'; }
}
const flat = {
  format: 'SmartOrganizer/read-only-native-block-map@1',
  source_format: model.version,
  release: '3.7.0',
  source_sha256: checksum,
  note: 'Flat diagnostic index, not an importable .flo replacement.',
  blocks: model.blocks.map(b => ({
    id: b.id, typeId: b.typeId, x: b.x, y: b.y,
    args: Object.fromEntries(Object.entries(b.raw).map(([k, v]) => [k, printable(v)])),
    next: Object.fromEntries(edges.filter(e => e.from === b.id).map(e => [e.port, e.to]))
  }))
};

const now = new Date().toISOString();
const validation = [
  'SMARTORGANIZER v3.7.0 — FINAL RELEASE VERIFICATION',
  `Created UTC: ${now}`,
  `Source: ${sourcePath}`,
  `Release: ${dest[0]}`,
  'Native format: Automate v115',
  'Blocks: 477 unique; all reachable from block 1; no orphans',
  'Connections: 657; no broken targets or duplicate ports',
  'Native round-trip: EXACT BYTE MATCH',
  'Native reimport: EXACT BYTE MATCH',
  'Model validation: 0 errors',
  'Native lint: 0 errors / 0 warnings',
  'Critical checks: 01/02/06 presets; SHA-256; duplicate exclusions;',
  'category aliases; history folders; Undo journal; diagnostics',
  'RELEASE CONTENT: exact native bytes of user-tested v3.6.11',
  `SHA-256: ${checksum}`,
  '',
  'Release changes to Automate flow: NONE.',
  'User-confirmed functionality is not independent testing of all edge cases.',
  'Interruption/journal corruption and same-size edited-file recovery',
  'were not exhaustively proven; retain backups for important data.',
  ''
].join('\r\n');
const notes = [
  'SMART FILE ORGANIZER — v3.7.0 FINAL (FROM USER-TESTED v3.6.11)',
  '',
  'The .flo in this release is a byte-for-byte copy of the successfully',
  'tested v3.6.11 native .flo, not a newly modified flow.',
  '',
  'Main features:',
  '  01  Organize files in a selected source folder',
  '  02  Move and organize into a chosen destination',
  '  03  Undo previous sorting/duplicate-move sessions',
  '  04  View history journals',
  '  05  Tools and safety',
  '  06  Find SHA-256 verified duplicate copies',
  '',
  'Reusable settings: SmartOrganizer/Settings/01, /02 and /06.',
  'Session journals: SmartOrganizer/History/01, /02 and /06; legacy',
  'journals remain available in the original History folder.',
  'Exclusions include selected folders and their descendants.',
  'Avoid sorting important files without keeping a separate backup.',
  '',
  'To install: import SmartOrganizer-v3_7_0-FINAL.flo into Automate.',
  'The original v3.6.11 flow and history files are not removed.',
  '',
  'Sha256 and validation files document this release. The BLOCK-MAP',
  'is a read-only reference for future debugging, not a native flow.',
  '',
  'Unverified edge cases: interrupted moves, corrupted partial journals,',
  'modified same-size files in Undo, unusual Android file permissions.',
  ''
].join('\r\n');
const auditBytes = Buffer.from(JSON.stringify(flat, null, 2) + '\n', 'utf8');
const validationBytes = Buffer.from(validation, 'utf8');
const notesBytes = Buffer.from(notes, 'utf8');
const sums = [
  `${checksum}  ${FLO_NAME}`,
  `${sha256(auditBytes)}  ${AUDIT_NAME}`,
  `${sha256(validationBytes)}  ${VALIDATION_NAME}`,
  `${sha256(notesBytes)}  ${NOTES_NAME}`,
  ''
].join('\r\n');
const toWrite: [string, Buffer][] = [
  [dest[0], originalBytes], [dest[1], auditBytes],
  [dest[2], validationBytes], [dest[3], Buffer.from(sums, 'utf8')],
  [dest[4], notesBytes]
];
for (const [path, data] of toWrite) {
  writeFileSync(path, data, { flag: 'wx' });
}
if (!Buffer.from(readFileSync(dest[0])).equals(originalBytes)) {
  stop('Disk verification failed: output is not identical to the input.');
}
console.log('PASS: v115 native file round-trip, validation and lint');
console.log('PASS: 477 blocks, 657 connections, no unreachable blocks');
console.log('PASS: SHA-256, presets, exclusions and history feature checks');
console.log('PASS: release .flo byte-for-byte IDENTICAL to user-tested v3.6.11');
console.log(`RELEASE: ${dest[0]}`);
console.log(`SHA256: ${checksum}`);
console.log('EXTRA: read-only block map, audit report, checksum and release notes');
