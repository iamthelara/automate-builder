/**
 * SmartOrganizer v3.6.3 — preset prompt at menu choice (01, 02, 06)
 *
 * Input: v3.6.2 native v115 .flo (353 blocks, 479 edges),
 * with #292/#297/#306/#325/#331 FileExists.continuity set.
 *
 * 01/02:
 *   Prompt immediately after home selection. Match preset to selected source,
 *   reuse existing safe preset loader and exclusions/review.
 * 06:
 *   Prompt immediately; after folder selection, offer matching earlier sorting
 *   or duplicate-scan exclusion presets. Allow immediate-child exclusions,
 *   save a scan-only preset, and skip selected descendants in BOTH SHA passes.
 *
 * This script ONLY patches Automate flow design. It NEVER runs moves or
 * scans on the phone. It never overwrites its input or an existing output.
 *
 * Run from the AutomateWebBuilder root:
 * npx tsx .\SmartOrganizer_v3_6_3_Preset_Prompts.ts "C:\Users\YOUR_USERNAME\Desktop\SmartOrganizer-v3_6_2-IMMEDIATE-CHECKS-TEST.flo"
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  toModel, fromModel, validateModel, createBlock, connect,
  type Block
} from "./src/flo/model";
import { parseExpression } from "./src/flo/exprparse";
import { renderExpression, variableRef } from "./src/flo/expr";
import { fieldKind } from "./src/flo/blocks";
import { lintFlow, formatFindings } from "./src/flo/lint";

const OUTPUT_NAME = "SmartOrganizer-v3_6_3-PRESET-PROMPTS-TEST.flo";
const inputArg = process.argv[2];
if (!inputArg || !existsSync(inputArg) || !inputArg.toLowerCase().endsWith(".flo")) {
  throw new Error('Provide existing v3.6.2 native .flo as first argument.');
}
const input = resolve(inputArg), output = join(dirname(input), OUTPUT_NAME);
if (input === output || existsSync(output)) {
  throw new Error("Refusing to overwrite an existing file: " + output);
}

function stop(message: string): never {
  throw new Error("STOP: " + message + "\nOriginal .flo unchanged.");
}
const bytes = Buffer.from(readFileSync(input));
const model = toModel(new Uint8Array(bytes));
if (model.version !== 115 || model.blocks.length !== 353 || model.connections.length !== 479) {
  stop(`Expected v115 / 353 blocks / 479 edges; found v${model.version} / ${model.blocks.length} / ${model.connections.length}.`);
}
if (!bytes.equals(Buffer.from(fromModel(model)))) {
  stop("Input is not byte-for-byte round-trippable through this builder.");
}
const oldProblems = validateModel(model);
if (oldProblems.length) stop("Input model invalid: " + oldProblems.join("\n"));
const oldLint = lintFlow(model);
if (oldLint.length) stop("Input is not lint-clean:\n" + formatFindings(oldLint));

const byId = (id: string, type?: number): Block => {
  const block = model.blocks.find(b => b.id === id);
  if (!block || (type != null && block.typeId !== type)) {
    stop(`Expected block #${id} of type ${type ?? "any"}.`);
  }
  return block;
};
const show = (value: unknown) => value == null ? "" : renderExpression(value as never);
function field(block: Block, name: string, expr: string): void {
  if (fieldKind(block.typeId, name) !== "expression") {
    stop(`Unexpected schema: #${block.id}.${name} must be expression.`);
  }
  block.raw[name] = parseExpression(expr);
}
function variable(block: Block, name: string, value: string): void {
  if (fieldKind(block.typeId, name) !== "variable") {
    stop(`Unexpected schema: #${block.id}.${name} must be output variable.`);
  }
  block.raw[name] = variableRef(value);
}
function add(
  type: number, x: number, y: number,
  args: Record<string, string> = {}, outs: Record<string, string> = {},
): Block {
  const b = createBlock(model, type, x, y);
  for (const [k, v] of Object.entries(args)) field(b, k, v);
  for (const [k, v] of Object.entries(outs)) variable(b, k, v);
  return b;
}
const assign = (v: string, value: string, x: number, y: number) =>
  add(1012, x, y, { value }, { variable: v });
const decide = (value: string, x: number, y: number) =>
  add(1058, x, y, { expression: value });
const confirm = (title: string, message: string, x: number, y: number,
  yes = "YES", no = "NO") =>
  add(1053, x, y, {
    startActivity: "1", title: JSON.stringify(title), message,
    positive: JSON.stringify(yes), negative: JSON.stringify(no)
  });
const notice = (title: string, message: string, x: number, y: number) =>
  add(1335, x, y, {
    startActivity: "1", title: JSON.stringify(title), message
  });
function next(from: string | Block, port: string): string | undefined {
  const fromId = typeof from === "string" ? from : from.id;
  return model.connections.find(c => c.from === fromId && c.port === port)?.to;
}
function route(
  from: string | Block, port: string, to: string | Block,
  expected?: string
): void {
  const source = typeof from === "string" ? from : from.id;
  const dest = typeof to === "string" ? to : to.id;
  const actual = next(source, port);
  if (expected !== undefined && actual !== expected) {
    stop(`#${source}.${port}: expected #${expected}, found ${actual ?? "unconnected"}.`);
  }
  if (expected === undefined && actual !== undefined) {
    stop(`#${source}.${port}: not empty (#${actual}); refusing an unexpected replacement.`);
  }
  connect(model, source, port, dest);
}

// Validate the known home and preset structure BEFORE editing.
byId("2", 1052);
byId("242", 1012); byId("244", 1012);
byId("223", 1053); byId("222", 1058);
byId("224", 1052); byId("5", 1052);
byId("262", 1058); byId("263", 1068);
byId("264", 1058); byId("266", 1053);
byId("290", 1073); byId("291", 1058);
byId("295", 1073); byId("296", 1058);
for (const [a,p,b] of [
  ["242","onComplete","4"], ["244","onComplete","4"],
  ["222","onPositive","223"], ["222","onNegative","5"],
  ["262","onPositive","263"], ["264","onNegative","266"],
  ["290","onEachElement","291"], ["295","onEachElement","296"]
]) {
  if (next(a,p) !== b) stop(`Unexpected baseline connection #${a}.${p}.`);
}
if (!show(byId("223").raw.title).includes("Saved settings")) {
  stop("Preset dialog #223 is not the expected original.");
}

// ---------- 01 / 02: immediate prompt, existing folder-specific loader ----------
const homePreset = byId("223", 1053);
field(homePreset, "title", '"01 / 02 | Previous saved preset?"');
field(homePreset, "message",
  '"Would you like to try a previous saved setup?\\n\\nChoose the source folder next; matching saved setups will be offered for that folder. A preset can restore filename style, recursion, exclusions, destination and scope.\\n\\nYou can also start fresh."');
field(homePreset, "positive", '"Try saved preset"');
field(homePreset, "negative", '"Set up manually"');

const enableOrganizePreset = assign("presetIntent", "1", 760, 10);
const disableOrganizePreset = assign("presetIntent", "0", 760, 19);
route("242", "onComplete", homePreset, "4");
route("244", "onComplete", homePreset, "4");
route(homePreset, "onPositive", enableOrganizePreset, "224");
route(homePreset, "onNegative", disableOrganizePreset, "5");
route(enableOrganizePreset, "onComplete", "4");
route(disableOrganizePreset, "onComplete", "4");

const wantSaved = decide("presetIntent = 1", 780, 28);
route("222", "onPositive", wantSaved, "223");
route(wantSaved, "onPositive", "224");
route(wantSaved, "onNegative", "5");

const noSavedCheck = decide("presetIntent = 1", 790, 36);
const noSavedNotice = notice(
  "No matching saved presets",
  '"No presets were found for this source folder. Please configure it manually. You can save the setup for next time."',
  805, 43
);
route("222", "onNegative", noSavedCheck, "5");
route(noSavedCheck, "onPositive", noSavedNotice);
route(noSavedCheck, "onNegative", "5");
route(noSavedNotice, "onComplete", "5");
field(byId("224", 1052), "title",
  '"LOAD | Saved setup for " ++ sourceFolder');


// The original loader displayed its settings but jumped directly into the
// sorting session. Require an affirmative review before applying a preset.
const confirmLoaded = confirm(
  "01 / 02 | Review loaded preset",
  '"SOURCE: " ++ sourceFolder ++ "\\nDESTINATION: " ++ destinationRoot ++ "\\nSCOPE: " ++ ["Only unsorted", "All eligible"][sortScope] ++ "\\nNAMING: " ++ ["Keep original", "Name + Date", "Date + Name"][sortMode] ++ "\\nRECURSION: " ++ (recursiveMode = 1 ? "Yes" : "No") ++ "\\nEXCLUDED: " ++ #excludedFolders ++ "\\n" ++ (#excludedFolders = 0 ? "(none)" : join(excludedFolders, "\\n")) ++ "\\n\\nApply this setup?"',
  810, 53, "Apply preset", "Configure manually"
);
route("235", "onComplete", confirmLoaded, "13");
route(confirmLoaded, "onPositive", "13");
route(confirmLoaded, "onNegative", "5");

// ---------- 06: immediate prompt followed by source-specific preset browser ----------
const sixPrompt = confirm(
  "06 | Previous saved exclusions?",
  '"Would you like to try a previously saved preset?\\n\\nChoose a folder next. Existing sorting presets for that folder can supply exclusions; duplicate-scan presets can also be reused.\\n\\nFilename style/destination are not applied in duplicate mode."',
  820, 70, "Try saved preset", "Configure manually"
);
const sixYes = assign("dupPresetIntent", "1", 840, 76);
const sixNo = assign("dupPresetIntent", "0", 840, 84);
route("262", "onPositive", sixPrompt, "263");
route(sixPrompt, "onPositive", sixYes);
route(sixPrompt, "onNegative", sixNo);
route(sixYes, "onComplete", "263");
route(sixNo, "onComplete", "263");

// Source has already been validated by #264 before touching settings.
const settingsPath = assign(
  "dupSettingsFolder",
  'storage("primary", "SmartOrganizer/Settings")',
  855, 95
);
const makeSettings = add(1066, 865, 102, { path: "dupSettingsFolder" });
const emptyExclusions = assign("dupExclusions", "[]", 875, 110);
const wantSixSaved = decide("dupPresetIntent = 1", 885, 118);
route("264", "onNegative", settingsPath, "266");
route(settingsPath, "onComplete", makeSettings);
route(makeSettings, "onComplete", emptyExclusions);
route(emptyExclusions, "onComplete", wantSixSaved);

const noPresetFallback = notice(
  "06 | No matching presets",
  '"No saved preset matches this folder. You can choose exclusions manually and save them for future duplicate scans."',
  905, 169
);

// A safe, small manual selector: immediate child dirs; each selected directory
// and all its descendants are excluded from both hash passes and file moves.
const askExclude = confirm(
  "06 | Exclude folders?",
  '"Do you want to exclude subfolders from duplicate detection? Select immediate subfolders; all their nested contents will also be excluded."',
  925, 178, "Select folders", "No exclusions"
);
const immediateFolders = add(
  1064, 940, 187, {
    path: "dupRoot", types: "2", recursive: "0"
  }, { varFiles: "dupImmediateFolders" }
);
const foldersFound = decide("#dupImmediateFolders > 0", 955, 194);
const chooseExclusions = add(
  1052, 960, 203, {
    startActivity: "1",
    title: '"06 | Select excluded folders"',
    choiceTitles: "dupImmediateFolders",
    multiselect: "1",
    sort: "0"
  }, { varSelectedIndices: "dupExcludeSelection" }
);
const assignExclusions = assign(
  "dupExclusions",
  "sift(dupImmediateFolders, dupExcludeSelection)",
  975, 211
);
const noFolders = notice(
  "06 | No subfolders",
  '"This folder has no immediate subfolders to exclude."',
  965, 221
);
route(askExclude, "onPositive", immediateFolders);
route(immediateFolders, "onComplete", foldersFound);
route(foldersFound, "onPositive", chooseExclusions);
route(foldersFound, "onNegative", noFolders);
route(chooseExclusions, "onPositive", assignExclusions);
route(chooseExclusions, "onNegative", "2");

// Scan-only presets are stored in separate "dup_profile_*" JSON files,
// which do NOT appear in the existing 01/02 sorting-preset filter.
const savePrompt = confirm(
  "06 | Save exclusion preset?",
  '"Folder: " ++ dupRoot ++ "\\nExcluded folders: " ++ #dupExclusions ++ "\\n\\nSave these settings in SmartOrganizer/Settings for a future duplicate scan?"',
  995, 230, "Save preset", "Not now"
);
const profileTag = assign(
  "dupProfileSourceTag",
  'replaceAll(dupRoot, "/+$", "") = storage("primary") ? "InternalStorage" : substr(replaceAll(split(replaceAll(dupRoot, "/+$", ""), "/")[-1], "[^A-Za-z0-9._-]", "_"), 0, 48)',
  1005, 237
);
const savePath = assign(
  "dupProfileOutput",
  'dupSettingsFolder ++ "/dup_profile_" ++ dateFormat(Now, "yyyy-MM-dd_HH-mm-ss") ++ "__" ++ dupProfileSourceTag ++ "__" ++ substr(uuid4(), 0, 8) ++ ".json"',
  1020, 245
);
const saveCatch = add(1263, 1035, 253, {
  retryLimit: "0"
}, {
  varFailureStatementId: "dupPresetSaveFailureBlock",
  varFailureType: "dupPresetSaveFailureType",
  varFailureMessage: "dupPresetSaveFailureMessage"
});
const saveFile = add(1070, 1050, 260, {
  targetFile: "dupProfileOutput",
  charset: '"UTF-8"',
  append: "0",
  content: 'jsonEncode([3, dupRoot, dupExclusions])'
});
const saved = notice(
  "06 | Saved preset",
  '"Saved at:\\n" ++ dupProfileOutput',
  1065, 267
);
const saveFailed = notice(
  "06 | Could not save",
  '"Could not save the preset; scanning is still available.\\n" ++ dupPresetSaveFailureMessage',
  1070, 275
);
route(askExclude, "onNegative", savePrompt);
route(assignExclusions, "onComplete", savePrompt);
route(noFolders, "onComplete", savePrompt);
route(savePrompt, "onPositive", profileTag);
route(savePrompt, "onNegative", "266");
route(profileTag, "onComplete", savePath);
route(savePath, "onComplete", saveCatch);
route(saveCatch, "onComplete", saveFile);
route(saveCatch, "onFailure", saveFailed);
route(saveFile, "onComplete", saved);
route(saved, "onComplete", "266");
route(saveFailed, "onComplete", "266");

// Lookup earlier organizing and duplicate presets for the chosen dupRoot.
const sixTag = assign(
  "dupProfileSourceTag",
  'replaceAll(dupRoot, "/+$", "") = storage("primary") ? "InternalStorage" : substr(replaceAll(split(replaceAll(dupRoot, "/+$", ""), "/")[-1], "[^A-Za-z0-9._-]", "_"), 0, 48)',
  900, 125
);
const savedList = add(
  1064, 915, 132,
  { path: "dupSettingsFolder", types: "1", recursive: "0" },
  { varFiles: "dupProfileCandidates" }
);
const clearSaved = assign("dupSavedPaths", "[]", 930, 139);
const clearLabels = assign("dupSavedLabels", "[]", 945, 146);
const eachSaved = add(
  1073, 960, 153,
  { container: "dupProfileCandidates" },
  { varEntryValue: "dupProfileCandidate" }
);
const isMatchingProfile = decide(
  'matches(split(dupProfileCandidate, "/")[-1], "^(profile|dup_profile)_[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{2}-[0-9]{2}-[0-9]{2}__.*\\\\.json$") != null && contains(split(dupProfileCandidate, "/")[-1], "__" ++ dupProfileSourceTag ++ "__")',
  975, 161
);
const addSavedPath = add(
  1009, 990, 169,
  { value: "dupProfileCandidate" },
  { varArray: "dupSavedPaths" }
);
const addSavedLabel = add(
  1009, 1005, 178,
  { value: 'split(dupProfileCandidate, "/")[-1]' },
  { varArray: "dupSavedLabels" }
);
const savedFound = decide("#dupSavedPaths > 0", 1015, 184);
const savedChoice = add(
  1052, 1030, 191, {
    startActivity: "1",
    title: '"06 | Choose saved exclusions"',
    choiceTitles: "dupSavedLabels",
    multiselect: "0", preselected: "[0]", sort: "0"
  }, { varSelectedIndices: "dupSavedSelection" }
);
const selectedPath = assign(
  "dupSelectedProfilePath",
  "dupSavedPaths[dupSavedSelection[0]]",
  1045, 198
);
const readCatch = add(1263, 1060, 206, {
  retryLimit: "0"
}, {
  varFailureStatementId: "dupPresetReadFailureBlock",
  varFailureType: "dupPresetReadFailureType",
  varFailureMessage: "dupPresetReadFailureMessage"
});
const readProfile = add(
  1069, 1075, 213,
  { sourceFile: "dupSelectedProfilePath", charset: '"UTF-8"' },
  { varContent: "dupSavedText" }
);
const decodeProfile = assign(
  "dupPresetData",
  "jsonDecode(dupSavedText)",
  1090, 221
);
const validProfile = decide(
  'type(dupPresetData) = "array" && (' +
    '(#dupPresetData = 3 && dupPresetData[0] = 3 && dupPresetData[1] = dupRoot && type(dupPresetData[2]) = "array") || ' +
    '(#dupPresetData = 8 && dupPresetData[0] = 2 && dupPresetData[1] = dupRoot && type(dupPresetData[4]) = "array") || ' +
    '(#dupPresetData = 6 && dupPresetData[0] = 1 && dupPresetData[1] = dupRoot && type(dupPresetData[4]) = "array")' +
  ')',
  1105, 228
);
const loadedExclusions = assign(
  "dupExclusions",
  'dupPresetData[0] = 3 ? dupPresetData[2] : dupPresetData[4]',
  1120, 236
);
const unsafeFlag = assign("dupUnsafeProfile", "0", 1135, 243);
const checkEachExclusion = add(
  1073, 1150, 251,
  { container: "dupExclusions" },
  { varEntryValue: "dupExclusionPath" }
);
const validExclusion = decide(
  'type(dupExclusionPath) = "string" && substr(dupExclusionPath, 0, #dupRoot + 1) = dupRoot ++ "/"',
  1165, 259
);
const setUnsafe = assign("dupUnsafeProfile", "1", 1180, 265);
const usableProfile = decide("dupUnsafeProfile = 0", 1195, 272);
const savedReview = confirm(
  "06 | Review saved exclusions",
  '"Folder: " ++ dupRoot ++ "\\n\\nExcluded paths (" ++ #dupExclusions ++ "):\\n" ++ (#dupExclusions = 0 ? "(none)" : join(dupExclusions, "\\n")) ++ "\\n\\nUse these exclusions for duplicate scanning?"',
  1210, 280, "Use these", "Choose manually"
);
const corruptProfile = notice(
  "06 | Preset cannot be used",
  '"The saved preset is invalid or contains exclusions outside the selected folder. No saved settings were applied."',
  1200, 290
);
const failedRead = notice(
  "06 | Preset read failed",
  '"Unable to read or decode the preset.\\n" ++ dupPresetReadFailureMessage',
  1170, 298
);

route(wantSixSaved, "onPositive", sixTag);
route(wantSixSaved, "onNegative", askExclude);
route(sixTag, "onComplete", savedList);
route(savedList, "onComplete", clearSaved);
route(clearSaved, "onComplete", clearLabels);
route(clearLabels, "onComplete", eachSaved);
route(eachSaved, "onEachElement", isMatchingProfile);
route(isMatchingProfile, "onPositive", addSavedPath);
route(isMatchingProfile, "onNegative", eachSaved);
route(addSavedPath, "onComplete", addSavedLabel);
route(addSavedLabel, "onComplete", eachSaved);
route(eachSaved, "onComplete", savedFound);
route(savedFound, "onPositive", savedChoice);
route(savedFound, "onNegative", noPresetFallback);
route(noPresetFallback, "onComplete", askExclude);
route(savedChoice, "onPositive", selectedPath);
route(savedChoice, "onNegative", askExclude);
route(selectedPath, "onComplete", readCatch);
route(readCatch, "onComplete", readProfile);
route(readCatch, "onFailure", failedRead);
route(readProfile, "onComplete", decodeProfile);
route(decodeProfile, "onComplete", validProfile);
route(validProfile, "onPositive", loadedExclusions);
route(validProfile, "onNegative", corruptProfile);
route(loadedExclusions, "onComplete", unsafeFlag);
route(unsafeFlag, "onComplete", checkEachExclusion);
route(checkEachExclusion, "onEachElement", validExclusion);
route(validExclusion, "onPositive", checkEachExclusion);
route(validExclusion, "onNegative", setUnsafe);
route(setUnsafe, "onComplete", checkEachExclusion);
route(checkEachExclusion, "onComplete", usableProfile);
route(usableProfile, "onPositive", savedReview);
route(usableProfile, "onNegative", corruptProfile);
route(savedReview, "onPositive", "266");
route(savedReview, "onNegative", askExclude);
route(corruptProfile, "onComplete", askExclude);
route(failedRead, "onComplete", askExclude);

// Show exactly what will be excluded at the existing scan confirmation.
const oldSixMessage = show(byId("266").raw.message);
if (!oldSixMessage.includes("SAME-SIZE files")) {
  stop("Existing duplicate scan confirmation is not the expected one.");
}
field(byId("266"), "message",
  `(${oldSixMessage}) ++ "\\n\\nExcluded folders: " ++ #dupExclusions ++ ` +
  `(#dupExclusions = 0 ? "" : "\\n" ++ join(dupExclusions, "\\n"))`);

// Exclude selected directory descendants during both size and SHA-256 scans.
// DO NOT alter the file-moving logic itself. Both passes use same dupCurrent.
function installSkipGuard(
  eachId: string, existingCheckId: string,
  returnId: string, y: number
): void {
  const reset = assign("dupExcludedHere", "0", 1170, y);
  const loop = add(
    1073, 1185, y + 7,
    { container: "dupExclusions" },
    { varEntryValue: "dupExcludeFolder" }
  );
  const matches = decide(
    'type(dupExcludeFolder) = "string" && (' +
    'dupCurrent = dupExcludeFolder || ' +
    'substr(dupCurrent, 0, #dupExcludeFolder + 1) = dupExcludeFolder ++ "/")',
    1200, y + 14
  );
  const found = assign("dupExcludedHere", "1", 1215, y + 21);
  const skip = decide("dupExcludedHere = 1", 1230, y + 28);

  route(eachId, "onEachElement", reset, existingCheckId);
  route(reset, "onComplete", loop);
  route(loop, "onEachElement", matches);
  route(matches, "onPositive", found);
  route(matches, "onNegative", loop);
  route(found, "onComplete", loop);
  route(loop, "onComplete", skip);
  route(skip, "onPositive", returnId);
  route(skip, "onNegative", existingCheckId);
}
installSkipGuard("290", "291", "290", 320);
installSkipGuard("295", "296", "295", 370);

// Structural audit: the existing 353 blocks, their native raw settings,
// and all original non-rerouted connections are still present.
const inputBlockIDs = new Set(toModel(new Uint8Array(bytes)).blocks.map(b => b.id));
if (inputBlockIDs.size !== 353 || model.blocks.some(b => !inputBlockIDs.has(b.id) && Number(b.id) <= 353)) {
  stop("Unexpected new block ID collision.");
}
const originalMoves = toModel(new Uint8Array(bytes)).blocks
  .filter(b => b.typeId === 1067).map(b => `${b.id}:${show(b.raw.sourcePath)}:${show(b.raw.targetPath)}`);
const currentMoves = model.blocks
  .filter(b => b.typeId === 1067).map(b => `${b.id}:${show(b.raw.sourcePath)}:${show(b.raw.targetPath)}`);
if (originalMoves.join("|") !== currentMoves.join("|")) {
  stop("Existing file move blocks or source/target paths were modified.");
}

function audit(stage: string, m: typeof model): void {
  if (m.version !== 115 || m.blocks.length <= 353 || m.connections.length <= 479) {
    stop(`${stage}: unexpected model size.`);
  }
  const reachable = new Set<string>();
  const queue: string[] = ["1"];
  while (queue.length) {
    const id = queue.pop()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    for (const conn of m.connections) {
      if (conn.from === id && !reachable.has(conn.to)) queue.push(conn.to);
    }
  }
  if (reachable.size !== m.blocks.length) {
    const missing = m.blocks.filter(b => !reachable.has(b.id)).map(b => b.id);
    stop(`${stage}: ${missing.length} blocks are unreachable from start: ${missing.join(', ')}`);
  }
  const invalid = validateModel(m);
  if (invalid.length) stop(`${stage} model errors:\n${invalid.join("\n")}`);
  const findings = lintFlow(m);
  if (findings.length) stop(`${stage} lint:\n${formatFindings(findings)}`);
  console.log(`${stage}: ${m.blocks.length} blocks, ${m.connections.length} edges; 0 lint findings.`);
}

audit("Patched", model);
const result = Buffer.from(fromModel(model));
const reloaded = toModel(new Uint8Array(result));
audit("Export/reimport", reloaded);
if (!result.equals(Buffer.from(fromModel(reloaded)))) {
  stop("New native flow did not round-trip byte-for-byte.");
}
if (existsSync(output)) stop("Output already exists.");
writeFileSync(output, result, { flag: "wx" });
console.log("\nSUCCESS:", output);
console.log("01/02: prompt before source picker, matching-folder profiles preserved.");
console.log("06: prompt, import or save exclusion preset, skip descendants during both hash passes.");
console.log("TEST ONLY: test a disposable folder and CANCEL final move preview.");
