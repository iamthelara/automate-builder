import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { toModel, validateModel } from '../src/flo/model.ts';
import { toJsonFlow } from '../src/flo/json.ts';
import { describeBlock, hasInputPort, outputPorts } from '../src/flo/blocks.ts';
import { lintFlow } from '../src/flo/lint.ts';
import { fieldRows } from '../src/flo/editor.ts';
import { diagnoseFlow } from '../src/flo/diagnostics.ts';
import { routeConnections } from '../src/flo/view-layout.ts';

const [input, output] = process.argv.slice(2);
if (!input) { console.error('Usage: npm run view -- file.flo [report.json]'); process.exit(2); }
try {
  if (output && resolve(input) === resolve(output)) throw new Error('Output must differ from input');
  if (output && !output.toLowerCase().endsWith('.json')) throw new Error('Output must be a JSON file');
  const model = toModel(new Uint8Array(readFileSync(input)));
  const projection = toJsonFlow(model);
  const result = { ...projection, connections: model.connections, routes: routeConnections(model),
    blocks: projection.blocks.map((b,i) => ({...b, args: Object.fromEntries(fieldRows(model.blocks[i],model.version).filter(f=>f.editable && f.value!==null).map(f=>[f.name,f.value])), description: describeBlock(model.blocks[i].raw, model.blocks[i].entry), fields: fieldRows(model.blocks[i],model.version), iconCode: model.blocks[i].entry?.icon ?? null, inputPort: hasInputPort(b.typeId), ports: outputPorts(b.typeId)})),
    structural: validateModel(model), findings: lintFlow(model), diagnostics: diagnoseFlow(model), aheadOfBuild: model.aheadOfBuild ?? null };
  const serialized = JSON.stringify(result, null, 2);
  if (output) writeFileSync(output, serialized, {encoding:'utf8',flag:'wx'});
  else process.stdout.write(serialized + '\n');
} catch (e) { console.error(e instanceof Error ? e.message : String(e)); process.exitCode = 1; }
