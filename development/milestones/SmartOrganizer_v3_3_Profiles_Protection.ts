/**
 * Smart File Organizer Pro v3.3 — explicit protection + saved setup profiles.
 *
 * INPUT: native v115 SmartOrganizer-SCAN-AUDIT-v3_2-TEST.flo
 * OUTPUT: SmartOrganizer-v3_3-PROFILES-PROTECTION-TEST.flo, beside input.
 *
 * Preserves original sort, Undo, journal writes, hierarchical exclusion picker,
 * scan safety limits, and scan-preflight. Never modifies the input file.
 *
 * A saved profile records the ONE selected source (include scope), recursive
 * flag, filename mode, and exact excluded-folder paths. It does NOT implement
 * separate multi-root inclusion, content-hash deduplication or background sort.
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
  throw new Error('Usage: tsx SmartOrganizer_v3_3_Profiles_Protection.ts "C:\\...\\SmartOrganizer-SCAN-AUDIT-v3_2-TEST.flo"');
}
const input = resolve(supplied);
const output = join(dirname(input), 'SmartOrganizer-v3_3-PROFILES-PROTECTION-TEST.flo');
if (existsSync(output)) throw new Error('Output already exists; refusing to overwrite: ' + output);
const original = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(original));
if (model.version !== 115 || model.blocks.length < 175 || model.blocks.length > 320) {
  throw new Error(`Expected tested v3.2 native v115 flow (175–320 blocks); found v${model.version} / ${model.blocks.length} blocks`);
}
if (!original.equals(Buffer.from(fromModel(model)))) {
  throw new Error('Unedited FLO did not round-trip byte-for-byte. No output created.');
}
const startBlockCount=model.blocks.length;
const startConnectionCount=model.connections.length;
const show=(v:unknown):string=>v==null?'':renderExpression(v as never);
function ensure(ok:unknown,why:string): asserts ok { if (!ok) throw new Error(why + ' (input unchanged)'); }
function one(type:number, pred:(b:Block)=>boolean, what:string):Block {
  const found=model.blocks.filter(b=>b.typeId===type && pred(b));
  ensure(found.length===1, `${what}: expected 1 block, found ${found.length}`);
  return found[0];
}
function byId(id:string|undefined, what:string):Block {
  const b=model.blocks.find(b=>b.id===id);
  ensure(b,`${what}: block id ${id} missing`);
  return b;
}
function dest(b:Block,port:string):string|undefined {
  return model.connections.find(c=>c.from===b.id && c.port===port)?.to;
}
function setExpr(b:Block,key:string,source:string):void {
  ensure(fieldKind(b.typeId,key)==='expression',`#${b.id}.${key} not expression`);
  b.raw[key]=parseExpression(source);
}
function setVar(b:Block,key:string,name:string):void {
  ensure(fieldKind(b.typeId,key)==='variable',`#${b.id}.${key} not variable output`);
  b.raw[key]=variableRef(name);
}
function add(type:number,x:number,y:number, inputs:Record<string,string>={}, outs:Record<string,string>={}):Block {
  const b=createBlock(model,type,x,y);
  for(const [k,v] of Object.entries(inputs)) setExpr(b,k,v);
  for(const [k,v] of Object.entries(outs)) setVar(b,k,v);
  return b;
}
const assign=(name:string,value:string,x:number,y:number):Block=>add(1012,x,y,{value},{variable:name});
const gate=(expression:string,x:number,y:number):Block=>add(1058,x,y,{expression});
const arrayAdd=(name:string,value:string,x:number,y:number):Block=>add(1009,x,y,{value},{varArray:name});
const msg=(title:string,message:string,x:number,y:number):Block=>add(1335,x,y,{startActivity:'1',title:JSON.stringify(title),message});
const confirm=(title:string,message:string,positive:string,negative:string,x:number,y:number):Block=>
  add(1053,x,y,{startActivity:'1',title:JSON.stringify(title),message,positive:JSON.stringify(positive),negative:JSON.stringify(negative)});

const beforeMoves=model.blocks.filter(b=>b.typeId===1067).map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath)].join('|')).sort();
const beforeJournal=model.blocks.filter(b=>b.typeId===1070).map(b=>[b.id,show(b.raw.targetFile),show(b.raw.content),show(b.raw.append)].join('|')).sort();
const originalBrowserIds=model.blocks.filter(b=>b.typeId===1012&&show(b.raw.variable)==='excludeBrowsePath').map(b=>b.id).sort();
ensure(originalBrowserIds.length>=3,'Missing hierarchical exclusion browser');
const preflight=one(1053,b=>show(b.raw.title).includes('Exclusion preflight'),'exclusion safety preflight');
const rootConsent=one(1053,b=>show(b.raw.title).includes('SAFETY | Full internal storage'),'storage root warning');
const finalPreview=one(1053,b=>show(b.raw.title).includes('REVIEW | Sorting plan'),'scan audit preview');
const sourcePicker=one(1068,b=>show(b.raw.varPickedPath)==='sourceFolder','source folder picker');
const namingMenu=one(1052,b=>show(b.raw.varSelectedIndices)==='selectedModes','filename naming menu');
const sessionInit=one(1012,b=>show(b.raw.variable)==='sessionId','sorting session initialization');
ensure(dest(sourcePicker,'onPositive')===namingMenu.id,'Source picker does not lead directly to naming menu');
const sessionInbound=model.connections.filter(c=>c.to===sessionInit.id).map(c=>({from:c.from,port:c.port}));
ensure(sessionInbound.length>=1 && sessionInbound.length<=5,'Unexpected incoming links to session initialization');
ensure(!model.blocks.some(b=>show(b.raw.variable)==='savedProfileFiles'), 'Settings profile patch already installed');
ensure(show(preflight.raw.title).includes('preflight') && rootConsent.typeId===1053 && finalPreview.typeId===1053,
       'Existing scan safety confirmations missing');

// A. Remove overly broad folder-name protections in BOTH directory traversal
// and per-file plan guard. Ordinary Documents, Images, etc. are NOT assumed to
// have been created by the organizer. User explicit exclusions still win.
const childLoop=one(1073,b=>show(b.raw.varEntryValue)==='scanChildFolder','directory traversal');
const clearExcluded=byId(dest(childLoop,'onEachElement'),'user exclusion reset');
ensure(clearExcluded.typeId===1012 && show(clearExcluded.raw.variable)==='scanChildExcluded',
       'Expected explicit exclusions before auto protection in v3.2');
const excludeLoop=byId(dest(clearExcluded,'onComplete'),'directory exclusion loop');
const matched=byId(dest(excludeLoop,'onComplete'),'directory exclusion matched check');
ensure(matched.typeId===1058 && show(matched.raw.expression)==='scanChildExcluded = 1',
       'Unexpected directory exclusions decision');
const autoProtect=byId(dest(matched,'onNegative'),'automatic directory protection');
ensure(autoProtect.typeId===1058 && show(autoProtect.raw.expression).includes('scanChildFolder'),
       'Unexpected automatic protection block');
const folderName='lowerCase(split(scanChildFolder, "/")[-1])';
const safeRootFolders=[
  'android','dcim','pictures','movies','music','alarms','ringtones',
  'notifications','podcasts','audiobooks','recordings'
];
const newProtect=
  `substr(${folderName}, 0, 1) = "." || ${folderName} = "smartorganizer" || ` +
  `(replaceAll(sourceFolder, "/+$", "") = storage("primary") && ` +
  `scanCurrentFolder = sourceFolder && contains(${JSON.stringify(safeRootFolders)}, ${folderName}))`;
setExpr(autoProtect,'expression',newProtect);

// Existing file-plan guard must agree with traversal policy, or paths such as
// /Documents may still be silently skipped AFTER they were enumerated.
const candidateGuards=model.blocks.filter(b=> b.typeId===1058 &&
  show(b.raw.expression).includes('currentFile') &&
  show(b.raw.expression).includes('#sourceFolder') &&
  show(b.raw.expression).toLowerCase().includes('documents'));
ensure(candidateGuards.length===1,`Expected 1 legacy categorized-file guard, found ${candidateGuards.length}`);
const planGuard=candidateGuards[0];
const firstPart='lowerCase(split(substr(currentFile, #sourceFolder + 1), "/")[0])';
setExpr(planGuard,'expression',
  `contains(["android", "smartorganizer", ".thumbnails"], ${firstPart}) || substr(${firstPart}, 0, 1) = "."`);

// The old Category counter is now a managed/safety counter; avoid misleading
// text saying the ordinary category names are automatically protected.
const managedWhy=one(1012,b=>show(b.raw.variable)==='scanProtectionReason' &&
  show(b.raw.value)==='"Recognized category folder"','protection reason label');
setExpr(managedWhy,'value','"Organizer-managed/safety folder"');
const prevText=show(finalPreview.raw.message);
ensure(prevText.includes('Organized category:'),'Unexpected audit preview message layout');
setExpr(finalPreview,'message',prevText.replace('Organized category:', 'Organizer-managed/safety:').replace(
  'especially category-named folders.', 'ordinary category-named folders are not automatically blocked.'));

// B. Profiles are private to the selected source folder. On Organize, pick
// source FIRST, then ask whether to import saved setup. Never reuse a setup
// from another source; imports are reviewed again by the existing preflight.
const sx=sourcePicker.x+105, sy=sourcePicker.y-10;
const mainMenu=one(1052,b=>show(b.raw.varSelectedIndices)==='mainMenuSelection','home menu');
const organizerRoot=assign('organizerManagedRoot','storage("primary", "SmartOrganizer")',sx-12,sy-16);
const protectedSource=gate('sourceFolder = organizerManagedRoot || substr(sourceFolder, 0, #organizerManagedRoot + 1) = organizerManagedRoot ++ "/"',sx-12,sy-10);
const unsafeSource=msg('Source folder protected',
  '"SmartOrganizer contains your history and saved settings. Please choose a different source folder. No files were touched."',sx-12,sy-4);
const settingsDir=assign('settingsFolder','storage("primary", "SmartOrganizer/Settings")',sx,sy);
const sourceTag=assign('profileSourceTag',
  String.raw`replaceAll(sourceFolder, "/+$", "") = storage("primary") ? "InternalStorage" : substr(replaceAll(split(replaceAll(sourceFolder, "/+$", ""), "/")[-1], "[^A-Za-z0-9._-]", "_"), 0, 48)`,
  sx+6,sy+3);
const mkdir=add(1066,sx,sy+6,{path:'settingsFolder'});
const settingsFiles=add(1064,sx,sy+12,
  {path:'settingsFolder',types:'1',recursive:'0'},{varFiles:'settingsCandidates'});
const sortCandidates=assign('sortedProfileCandidates','coalesce(sort(settingsCandidates, "r"), [])',sx+12,sy+15);
const clearFiles=assign('savedProfileFiles','[]',sx+12,sy+18);
const clearLabels=assign('savedProfileLabels','[]',sx+12,sy+24);
const each=add(1073,sx+12,sy+30,{container:'sortedProfileCandidates'},
               {varEntryValue:'profileCandidate'});
const isProfile=gate(String.raw`matches(split(profileCandidate, "/")[-1], "^profile_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}__.*\\.json$") != null && contains(split(profileCandidate, "/")[-1], "__" ++ profileSourceTag ++ "__")`,sx+25,sy+30);
const keepProfile=arrayAdd('savedProfileFiles','profileCandidate',sx+40,sy+30);
const labelExpr=String.raw`replaceAll(split(profileCandidate, "/")[-1], "^profile_([0-9]{4}-[0-9]{2}-[0-9]{2})_([0-9]{2})-([0-9]{2})-([0-9]{2})__(.*)__[0-9a-f]{8}\\.json$", "$1 $2:$3:$4 | $5")`;
const keepLabel=arrayAdd('savedProfileLabels',labelExpr,sx+40,sy+36);
const hasProfiles=gate('#savedProfileFiles > 0',sx+12,sy+40);
const importAsk=confirm('ORGANIZE | Saved settings',
  '"Found " ++ #savedProfileFiles ++ " saved setup(s).\n\nSource: " ++ sourceFolder ++ "\n\nImport an earlier setup? It will restore its naming, recursive scan and exclusions. You will review them before scanning."',
  'Import setup','Set up manually',sx+22,sy+47);
const profilePick=add(1052,sx+34,sy+54,{
  startActivity:'1',title:'"LOAD | Saved sorting setup"',
  choiceTitles:'savedProfileLabels',preselected:'[0]',multiselect:'0',sort:'0'
},{varSelectedIndices:'profileSelectedIndices'});
const profilePath=assign('profileSelectedPath','savedProfileFiles[profileSelectedIndices[0]]',sx+50,sy+54);
const loadCatch=add(1263,sx+45,sy+57,{retryLimit:'0'},
  {varFailureStatementId:'profileLoadErrorBlock',varFailureType:'profileLoadErrorType',varFailureMessage:'profileLoadErrorMessage'});
const loadFailed=msg('Could not read saved setup',
  '"Unable to open or decode the selected settings file. Please configure the folder manually.\n\n" ++ profileLoadErrorMessage',
  sx+64,sy+58);
const readProfile=add(1069,sx+50,sy+60,{sourceFile:'profileSelectedPath',charset:'"UTF-8"'},
                      {varContent:'profileText'});
const decodeProfile=assign('profileData','jsonDecode(profileText)',sx+50,sy+66);
const profileValid=gate('type(profileData) = "array" && #profileData = 6 && profileData[0] = 1 && profileData[1] = sourceFolder && type(profileData[2]) = "number" && (profileData[2] = 0 || profileData[2] = 1) && type(profileData[3]) = "number" && profileData[3] >= 0 && profileData[3] <= 2 && type(profileData[4]) = "array" && type(profileData[5]) = "array"',sx+50,sy+72);
const badProfile=msg('Saved setup belongs to another folder',
  '"The selected profile does not match your current source folder, or has an unsupported format.\n\nChosen source:\n" ++ sourceFolder ++ "\n\nPlease configure this folder manually."',sx+65,sy+72);
const setRec=assign('recursiveMode','profileData[2]',sx+50,sy+78);
const setMode=assign('sortMode','profileData[3]',sx+50,sy+84);
const setExclusions=assign('excludedFolders','profileData[4]',sx+50,sy+90);
const loadedReview=add(1335,sx+50,sy+96,{
  startActivity:'1',title:'"LOADED | Sorting setup"',
  message:'"Source: " ++ sourceFolder ++ "\nFilename mode: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++ "\nRecursive: " ++ (recursiveMode = 1 ? "Yes" : "No") ++ "\nExclusions (" ++ #excludedFolders ++ "):\n" ++ (#excludedFolders = 0 ? "(none)" : join(excludedFolders, "\n")) ++ "\n\nNext: check exclusion preflight before the scan."'
});
connect(model,sourcePicker.id,'onPositive',organizerRoot.id);
connect(model,organizerRoot.id,'onComplete',protectedSource.id);
connect(model,protectedSource.id,'onPositive',unsafeSource.id);
connect(model,unsafeSource.id,'onComplete',mainMenu.id);
connect(model,protectedSource.id,'onNegative',settingsDir.id);
connect(model,settingsDir.id,'onComplete',sourceTag.id);
connect(model,sourceTag.id,'onComplete',mkdir.id);
connect(model,mkdir.id,'onComplete',settingsFiles.id);
connect(model,settingsFiles.id,'onComplete',sortCandidates.id);
connect(model,sortCandidates.id,'onComplete',clearFiles.id);
connect(model,clearFiles.id,'onComplete',clearLabels.id);
connect(model,clearLabels.id,'onComplete',each.id);
connect(model,each.id,'onEachElement',isProfile.id);
connect(model,isProfile.id,'onPositive',keepProfile.id);
connect(model,isProfile.id,'onNegative',each.id);
connect(model,keepProfile.id,'onComplete',keepLabel.id);
connect(model,keepLabel.id,'onComplete',each.id);
connect(model,each.id,'onComplete',hasProfiles.id);
connect(model,hasProfiles.id,'onPositive',importAsk.id);
connect(model,hasProfiles.id,'onNegative',namingMenu.id);
connect(model,importAsk.id,'onPositive',profilePick.id);
connect(model,importAsk.id,'onNegative',namingMenu.id);
connect(model,profilePick.id,'onPositive',profilePath.id);
connect(model,profilePick.id,'onNegative',namingMenu.id);
connect(model,profilePath.id,'onComplete',loadCatch.id);
connect(model,loadCatch.id,'onComplete',readProfile.id);
connect(model,loadCatch.id,'onFailure',loadFailed.id);
connect(model,loadFailed.id,'onComplete',namingMenu.id);
connect(model,readProfile.id,'onComplete',decodeProfile.id);
connect(model,decodeProfile.id,'onComplete',profileValid.id);
connect(model,profileValid.id,'onPositive',setRec.id);
connect(model,profileValid.id,'onNegative',badProfile.id);
connect(model,badProfile.id,'onComplete',namingMenu.id);
connect(model,setRec.id,'onComplete',setMode.id);
connect(model,setMode.id,'onComplete',setExclusions.id);
connect(model,setExclusions.id,'onComplete',loadedReview.id);
connect(model,loadedReview.id,'onComplete',sessionInit.id);

// C. After a NEW manual setup (but not an import), offer to save it.
// Intercept all preexisting entrances into sessionInit. The import branch
// above connects directly to sessionInit, and must NOT be redirected.
const saveOffer=confirm('SAVE | Sorting setup',
  '"Source: " ++ sourceFolder ++ "\nNaming: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++ "\nRecursive: " ++ (recursiveMode = 1 ? "Yes" : "No") ++ "\nExcluded folders: " ++ #excludedFolders ++ "\n\nSave these settings under SmartOrganizer/Settings for future use?"',
  'Save setup','Not now',sx+81,sy+12);
const profileName=assign('profileOutputPath',
  String.raw`settingsFolder ++ "/profile_" ++ dateFormat(Now, "yyyy-MM-dd_HH-mm-ss") ++ "__" ++ profileSourceTag ++ "__" ++ substr(uuid4(), 0, 8) ++ ".json"`,
  sx+92,sy+19);
const saveCatch=add(1263,sx+90,sy+24,{retryLimit:'0'},
  {varFailureStatementId:'profileSaveErrorBlock',varFailureType:'profileSaveErrorType',varFailureMessage:'profileSaveErrorMessage'});
const saveFailed=msg('Could not save settings',
  '"The settings file could not be written. Sorting is still available.\n\n" ++ profileSaveErrorMessage',
  sx+111,sy+25);
const writeProfile=add(1070,sx+92,sy+26,{
  targetFile:'profileOutputPath',charset:'"UTF-8"',append:'0',
  content:'jsonEncode([1, sourceFolder, recursiveMode, sortMode, excludedFolders, [sourceFolder]])'
});
const saved=msg('Saved sorting setup',
  '"Saved a reusable setup here:\n" ++ profileOutputPath ++ "\n\nYou can import it next time you organize this folder."',
  sx+104,sy+32);
for(const edge of sessionInbound) {
  connect(model,edge.from,edge.port,saveOffer.id);
}
connect(model,saveOffer.id,'onPositive',profileName.id);
connect(model,saveOffer.id,'onNegative',sessionInit.id);
connect(model,profileName.id,'onComplete',saveCatch.id);
connect(model,saveCatch.id,'onComplete',writeProfile.id);
connect(model,saveCatch.id,'onFailure',saveFailed.id);
connect(model,saveFailed.id,'onComplete',sessionInit.id);
connect(model,writeProfile.id,'onComplete',saved.id);
connect(model,saved.id,'onComplete',sessionInit.id);

// Stable output audit: the organizer's actual sorting and Undo operations and
// journal record formats are untouched. Settings has ONE new File write.
const beforeErrors=validateModel(model);
if(beforeErrors.length) throw new Error('Model validation failed:\n'+beforeErrors.join('\n'));
const beforeLint=lintFlow(model);
if(beforeLint.length) throw new Error('Lint findings before export:\n'+formatFindings(beforeLint));
const encoded=Buffer.from(fromModel(model));
const reload=toModel(new Uint8Array(encoded));
const reErrors=validateModel(reload);
const reLint=lintFlow(reload);
if(reErrors.length||reLint.length || reload.version!==115 ||
  reload.blocks.length!==model.blocks.length ||
  reload.connections.length!==model.connections.length) {
  throw new Error('Reload validation failure:\n'+reErrors.join('\n')+'\n'+formatFindings(reLint));
}
const afterMoves=reload.blocks.filter(b=>b.typeId===1067).map(b=>[b.id,show(b.raw.sourcePath),show(b.raw.targetPath)].join('|')).sort();
const afterJournal=reload.blocks.filter(b=>b.typeId===1070 && show(b.raw.targetFile)!=='profileOutputPath')
  .map(b=>[b.id,show(b.raw.targetFile),show(b.raw.content),show(b.raw.append)].join('|')).sort();
const afterBrowsers=reload.blocks.filter(b=>b.typeId===1012 && show(b.raw.variable)==='excludeBrowsePath').map(b=>b.id).sort();
ensure(JSON.stringify(beforeMoves)===JSON.stringify(afterMoves),'Sorting/Undo FileMove blocks changed');
ensure(JSON.stringify(beforeJournal)===JSON.stringify(afterJournal),'Existing journal writer arguments changed');
ensure(JSON.stringify(originalBrowserIds)===JSON.stringify(afterBrowsers),'Hierarchical exclusion browser changed');
ensure(reload.blocks.filter(b=>b.typeId===1070).length===beforeJournal.length+1,'Expected exactly one additional settings FileWrite');
ensure(dest(sourcePicker,'onPositive')===organizerRoot.id,'Source protection/import not connected after folder picker');
ensure(dest(autoProtect,'onNegative') && show(autoProtect.raw.expression).includes('smartorganizer') &&
  !show(autoProtect.raw.expression).includes('documents'),
  'Automatic protection policy changed unexpectedly');
ensure(reload.blocks.some(b=>b.id===preflight.id) && reload.blocks.some(b=>b.id===rootConsent.id),
  'Existing preflight/root warning removed');
writeFileSync(output,encoded,{flag:'wx'});
console.log('SUCCESS:',output);
console.log(`Native v${reload.version}; ${reload.blocks.length} blocks (+${reload.blocks.length-startBlockCount}), `+
  `${reload.connections.length} connections (+${reload.connections.length-startConnectionCount})`);
console.log('Validation: 0 errors, 0 warnings, 0 unreadable. Original moves/Undo/journals retained.');
console.log('Automatic protection: sensitive/managed folders only; ordinary category names are NOT automatically protected.');
console.log('Saved profile directory: /storage/emulated/0/SmartOrganizer/Settings');
console.log('Profile format: profile_YYYY-MM-DD_HH-mm-ss__SourceFolder__UUID.json');
console.log('Saved profile: selected source, naming mode, recursion and exclusions. Import only when source matches.');
console.log('TEST ONLY with disposable files and CANCEL at the final sorting preview.');
