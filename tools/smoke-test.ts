import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { emptyModel, createBlock, connect, toModel, fromModel } from '../src/flo/model.ts';
import { parseFlo, writeFlo } from '../src/flo/codec.ts';
import { applyEdit, checkedBytes, setArgument, importReadableJSON } from '../src/flo/editor.ts';
import { renderExpression } from '../src/flo/expr.ts';
import { diagnoseFlow } from '../src/flo/diagnostics.ts';
import { routeConnections } from '../src/flo/view-layout.ts';

test('native binary round-trip and editor operations without npm packages',()=>{
  const m=emptyModel(), b=createBlock(m,1058,4,6);
  setArgument(b,m.version,'expression','1 + 2 = 3');
  connect(m,m.blocks[0].id,'onComplete',b.id);
  const bytes=checkedBytes(m);
  assert.deepEqual(writeFlo(parseFlo(bytes)),bytes);
  assert.deepEqual(fromModel(toModel(bytes)),bytes);
  const n=toModel(bytes);
  assert.equal(renderExpression(n.blocks[1].raw.expression),'1 + 2 = 3');
  applyEdit(n,{op:'move',id:b.id,x:8,y:12});
  assert.equal(toModel(checkedBytes(n)).blocks[1].x,8);
  assert.equal(routeConnections(n).length,1);
});
test('readable JSON, diagnostics and rejected invalid connections',()=>{
  const m=importReadableJSON({format:'automate-builder/flow@1',version:115,blocks:[
    {id:'1',type:'FlowBeginning',x:4,y:0,next:{onComplete:'2'}},
    {id:'2',type:'ExpressionDecision',x:4,y:6,args:{expression:'1 = 1'}}
  ]});
  assert.equal(renderExpression(toModel(checkedBytes(m)).blocks[1].raw.expression),'1 = 1');
  const b=createBlock(m,1120,8,10);
  assert.ok(diagnoseFlow(m).some(x=>x.blockId===b.id&&x.source==='Graph'));
  assert.throws(()=>applyEdit(m,{op:'connect',id:m.blocks[0].id,port:'invalid',to:b.id}));
});
test('standalone native CLI entry points',()=>{
  const dir=mkdtempSync(join(tmpdir(),'automate-smoke-'));
  try {
    const run=(name:string,...args:string[])=>execFileSync(process.execPath,[fileURLToPath(new URL('./'+name+'.ts',import.meta.url)),...args],{encoding:'utf8'});
    const flo=join(dir,'test.flo'), report=join(dir,'report.json');
    run('edit-flow','new','-',flo);
    run('view-flow',flo,report);
    const doc=JSON.parse(readFileSync(report,'utf8'));
    assert.equal(doc.blocks.length,1);
    assert.ok(Array.isArray(doc.diagnostics));
    assert.ok(Array.isArray(doc.routes));
  }finally{rmSync(dir,{recursive:true,force:true});}
});
