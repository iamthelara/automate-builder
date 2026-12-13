/**
 * Smart File Organizer Pro — safe, pruned, breadth-first directory scanner v3.1.1.
 *
 * Input: native v115 SmartOrganizer-EXCLUSION-PREFLIGHT-TEST.flo
 *        (requires working hierarchical exclusions + preflight).
 * Output: SmartOrganizer-PRUNED-SCAN-TEST.flo beside input. Never overwrites.
 *
 * No file move, Undo, journal, or original exclusion-browser operation is changed.
 * The old recursive File list is retained for NON-recursive mode only. In
 * recursive mode, direct children are enumerated one folder at a time, and
 * excluded/protected subtrees are pruned BEFORE their files are enumerated.
 *
 * Test with disposable files; native lint checks cannot simulate Android FS.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const supplied = process.argv[2];
if (!supplied || !supplied.toLowerCase().endsWith('.flo') || !existsSync(supplied)) {
  throw new Error('Usage: tsx SmartOrganizer_Pruned_Scan_v3.ts "C:\\...\\SmartOrganizer-EXCLUSION-PREFLIGHT-TEST.flo"');
}
const input = resolve(supplied);
const output = join(dirname(input), 'SmartOrganizer-PRUNED-SCAN-v3_1-TEST.flo');
if (existsSync(output)) throw new Error('Refusing to overwrite existing output: ' + output);
const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
if (model.version !== 115 || model.blocks.length < 150 || model.blocks.length > 250) {
  throw new Error(`Expected tested hierarchical/preflight native flow v115, ~150-250 blocks; got v${model.version}, ${model.blocks.length} blocks.`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Unedited native input failed byte-exact round trip. No changes made.');
}
const beforeBlocks = model.blocks.length;
const beforeConnections = model.connections.length;
const beforeMoves = model.blocks.filter(b => b.typeId === 1067).length;
const beforeWrites = model.blocks.filter(b => b.typeId === 1070).length;
const r = (x: unknown) => x == null ? '' : renderExpression(x as never);
const one = (type: number, pred: (b: Block) => boolean, label: string): Block => {
  const found = model.blocks.filter(b => b.typeId === type && pred(b));
  if (found.length !== 1) throw new Error(`${label}: expected exactly one block; found ${found.length}. No changes made.`);
  return found[0];
};
function setExpr(b: Block, key: string, expr: string) {
  if (fieldKind(b.typeId, key) !== 'expression') throw new Error(`#${b.id}.${key} is not an expression input`);
  b.raw[key] = parseExpression(expr);
}
function setVar(b: Block, key: string, name: string) {
  if (fieldKind(b.typeId, key) !== 'variable') throw new Error(`#${b.id}.${key} is not a variable output`);
  b.raw[key] = variableRef(name);
}
function add(type: number, x: number, y: number,
             fields: Record<string,string> = {}, outs: Record<string,string> = {}): Block {
  const b = createBlock(model, type, x, y);
  for (const [k,v] of Object.entries(fields)) setExpr(b,k,v);
  for (const [k,v] of Object.entries(outs)) setVar(b,k,v);
  return b;
}
function target(b: Block, port: string): string | undefined {
  return model.connections.find(c => c.from === b.id && c.port === port)?.to;
}
const assign = (name: string, val: string, x: number, y: number) =>
  add(1012,x,y,{value:val},{variable:name});
const decide = (expr: string, x: number, y: number) =>
  add(1058,x,y,{expression:expr});
const arrayAdd = (varName: string, value: string, x: number, y: number) =>
  add(1009,x,y,{value},{varArray:varName});
const each = (container: string, outName: string, x: number, y: number) =>
  add(1073,x,y,{container},{varEntryValue:outName});
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new Error(why);
}

const main = one(1052,b=>r(b.raw.varSelectedIndices)==='mainMenuSelection','home menu');
const scan = one(1064,b=>r(b.raw.varFiles)==='allFiles','original sorting File list');
check(r(scan.raw.path)==='sourceFolder',`Sorting scan path unexpectedly changed: ${r(scan.raw.path)}`);
check(r(scan.raw.recursive)==='recursiveMode',`Sorting scan recursion unexpectedly changed: ${r(scan.raw.recursive)}`);
const nextAfterScan = target(scan,'onComplete');
check(nextAfterScan && model.blocks.some(b=>b.id===nextAfterScan), 'Missing original file-planning loop after the File list.');
const scanIncoming = model.connections.filter(c=>c.to===scan.id);
check(scanIncoming.length===1, `Expected one edge into sorting File list; found ${scanIncoming.length}.`);
const preflight = one(1053,b=>r(b.raw.title).includes('Exclusion preflight'), 'exclusion review dialog');
check(target(preflight,'onPositive')===scan.id, 'Exclusion preflight no longer connects directly to the original scan.');
const folderBrowser = one(1064,b=>r(b.raw.varFiles)==='directoryPaths','hierarchical browser');
check(r(folderBrowser.raw.recursive)==='0', 'Expected nonrecursive exclusion folder picker.');
const originalBrowserAssignments = model.blocks.filter(
  b => b.typeId === 1012 && r(b.raw.variable) === 'excludeBrowsePath'
);
check(originalBrowserAssignments.length >= 3,
      `Multi-level exclusion browser incomplete: expected init/enter/up assignments, found ${originalBrowserAssignments.length}.`);
const originalBrowserIds = new Set(originalBrowserAssignments.map(b => b.id));
check(!model.blocks.some(b=>b.typeId===1012 && r(b.raw.variable)==='scanQueue'),
      'Pruned scanner appears already installed.');

// Deliberate, conservative defaults.  Sorting files in the internal storage
// root must not recurse into Android/media/app/private storage by accident.
// Ordinary subfolders of Download remain navigable unless checked by user.
const protectedCategoryNames = [
  'documents','images','videos','audio','spreadsheets','presentations',
  'archives','applications','ebooks','e-books','code','fonts',
  'no extension','unknown extensions','others','other','subtitles',
  'databases','design','configurations','disk images','backups',
  'torrents','duplicates','smartorganizer','automation','widgets',
  'vpn','certificates','audio presets'
];
const protectedRootNames = [
  'android','dcim','pictures','movies','music','alarms','ringtones',
  'notifications','podcasts','audiobooks','recordings'
];

// Keep original File list for non-recursive source scans, but *never* let it
// enumerate recursively. Recursive mode goes through the BFS walker below.
setExpr(scan,'recursive','0');

// SECOND safety gate specifically for the storage root. The existing preflight
// still displays/checks all selected exclusion paths before this gate.
const X = scan.x-90, Y=scan.y-5;
const isStorageRoot = decide('replaceAll(sourceFolder, "/+$", "") = storage("primary")',X,Y);
const rootConsent = add(1053,X+9,Y+3,{
  startActivity:'1', title:'"SAFETY | Full internal storage"',
  message:'"You selected the entire internal storage. This may scan thousands of files.\\n\\nProtected folders (Android, DCIM, app folders, already-organized categories) will not be entered. Selected exclusions will be pruned.\\n\\nContinue with a limited, one-folder-at-a-time scan?"',
  positive:'"Continue safely"', negative:'"Cancel"'
});
connect(model,scanIncoming[0].from,scanIncoming[0].port,isStorageRoot.id);
connect(model,isStorageRoot.id,'onPositive',rootConsent.id);
connect(model,rootConsent.id,'onNegative',main.id);

// Initialize the queue, indexes and statistics. All branches execute this
// initialization: recursive BFS and the existing nonrecursive scan.
const initQueue=assign('scanQueue','[sourceFolder]',X+20,Y+8);
const initCursor=assign('scanCursor','0',X+20,Y+14);
const initFiles=assign('allFiles','[]',X+20,Y+20);
const initVisited=assign('scanDirsVisited','0',X+20,Y+26);
const initExcluded=assign('scanPrunedExcluded','0',X+20,Y+32);
const initProtected=assign('scanPrunedProtected','0',X+20,Y+38);
const initMode=decide('recursiveMode = 1',X+20,Y+44);
connect(model,isStorageRoot.id,'onNegative',initQueue.id);
connect(model,rootConsent.id,'onPositive',initQueue.id);
for (const [a,b] of [[initQueue,initCursor],[initCursor,initFiles],[initFiles,initVisited],
                      [initVisited,initExcluded],[initExcluded,initProtected],[initProtected,initMode]] as const) {
  connect(model,a.id,'onComplete',b.id);
}

// NON-RECURSIVE: existing File list restricted to the immediate source dir.
const nonrecVisit=assign('scanDirsVisited','1',scan.x+12,scan.y+8);
connect(model,initMode.id,'onNegative',scan.id);
connect(model,scan.id,'onComplete',nonrecVisit.id);
connect(model,nonrecVisit.id,'onComplete',nextAfterScan);

// RECURSIVE: safety quotas before every directory (abort before any moves).
// Increasing them requires an explicit code edit, not a silent unbounded scan.
const tooLarge=decide('#scanQueue > 5000 || #allFiles > 20000',X+45,Y+15);
const abort=add(1335,X+60,Y+15,{
  startActivity:'1',title:'"Scan limit reached | sorting cancelled"',
  message:'"The safety limit was reached BEFORE moving files.\\n\\nPending folders: " ++ #scanQueue ++ "\\nFiles collected: " ++ #allFiles ++ "\\n\\nChoose a smaller source or exclude more directories. No files have been moved in this session."'
});
connect(model,initMode.id,'onPositive',tooLarge.id);
connect(model,tooLarge.id,'onPositive',abort.id);
connect(model,abort.id,'onComplete',main.id);
const moreDirs=decide('scanCursor < #scanQueue',X+60,Y+22);
connect(model,tooLarge.id,'onNegative',moreDirs.id);
connect(model,moreDirs.id,'onNegative',nextAfterScan);

// Take next directory; increment cursor before enumerating it.
const current=assign('scanCurrentFolder','scanQueue[scanCursor]',X+60,Y+29);
const advance=assign('scanCursor','scanCursor + 1',X+60,Y+35);
const visited=assign('scanDirsVisited','scanDirsVisited + 1',X+60,Y+41);
connect(model,moreDirs.id,'onPositive',current.id);
connect(model,current.id,'onComplete',advance.id);
connect(model,advance.id,'onComplete',visited.id);

// Enumerate immediate child DIRECTORIES, never their contents yet.
const children=add(1064,X+60,Y+48,{path:'scanCurrentFolder',types:'2',recursive:'0'},
                   {varFiles:'scanChildFolders'});
const dirsEach=each('scanChildFolders','scanChildFolder',X+60,Y+54);
connect(model,visited.id,'onComplete',children.id);
connect(model,children.id,'onComplete',dirsEach.id);

// Prune already-organized category directories and sensitive system roots
// BEFORE opening the directory. Hidden subfolders are also left alone.
const name='lowerCase(split(scanChildFolder, "/")[-1])';
const protectExpr =
  `contains(${JSON.stringify(protectedCategoryNames)}, ${name}) || ` +
  `(replaceAll(sourceFolder, "/+$", "") = storage("primary") && ` +
  `scanCurrentFolder = sourceFolder && contains(${JSON.stringify(protectedRootNames)}, ${name})) || ` +
  `substr(${name}, 0, 1) = "."`;
const protect=decide(protectExpr,X+80,Y+54);
const protectCount=assign('scanPrunedProtected','scanPrunedProtected + 1',X+96,Y+54);
connect(model,dirsEach.id,'onEachElement',protect.id);
connect(model,protect.id,'onPositive',protectCount.id);
connect(model,protectCount.id,'onComplete',dirsEach.id);

// Match explicit excluded directories, including ancestor paths. Use an
// inner For each over excludedFolders only for DIRECTORIES (not every file).
const clearMatch=assign('scanChildExcluded','0',X+80,Y+61);
const excludesEach=each('excludedFolders','scanExcludeFolder',X+80,Y+67);
const isExcluded=decide(
  'scanChildFolder = scanExcludeFolder || ' +
  'substr(scanChildFolder, 0, #scanExcludeFolder + 1) = scanExcludeFolder ++ "/"',
  X+100,Y+67);
const foundMatch=assign('scanChildExcluded','1',X+114,Y+67);
const matched=decide('scanChildExcluded = 1',X+80,Y+75);
const excludedCount=assign('scanPrunedExcluded','scanPrunedExcluded + 1',X+98,Y+75);
const queueChild=arrayAdd('scanQueue','scanChildFolder',X+98,Y+82);
connect(model,protect.id,'onNegative',clearMatch.id);
connect(model,clearMatch.id,'onComplete',excludesEach.id);
connect(model,excludesEach.id,'onEachElement',isExcluded.id);
connect(model,isExcluded.id,'onPositive',foundMatch.id);
connect(model,isExcluded.id,'onNegative',excludesEach.id);
connect(model,foundMatch.id,'onComplete',excludesEach.id);
connect(model,excludesEach.id,'onComplete',matched.id);
connect(model,matched.id,'onPositive',excludedCount.id);
connect(model,excludedCount.id,'onComplete',dirsEach.id);
connect(model,matched.id,'onNegative',queueChild.id);
connect(model,queueChild.id,'onComplete',dirsEach.id);

// List only the *current* directory's files. Already-pruned directories are
// never opened. Never collect dotfiles; they are often app metadata.
const localFiles=add(1064,X+60,Y+88,{path:'scanCurrentFolder',types:'1',recursive:'0'},
                    {varFiles:'scanLocalFiles'});
const filesEach=each('scanLocalFiles','scanLocalFile',X+60,Y+94);
const hiddenFile=decide('substr(split(scanLocalFile, "/")[-1], 0, 1) = "."',X+80,Y+94);
const appendFile=arrayAdd('allFiles','scanLocalFile',X+97,Y+94);
connect(model,dirsEach.id,'onComplete',localFiles.id);
connect(model,localFiles.id,'onComplete',filesEach.id);
connect(model,filesEach.id,'onEachElement',hiddenFile.id);
connect(model,hiddenFile.id,'onPositive',filesEach.id);
connect(model,hiddenFile.id,'onNegative',appendFile.id);
connect(model,appendFile.id,'onComplete',filesEach.id);
connect(model,filesEach.id,'onComplete',tooLarge.id);

// Extend the EXISTING final confirmation, after planning is complete; display
// the difference between enumerated files and pruned/previously sorted paths.
const previews=model.blocks.filter(b=>b.typeId===1053 &&
  (r(b.raw.title).includes('Confirm file moves') || r(b.raw.title).includes('Smart Organizer - Preview')));
check(previews.length===1,`Expected a single final sorting preview, found ${previews.length}.`);
const preview=previews[0];
setExpr(preview,'title','"REVIEW | Sorting plan"');
setExpr(preview,'message',String.raw`"SOURCE: " ++ sourceFolder ++ "\n\nFolders scanned: " ++ scanDirsVisited ++ "\nExcluded directory trees: " ++ scanPrunedExcluded ++ "\nProtected directory trees: " ++ scanPrunedProtected ++ "\nFiles enumerated: " ++ #allFiles ++ "\nFiles skipped during planning: " ++ skippedCount ++ "\nMoves planned: " ++ plannedCount ++ "\nNaming: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++ "\n\nExcluded and protected folders were not entered. No files have been moved yet.\n\nStart the listed moves?"`);

// Verify before export and after reload; don't rely only on expected block
// counts, but ensure all existing move/journal/Undo blocks remain intact.
const added = model.blocks.length - beforeBlocks;
const linksAdded = model.connections.length - beforeConnections;
const errors=validateModel(model);
if (errors.length) throw new Error('Model validation failed:\n'+errors.join('\n'));
const findings=lintFlow(model);
if (findings.length) throw new Error('Lint findings before export:\n'+formatFindings(findings));
const result=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(result));
if (reload.blocks.length!==model.blocks.length ||
    reload.connections.length!==model.connections.length ||
    reload.version!==115 ||
    reload.blocks.filter(b=>b.typeId===1067).length!==beforeMoves ||
    reload.blocks.filter(b=>b.typeId===1070).length!==beforeWrites) {
  throw new Error('Round-trip changed native blocks, links, file moves or journal operations. No output saved.');
}
const reloadErrors=validateModel(reload), reloadLint=lintFlow(reload);
if (reloadErrors.length || reloadLint.length) {
  throw new Error('Reload findings:\n'+reloadErrors.join('\n')+'\n'+formatFindings(reloadLint));
}
const reread=(type: number, predicate:(b:Block)=>boolean) =>
  reload.blocks.filter(b=>b.typeId===type && predicate(b));
check(reread(1064,b=>r(b.raw.varFiles)==='allFiles').length===1,'Missing nonrecursive File list');
check(reread(1012,b=>r(b.raw.variable)==='scanQueue').length===1,'Missing new BFS scan queue');
const restoredBrowserAssignments = reread(1012,b=>r(b.raw.variable)==='excludeBrowsePath');
check(
  restoredBrowserAssignments.length === originalBrowserIds.size &&
  restoredBrowserAssignments.every(b => originalBrowserIds.has(b.id)),
  `Hierarchical exclusion browser changed during export: expected IDs ${[...originalBrowserIds].join(', ')}, ` +
  `found IDs ${restoredBrowserAssignments.map(b=>b.id).join(', ')}.`
);
check(reread(1053,b=>r(b.raw.title).includes('Exclusion preflight')).length===1,'Exclusion review lost');
writeFileSync(output,result,{flag:'wx'});
console.log('SUCCESS:',output);
console.log(`Native FLO v${reload.version}; ${reload.blocks.length} blocks (+${added}), ${reload.connections.length} links (+${linksAdded}).`);
console.log('Validation: 0 errors / 0 warnings / 0 unreadable.');
console.log('Recursive scan: prunes excluded/protected directories before listing their files.');
console.log('Nonrecursive scan: single-level File list. Root selection: extra confirmation.');
console.log('Safety limits: 5000 queued folders or 20000 collected files; abort before any file move.');
console.log('Existing sorting, Undo, journal and folder-browser logic preserved. TEST WITH DISPOSABLE FILES ONLY.');
