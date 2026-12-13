/**
 * Smart File Organizer Pro — v3.6.1 NONBLOCKING FIX to the user's v3.4 native flow.
 * Option 06: Find content-identical duplicates in a chosen folder (recursive),
 * keep first original, move extra copies under <selected>/Duplicates/<relative path>.
 * SHA-256 is obtained through Android's unprivileged /system/bin/sha256sum.
 * Two-pass SIZE -> HASH detection avoids hashing every file when sizes differ.
 * No content is deleted. Move is optional after the complete preview; aborts
 * at 5,000 listed files. Move journals use existing PENDING/COMPLETED structure.
 *
 * Run from AutomateWebBuilder repo with tsx; input = v3.4 TEST .flo, output next
 * to input. Refuses overwrites, invalid flows, and unexpected v3.4 menu wiring.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { toModel, fromModel, validateModel, createBlock, connect, type Block } from './src/flo/model';
import { parseExpression } from './src/flo/exprparse';
import { renderExpression, variableRef } from './src/flo/expr';
import { fieldKind } from './src/flo/blocks';
import { lintFlow, formatFindings } from './src/flo/lint';

const arg=process.argv[2];
if(!arg || !arg.toLowerCase().endsWith('.flo') || !existsSync(arg))
  throw new Error('Usage: tsx SmartOrganizer_v3_6_Consolidated.ts "C:\\...\\SmartOrganizer-v3_4-MOVE-ORGANIZE-TEST.flo"');
const input=resolve(arg);
const output=join(dirname(input),'SmartOrganizer-v3_6_1-NONBLOCKING-TEST.flo');
if(existsSync(output)) throw new Error('Output exists: '+output+'; not overwriting');
const bytes=Buffer.from(readFileSync(input));
const model=toModel(new Uint8Array(bytes));
if(model.version!==115 || model.blocks.length<230 || model.blocks.length>400)
  throw new Error('Expected v3.4 native flow v115 with 230–400 blocks, got v'+model.version+' / '+model.blocks.length);
if(!bytes.equals(Buffer.from(fromModel(model)))) throw new Error('Original FLO is not byte-exact roundtrippable');
const b0=model.blocks.length, c0=model.connections.length;
const show=(v:unknown)=>v==null?'':renderExpression(v as never);
function check(x:unknown,msg:string):asserts x {if(!x)throw new Error(msg+'; input unchanged');}
function one(t:number,p:(b:Block)=>boolean,desc:string):Block {
 const hits=model.blocks.filter(b=>b.typeId===t&&p(b));
 check(hits.length===1,`${desc}: expected 1 block, found ${hits.length}`); return hits[0];
}
function target(b:Block,port:string):string|undefined {
 return model.connections.find(e=>e.from===b.id&&e.port===port)?.to;
}
function setE(b:Block,k:string,e:string):void {
 check(fieldKind(b.typeId,k)==='expression',`#${b.id}.${k} is not expression field`);
 b.raw[k]=parseExpression(e);
}
function setV(b:Block,k:string,v:string):void {
 check(fieldKind(b.typeId,k)==='variable',`#${b.id}.${k} is not variable field`);
 b.raw[k]=variableRef(v);
}
function add(t:number,x:number,y:number,fields:Record<string,string>={},out:Record<string,string>={}):Block {
 const b=createBlock(model,t,x,y);
 for(const [k,v] of Object.entries(fields))setE(b,k,v);
 for(const [k,v] of Object.entries(out))setV(b,k,v);
 return b;
}
const assign=(v:string,e:string,x:number,y:number)=>add(1012,x,y,{value:e},{variable:v});
const dec=(e:string,x:number,y:number)=>add(1058,x,y,{expression:e});
const each=(arr:string,v:string,x:number,y:number)=>add(1073,x,y,{container:arr},{varEntryValue:v});
const push=(arr:string,e:string,x:number,y:number)=>add(1009,x,y,{value:e},{varArray:arr});
const put=(dict:string,key:string,value:string,x:number,y:number)=>
  add(1055,x,y,{key,value},{varDictionary:dict});
const message=(title:string,body:string,x:number,y:number)=>add(1335,x,y,
 {startActivity:'1',title:JSON.stringify(title),message:body});
const confirm=(title:string,body:string,x:number,y:number)=>add(1053,x,y,
 {startActivity:'1',title:JSON.stringify(title),message:body,positive:'"MOVE DUPLICATES"',negative:'"CANCEL"'});
const link=(a:Block,port:string,b:Block)=>connect(model,a.id,port,b.id);

const home=one(1052,b=>show(b.raw.varSelectedIndices)==='mainMenuSelection','home menu');
const undo=one(1058,b=>show(b.raw.expression).replace(/\s/g,'')==='mainMenuSelection[0]=2','option 03');
const tools=one(1058,b=>show(b.raw.expression).replace(/\s/g,'')==='mainMenuSelection[0]=4','option 05');
const noTools=target(tools,'onNegative');
check(noTools,'Tools NO continuation absent');
check(show(home.raw.choiceTitles).includes('05 | Tools & safety') &&
      show(home.raw.choiceTitles).includes('02 | Move & organize'), 'not the expected v3.4 five-menu flow');
check(!show(home.raw.choiceTitles).includes('06 |'), 'option 06 already exists');
check(model.blocks.some(b=>b.id===noTools),'Tools NO destination missing');
const normalMoves=model.blocks.filter(b=>b.typeId===1067).map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath),show(b.raw.recursive)].join('|')).sort();
const originalWrites=model.blocks.filter(b=>b.typeId===1070).map(b=>[b.id,show(b.raw.targetFile),show(b.raw.content),show(b.raw.append)].join('|')).sort();
const browserIds=model.blocks.filter(b=>b.typeId===1012&&show(b.raw.variable)==='excludeBrowsePath').map(b=>b.id).sort();
check(browserIds.length>=3,'hierarchical exclusion browser missing');
check(model.blocks.some(b=>b.typeId===1012&&show(b.raw.variable)==='organizeAction'),'v3.4 menu02 missing');

// The existing five menu indices remain unchanged; new sixth item gets index 5.
setE(home,'choiceTitles',JSON.stringify([
 '01 | Organize files','02 | Move & organize','03 | Undo previous sorting',
 '04 | View sorting history','05 | Tools & safety','06 | Find duplicates'
]));
setE(home,'choiceDescriptions',JSON.stringify([
 'Sort within the selected source','Choose another destination and processing scope',
 'Restore a previous sorting session','Inspect history journals',
 'Saved setups and safety information',
 'Scan selected folder and subfolders; collect SHA-256-verified extra copies'
]));
setE(home,'sort','0');
const X=home.x+260,Y=home.y+75;
const newChoice=dec('mainMenuSelection[0] = 5',X,Y);
link(tools,'onNegative',newChoice);
connect(model,newChoice.id,'onNegative',noTools);
const picker=add(1068,X+15,Y,{startActivity:'1',types:'2',writable:'1'},
 {varPickedPath:'dupRoot'});
link(newChoice,'onPositive',picker);
link(picker,'onNegative',home);

// Never recursively scan all of primary storage, organizer history, or Android
// system folders in this first release. A subfolder such as Download is fine.
const invalid=dec('dupRoot = storage("primary") || dupRoot = storage("primary", "SmartOrganizer") || '
 +'substr(dupRoot, 0, #storage("primary", "SmartOrganizer") + 1) = storage("primary", "SmartOrganizer") ++ "/" || '
 +'dupRoot = storage("primary", "Android") || '
 +'substr(dupRoot, 0, #storage("primary", "Android") + 1) = storage("primary", "Android") ++ "/"',X+30,Y);
const badRoot=message('Select a smaller folder',
 '"Choose Download, Documents, or another ordinary folder. This duplicate scanner does not process the whole internal-storage root or protected Android/SmartOrganizer directories. No changes were made."',X+45,Y);
link(picker,'onPositive',invalid);
link(invalid,'onPositive',badRoot);link(badRoot,'onComplete',home);

const intro=confirm('06 | Content duplicate scanner',
 '"Folder: " ++ dupRoot ++ "\\n\\nScan all nested subfolders and compare SAME-SIZE files by their SHA-256 content hash. Keep one original. Move only additional identical copies to Duplicates/<relative original path>, and only after reviewing the results. Existing Duplicates content is not scanned.\\n\\nA full scan can use battery and read storage. Begin?"',X+45,Y+10);
// This first confirmation says Begin/CANCEL rather than MOVE yet.
setE(intro,'positive','"SCAN FILES"');
link(invalid,'onNegative',intro);link(intro,'onNegative',home);
// Reuse an already-existing Duplicates bin in the selected source, even when
// it is spelled with different capitalization. Do NOT create one at scan time.
const defaultDupBin=assign('dupBinRoot','dupRoot ++ "/Duplicates"',X+48,Y+16);
const listDupRootDirs=add(1064,X+52,Y+16,
  {path:'dupRoot',types:'2',recursive:'0'},{varFiles:'dupRootDirEntries'});
const dupRootDirLoop=each('dupRootDirEntries','dupRootDirEntry',X+57,Y+16);
const isDupRootDir=dec('lowerCase(split(dupRootDirEntry, "/")[-1]) = "duplicates"',X+62,Y+16);
const pickDupRootDir=assign('dupBinRoot','dupRootDirEntry',X+67,Y+16);
link(intro,'onPositive',defaultDupBin);
link(defaultDupBin,'onComplete',listDupRootDirs);
link(listDupRootDirs,'onComplete',dupRootDirLoop);
link(dupRootDirLoop,'onEachElement',isDupRootDir);
link(isDupRootDir,'onPositive',pickDupRootDir);
link(isDupRootDir,'onNegative',dupRootDirLoop);
link(pickDupRootDir,'onComplete',dupRootDirLoop);

const initKeys:[string,string][]=[
 ['dupSizeCounts','{}'],['dupHashes','{}'],['dupCandidates','[]'],
 ['dupDestinations','[]'],['dupCandidateSizes','[]'],['dupCandidateTimes','[]'],['dupCandidateHashes','[]'],['dupPreviewText','""'],
 ['dupHashFailures','0'],['dupTargetConflicts','0'],['dupCandidatesBytes','0'],
 ['dupFileIndex','0'],['dupMovedCount','0'],['dupSkippedMoved','0']
];
let previous:Block=dupRootDirLoop;
initKeys.forEach(([v,e],i)=>{const b=assign(v,e,X+55,Y+17+i*5);
 link(previous,'onComplete',b);previous=b;});
const list=add(1064,X+85,Y+80,{path:'dupRoot',types:'1',recursive:'1'},
 {varFiles:'dupFiles'});
link(previous,'onComplete',list);
const sortFiles=assign('dupFiles','sort(dupFiles)',X+99,Y+80);
link(list,'onComplete',sortFiles);
const countLimit=dec('#dupFiles > 5000',X+112,Y+80);
const abort=message('Duplicate scan safety limit',
 '"Scanned list has " ++ #dupFiles ++ " files. Limit is 5000. Choose a smaller folder. Nothing has moved."',X+130,Y+80);
link(sortFiles,'onComplete',countLimit);link(countLimit,'onPositive',abort);link(abort,'onComplete',home);
const pass1=each('dupFiles','dupCurrent',X+140,Y+90);
link(countLimit,'onNegative',pass1);
const notSkip=(f:string)=>
  `substr(${f}, 0, #dupBinRoot + 1) = dupBinRoot ++ "/" || `+
  `${f} = dupBinRoot || `+
  `contains(lowerCase(${f}), "/duplicates/") || contains(lowerCase(${f}), "/ytdlnis/") || `+
  `substr(${f}, 0, #storage("primary", "SmartOrganizer") + 1) = storage("primary", "SmartOrganizer") ++ "/"`;
const excluded1=dec(notSkip('dupCurrent'),X+151,Y+91);
link(pass1,'onEachElement',excluded1);link(excluded1,'onPositive',pass1);
const stat1=add(1174,X+161,Y+94,{path:'dupCurrent'},{varType:'dupFileType',varSize:'dupBytes'});
link(excluded1,'onNegative',stat1);link(stat1,'onNegative',pass1);
const isFile1=dec('dupFileType = 1',X+172,Y+96);
link(stat1,'onPositive',isFile1);link(isFile1,'onNegative',pass1);
const cnt=put('dupSizeCounts','"" ++ dupBytes',
 '(contains(dupSizeCounts, "" ++ dupBytes) ? dupSizeCounts["" ++ dupBytes] : 0) + 1',X+187,Y+99);
link(isFile1,'onPositive',cnt);link(cnt,'onComplete',pass1);

// Pass 2: hash only files with a size shared by at least two files.
const pass2=each('dupFiles','dupCurrent',X+200,Y+90);
link(pass1,'onComplete',pass2);
const excluded2=dec(notSkip('dupCurrent'),X+210,Y+90);
link(pass2,'onEachElement',excluded2);link(excluded2,'onPositive',pass2);
const stat2=add(1174,X+220,Y+90,{path:'dupCurrent'},
 {varType:'dupFileType',varSize:'dupBytes',varLastModified:'dupMtime'});
link(excluded2,'onNegative',stat2);link(stat2,'onNegative',pass2);
const candidateSize=dec('dupFileType = 1 && contains(dupSizeCounts, "" ++ dupBytes) && dupSizeCounts["" ++ dupBytes] > 1',X+232,Y+90);
link(stat2,'onPositive',candidateSize);link(stat2,'onNegative',pass2);
link(candidateSize,'onNegative',pass2);
const shell=add(1159,X+246,Y+88,
 {command:'"/system/bin/sha256sum " ++ cliEncode(dupCurrent)'},
 {varStdout:'dupHashOut',varStderr:'dupHashErr',varExitCode:'dupHashExit'});
link(candidateSize,'onPositive',shell);
const validHash=dec('dupHashExit = 0 && matches(substr(dupHashOut, 0, 64), "^[0-9a-fA-F]{64}$") != null',X+260,Y+88);
link(shell,'onComplete',validHash);
const hashFailed=assign('dupHashFailures','dupHashFailures + 1',X+271,Y+100);
link(validHash,'onNegative',hashFailed);link(hashFailed,'onComplete',pass2);
const digest=assign('dupDigest','lowerCase(substr(dupHashOut, 0, 64))',X+280,Y+88);
link(validHash,'onPositive',digest);
const seen=dec('contains(dupHashes, dupDigest)',X+292,Y+88);
link(digest,'onComplete',seen);
const keep=put('dupHashes','dupDigest','dupCurrent',X+301,Y+100);
link(seen,'onNegative',keep);link(keep,'onComplete',pass2);
// Content duplicate. Mirror the path relative to the source under Duplicates.
const targetPath=assign('dupPlannedTarget',
 'dupBinRoot ++ "/" ++ substr(dupCurrent, #dupRoot + 1)',X+311,Y+87);
link(seen,'onPositive',targetPath);
const targetOccupied=add(1174,X+328,Y+87,{path:'dupPlannedTarget'});
link(targetPath,'onComplete',targetOccupied);
const conflictInc=assign('dupTargetConflicts','dupTargetConflicts + 1',X+341,Y+102);
link(targetOccupied,'onPositive',conflictInc);link(conflictInc,'onComplete',pass2);
const addSource=push('dupCandidates','dupCurrent',X+345,Y+82);
link(targetOccupied,'onNegative',addSource);
const addDest=push('dupDestinations','dupPlannedTarget',X+356,Y+84);
link(addSource,'onComplete',addDest);
const addBytes=push('dupCandidateSizes','dupBytes',X+367,Y+86);
link(addDest,'onComplete',addBytes);
const addTime=push('dupCandidateTimes','dupMtime',X+369,Y+88);
link(addBytes,'onComplete',addTime);
const addHash=push('dupCandidateHashes','dupDigest',X+376,Y+87);
link(addTime,'onComplete',addHash);
const totalBytes=assign('dupCandidatesBytes','dupCandidatesBytes + dupBytes',X+377,Y+88);
link(addHash,'onComplete',totalBytes);
const sampleGate=dec('#dupCandidates <= 6',X+388,Y+90);
const sampleAdd=assign('dupPreviewText','dupPreviewText ++ "\\n" ++ dupCurrent ++ " -> " ++ dupPlannedTarget',X+389,Y+98);
link(totalBytes,'onComplete',sampleGate);
link(sampleGate,'onPositive',sampleAdd);link(sampleAdd,'onComplete',pass2);
link(sampleGate,'onNegative',pass2);

const results=confirm('06 | Verified duplicates — review',
 '"SOURCE: " ++ dupRoot ++ "\\nFiles listed: " ++ #dupFiles ++ '
 +'"\\nCONFIRMED EXTRA COPIES: " ++ #dupCandidates ++ "\\nBytes in extra copies: " ++ sizeFormat(dupCandidatesBytes) ++ '
 +'"\\nUnreadable/hash failures: " ++ dupHashFailures ++ "\\nExisting target conflicts skipped: " ++ dupTargetConflicts ++ '
 +'"\\n\\nEXAMPLES (up to 6):" ++ dupPreviewText ++ "\\n\\nKeep one original per SHA-256 hash. Move verified extra copies into: " ++ dupBinRoot ++ "/\\n\\nRelative subfolders are preserved. Move them now?"',
 X+395,Y+85);
link(pass2,'onComplete',results);
const noDuplicates=message('Duplicate scan complete',
 '"No moves performed. Confirmed extra copies: " ++ #dupCandidates ++ ". Existing target conflicts: " ++ dupTargetConflicts ++ ". Hash failures: " ++ dupHashFailures',X+410,Y+95);
link(results,'onNegative',home);
const anything=dec('#dupCandidates > 0',X+412,Y+85);
link(results,'onPositive',anything);link(anything,'onNegative',noDuplicates);link(noDuplicates,'onComplete',home);

// New journal format compatible with the already-installed History/Undo:
// PENDING row before File move; COMPLETED row after. This makes recovery
// possible even if a failure occurs during one file transfer.
const history=assign('dupHistoryFolder','storage("primary", "SmartOrganizer/History")',X+430,Y+86);
link(anything,'onPositive',history);
const makeHist=add(1066,X+442,Y+86,{path:'dupHistoryFolder'});
link(history,'onComplete',makeHist);
const id=assign('dupSessionId',
 '"session_" ++ dateFormat(Now, "yyyy-MM-dd_HH-mm-ss") ++ "_dup_" ++ replaceAll(split(dupRoot, "/")[-1], "[^A-Za-z0-9_-]", "_") ++ "_" ++ substr(uuid4(), 0, 8)',X+455,Y+86);
link(makeHist,'onComplete',id);
const journal=assign('dupJournalPath','dupHistoryFolder ++ "/" ++ dupSessionId ++ ".jsonl"',X+469,Y+86);
link(id,'onComplete',journal);
const loop=each('dupCandidates','dupMoveSource',X+480,Y+86);
link(journal,'onComplete',loop);
const getTarget=assign('dupMoveTarget','dupDestinations[dupFileIndex]',X+494,Y+87);
link(loop,'onEachElement',getTarget);
const retestSource=add(1174,X+507,Y+87,{path:'dupMoveSource'},
 {varType:'dupActualType',varSize:'dupActualSize',varLastModified:'dupActualMtime'});
link(getTarget,'onComplete',retestSource);
const skipMove=assign('dupSkippedMoved','dupSkippedMoved + 1',X+522,Y+102);
const nextIndex=assign('dupFileIndex','dupFileIndex + 1',X+534,Y+106);
link(skipMove,'onComplete',nextIndex);link(nextIndex,'onComplete',loop);
link(retestSource,'onNegative',skipMove);
const sameSize=dec('dupActualType = 1 && dupActualSize = dupCandidateSizes[dupFileIndex] && dupActualMtime = dupCandidateTimes[dupFileIndex]',X+520,Y+88);
link(retestSource,'onPositive',sameSize);link(sameSize,'onNegative',skipMove);
// Rehash immediately before File move; a size+mtime match alone is not
// sufficient if another app rewrote the file while the scan was running.
const hashAgain=add(1159,X+527,Y+88,
  {command:'"/system/bin/sha256sum " ++ cliEncode(dupMoveSource)'},
  {varStdout:'dupMoveHashOut',varStderr:'dupMoveHashErr',varExitCode:'dupMoveHashExit'});
const hashStillMatches=dec(
  'dupMoveHashExit = 0 && lowerCase(substr(dupMoveHashOut, 0, 64)) = dupCandidateHashes[dupFileIndex]',
  X+529,Y+93);
link(sameSize,'onPositive',hashAgain);
link(hashAgain,'onComplete',hashStillMatches);
link(hashStillMatches,'onNegative',skipMove);
const recheckDest=add(1174,X+532,Y+88,{path:'dupMoveTarget'});
link(hashStillMatches,'onPositive',recheckDest);link(recheckDest,'onPositive',skipMove);
const mkParent=add(1066,X+544,Y+88,{path:'replaceAll(dupMoveTarget, "/[^/]+$", "")'});
link(recheckDest,'onNegative',mkParent);
const pending=add(1070,X+559,Y+88,{
 targetFile:'dupJournalPath',append:'1',
 content:'jsonEncode(["PENDING", dupFileIndex, dupMoveSource, dupMoveTarget, dupActualSize, dupActualMtime]) ++ "\\n"'
});
link(mkParent,'onComplete',pending);
const mover=add(1067,X+570,Y+88,{sourcePath:'dupMoveSource',targetPath:'dupMoveTarget',recursive:'0'});
link(pending,'onComplete',mover);
const completed=add(1070,X+582,Y+88,{
 targetFile:'dupJournalPath',append:'1',
 content:'jsonEncode(["COMPLETED", dupFileIndex, dupMoveSource, dupMoveTarget, dupActualSize]) ++ "\\n"'
});
link(mover,'onComplete',completed);
const movedInc=assign('dupMovedCount','dupMovedCount + 1',X+595,Y+88);
link(completed,'onComplete',movedInc);link(movedInc,'onComplete',nextIndex);
const finish=message('06 | Duplicates collected',
 '"Finished. Verified extra copies moved: " ++ dupMovedCount ++ "\\nSkipped at move time: " ++ dupSkippedMoved ++ '
 +'"\\nFolder: " ++ dupBinRoot ++ "\\nUndo/history journal: " ++ dupJournalPath ++ '
 +'"\\n\\nUse 03 | Undo previous sorting to restore moved files."',X+611,Y+88);
link(loop,'onComplete',finish);link(finish,'onComplete',home);


// =====================================================================
// v3.6 — canonical categories, existing-folder alias reuse and app safety.
// This is ONE patch from the user's existing v3.4 flow: menu 06 above plus
// all naming/reuse fixes below. It does not modify existing on-disk folders.
// =====================================================================
const findById=(id:string|undefined, why:string):Block=>{
  const hit=model.blocks.find(b=>b.id===id);
  check(hit,`${why}: missing block #${id}`); return hit;
};
// Preserve the entire existing classifier. Canonicalize its output AFTER the
// extension classification, so even its unrecognized-file fallback survives.
const categoryAssign=one(1012,b=>show(b.raw.variable)==='category','category classifier');
const afterCategory=target(categoryAssign,'onComplete');
const sortedGuard=findById(afterCategory,'only-unsorted category guard');
check(sortedGuard.typeId===1058&&show(sortedGuard.raw.expression).includes('sortScope'),
 'Expected v3.4 unsorted-only guard connected to category classifier');
const folderCanonical:[string,string][]=[
  ['archives','Archives'],['audio','Audio'],['backups','Backups'],
  ['code','Code'],['documents','Documents'],['duplicates','Duplicates'],
  ['ebooks','E-Books'],['e-books','E-Books'],['images','Images'],
  ['no extension','No extension'],['others','Others'],['other','Others'],
  ['subtitles','Subtitles'],['unknown extensions','Unknown Extensions'],
  ['videos','Videos']
];
// Keep all other pre-existing specialist categories (e.g. Automation, VPN).
const canonExpression=folderCanonical.map(([key,value])=>
  `lowerCase(category) = ${JSON.stringify(key)} ? ${JSON.stringify(value)} : `).join('')+'category';
const normalizeCategory=assign('category',canonExpression,categoryAssign.x+11,categoryAssign.y-12);
link(categoryAssign,'onComplete',normalizeCategory);
link(normalizeCategory,'onComplete',sortedGuard);

// An already-categorized file is recognized by the normalized FIRST source
// directory name, independent of case and Ebooks/E-Books/No Extension spelling.
// Never regard a folder named Videos inside an unrelated parent as sorted.
const firstDir='lowerCase(split(substr(currentFile, #sourceFolder + 1), "/")[0])';
const sourceCategoryKey=`(${firstDir} = "ebooks" ? "e-books" : ${firstDir})`;
setE(sortedGuard,'expression',
  'sortScope = 0 && substr(currentFile, 0, #sourceFolder + 1) = sourceFolder ++ "/" && ' +
  `${sourceCategoryKey} = lowerCase(category)`);

// Root directory aliases are collected ONE time per organizing session,
// rather than hitting storage for every file being planned.
const sessionInit=one(1012,b=>show(b.raw.variable)==='sessionId','existing journal session initializer');
const afterSession=target(sessionInit,'onComplete');
check(afterSession,'session initialization has no continuation');
const existingNext=findById(afterSession,'session initialization continuation');
const aliasKey=(value:string)=>
  `(lowerCase(${value}) = "ebooks" ? "e-books" : lowerCase(${value}) = "other" ? "others" : lowerCase(${value}))`;
const resetAliases=assign('folderAliasMap','{}',sessionInit.x+7,sessionInit.y-12);
const listDestDirs=add(1064,sessionInit.x+14,sessionInit.y-12,
  {path:'destinationRoot',types:'2',recursive:'0'},{varFiles:'destExistingFolders'});
const sortDestDirs=assign('destExistingFolders','sort(destExistingFolders)',sessionInit.x+20,sessionInit.y-12);
const dirLoop=each('destExistingFolders','destExistingDir',sessionInit.x+25,sessionInit.y-12);
const keyAssign=assign('destAliasKey',aliasKey('split(destExistingDir, "/")[-1]'),sessionInit.x+30,sessionInit.y-12);
// Prefer the canonical spelling if the same root contains both E-Books and
// Ebooks. Otherwise first existing match wins, without creating a third dir.
const preferCanonical=dec(
 '!contains(folderAliasMap, destAliasKey) || lowerCase(split(destExistingDir, "/")[-1]) = destAliasKey',
 sessionInit.x+35,sessionInit.y-12);
const addAlias=put('folderAliasMap','destAliasKey','destExistingDir',sessionInit.x+40,sessionInit.y-12);
link(sessionInit,'onComplete',resetAliases);
link(resetAliases,'onComplete',listDestDirs);
link(listDestDirs,'onComplete',sortDestDirs);
link(sortDestDirs,'onComplete',dirLoop);
link(dirLoop,'onEachElement',keyAssign);
link(keyAssign,'onComplete',preferCanonical);
link(preferCanonical,'onPositive',addAlias);
link(preferCanonical,'onNegative',dirLoop);
link(addAlias,'onComplete',dirLoop);

// Collision bin reuses an existing Duplicates directory regardless of case.
// Also detect category aliases inside that bin for cases such as No Extension.
const collisionRoot=assign('collisionRoot',
 'contains(folderAliasMap, "duplicates") ? folderAliasMap["duplicates"] : destinationRoot ++ "/Duplicates"',
 sessionInit.x+45,sessionInit.y-8);
const resetDupAliases=assign('collisionAliasMap','{}',sessionInit.x+50,sessionInit.y-8);
// Avoid Android File exists? (type 1174) here. On some storage providers it
// can block for minutes even when checking a local directory. We already
// enumerated the destination root, so dictionary membership is sufficient.
// If a Duplicates folder was found, inspect its children for spelling aliases;
// otherwise skip immediately to the unchanged normal sorting continuation.
const dupBinExists=dec('contains(folderAliasMap, "duplicates")',sessionInit.x+55,sessionInit.y-8);
const listDupDirs=add(1064,sessionInit.x+60,sessionInit.y-8,
 {path:'collisionRoot',types:'2',recursive:'0'},{varFiles:'existingCollisionDirs'});
const dupDirLoop=each('existingCollisionDirs','existingCollisionDir',sessionInit.x+65,sessionInit.y-8);
const dupKey=assign('collisionAliasKey',aliasKey('split(existingCollisionDir, "/")[-1]'),sessionInit.x+70,sessionInit.y-8);
const preferDupCanonical=dec(
 '!contains(collisionAliasMap, collisionAliasKey) || lowerCase(split(existingCollisionDir, "/")[-1]) = collisionAliasKey',
 sessionInit.x+75,sessionInit.y-8);
const putDupAlias=put('collisionAliasMap','collisionAliasKey','existingCollisionDir',sessionInit.x+80,sessionInit.y-8);
link(dirLoop,'onComplete',collisionRoot);
link(collisionRoot,'onComplete',resetDupAliases);
link(resetDupAliases,'onComplete',dupBinExists);
link(dupBinExists,'onPositive',listDupDirs);
connect(model,dupBinExists.id,'onNegative',existingNext.id);
link(listDupDirs,'onComplete',dupDirLoop);
link(dupDirLoop,'onEachElement',dupKey);
link(dupKey,'onComplete',preferDupCanonical);
link(preferDupCanonical,'onPositive',putDupAlias);
link(preferDupCanonical,'onNegative',dupDirLoop);
link(putDupAlias,'onComplete',dupDirLoop);
connect(model,dupDirLoop.id,'onComplete',existingNext.id);

// Update NORMAL category destinations without touching File move blocks.
const normalCategoryPath=findById(target(sortedGuard,'onNegative'),'normal category path assignment');
check(normalCategoryPath.typeId===1012&&show(normalCategoryPath.raw.variable)==='categoryPath',
 'Unexpected v3.4 category-path block after unsorted-only guard');
setE(normalCategoryPath,'value',
 'contains(folderAliasMap, lowerCase(category)) ? folderAliasMap[lowerCase(category)] : destinationRoot ++ "/" ++ category');
// Update existing collision path: create neither a second Duplicates folder
// nor a second No Extension / Ebooks category below the existing bin.
const collisionAssignments=model.blocks.filter(b=>b.typeId===1012&&
  show(b.raw.variable)==='categoryPath'&&show(b.raw.value).includes('"/Duplicates/"'));
check(collisionAssignments.length===1,`Expected 1 filename-collision directory block; got ${collisionAssignments.length}`);
setE(collisionAssignments[0],'value',
 'contains(collisionAliasMap, lowerCase(category)) ? collisionAliasMap[lowerCase(category)] : collisionRoot ++ "/" ++ category');

// YTDLnis is an app folder, NOT a category. Protect it and the preexisting
// filename-collision bin from automatic recursive resorting. An explicit
// exclusion selection remains authoritative and intact.
const childProtection=one(1058,b=>show(b.raw.expression).includes('scanChildFolder')&&
  show(b.raw.expression).toLowerCase().includes('smartorganizer'), 'v3.4 folder protection');
const planProtection=one(1058,b=>show(b.raw.expression).includes('currentFile')&&
  show(b.raw.expression).includes('#sourceFolder')&&
  show(b.raw.expression).toLowerCase().includes('smartorganizer'),'v3.4 file protection');
const protectedNames='["ytdlnis", "duplicates"]';
setE(childProtection,'expression',
 `(${show(childProtection.raw.expression)}) || contains(${protectedNames}, lowerCase(split(scanChildFolder, "/")[-1]))`);
const protectedFirst='lowerCase(split(substr(currentFile, #sourceFolder + 1), "/")[0])';
setE(planProtection,'expression',
 `(${show(planProtection.raw.expression)}) || contains(${protectedNames}, ${protectedFirst})`);

// After a legacy date has already been appended, don't append it again.
// This affects FUTURE renamed filenames only. Existing files are untouched.
const fileNameBuilder=one(1012,b=>show(b.raw.variable)==='newFileName','filename builder');
const originalNameExpr=show(fileNameBuilder.raw.value);
check(originalNameExpr.includes('sortMode')&&originalNameExpr.includes('dateText'),
  'Filename naming mode changed; refusing a risky idempotence rewrite');
// The previous v3.4 builder already implemented an idempotent date-guard.
// Leave it unchanged rather than risk changing legacy extensions or suffixes.

console.log('v3.6.1 nonblocking collision-bin detection; updated folder aliases, category spelling and YTDLnis/Duplicates safety; original naming algorithm unchanged.');

// Structural verification before writing anything. All legacy File move/write
// blocks, their expressions, and hierarchical exclusion browser stay intact.
const issues=validateModel(model);
if(issues.length)throw new Error('Model validation: '+issues.join('\n'));
const findings=lintFlow(model);
if(findings.some(f=>f.severity==='error'))throw new Error('Lint errors: '+formatFindings(findings));
const outputBytes=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(outputBytes));
const errors2=validateModel(reload), lint2=lintFlow(reload);
if(errors2.length||lint2.some(f=>f.severity==='error'))
 throw new Error('Reimport check failed:\n'+errors2.join('\n')+'\n'+formatFindings(lint2));
check(reload.blocks.length===model.blocks.length,'reimport block mismatch');
check(reload.connections.length===model.connections.length,'reimport connection mismatch');
const gotMoves=reload.blocks.filter(b=>b.typeId===1067).map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath),show(b.raw.recursive)].join('|')).sort();
for(const s of normalMoves)check(gotMoves.includes(s),'one of existing Sort/Undo move blocks was modified');
const gotWrites=reload.blocks.filter(b=>b.typeId===1070).map(b=>[b.id,show(b.raw.targetFile),show(b.raw.content),show(b.raw.append)].join('|')).sort();
for(const s of originalWrites)check(gotWrites.includes(s),'one of existing history/profile writers changed');
check(JSON.stringify(reload.blocks.filter(b=>b.typeId===1012&&show(b.raw.variable)==='excludeBrowsePath').map(b=>b.id).sort())===JSON.stringify(browserIds),'exclusion browser changed');
check(show(reload.blocks.find(b=>b.id===home.id)!.raw.choiceTitles).includes('06 | Find duplicates'),'home choice not saved');
writeFileSync(output,outputBytes,{flag:'wx'});
console.log('SUCCESS:',output);
console.log('Native Automate v115; '+reload.blocks.length+' blocks (+'+(reload.blocks.length-b0)+'), '+reload.connections.length+' edges (+'+(reload.connections.length-c0)+').');
console.log('06 Find duplicates: size -> SHA-256 -> preview -> collision-safe move and compatible journal.');
console.log('Canonical folders: E-Books, No extension, Unknown Extensions, Others; case-insensitive existing-folder reuse; YTDLnis and collision bin protected.');
console.log('Old menus and Sort/Undo blocks unchanged. Test on disposable files FIRST; Android validation still required.');
