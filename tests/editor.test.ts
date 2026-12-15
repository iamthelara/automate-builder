import { describe, expect, it } from 'vitest';
import { applyEdit, checkedBytes, importReadableJSON, setArgument } from '../src/flo/editor';
import { createBlock, emptyModel, toModel } from '../src/flo/model';
import { renderExpression } from '../src/flo/expr';
describe('desktop editing',()=>{
  it('writes an actual expression and preserves unchanged native fields',()=>{
    const m=emptyModel();const d=createBlock(m,1058,4,6);
    setArgument(d,m.version,'expression','1 + 2 = 3');
    applyEdit(m,{op:'connect',id:m.blocks[0].id,port:'onComplete',to:d.id});
    const b=toModel(checkedBytes(m));
    expect(renderExpression(b.blocks.find(x=>x.id===d.id)!.raw.expression)).toBe('1 + 2 = 3');
    expect(b.connections).toHaveLength(1);
    applyEdit(b,{op:'move',id:d.id,x:8,y:12});
    expect(toModel(checkedBytes(b)).blocks.find(x=>x.id===d.id)!.x).toBe(8);
  });
  it('imports expression JSON with typed variables, not string literals',()=>{
    const m=importReadableJSON({format:'automate-builder/flow@1',version:115,blocks:[
      {id:'1',type:'FlowBeginning',x:4,y:0,next:{onComplete:'2'}},
      {id:'2',type:'ExpressionDecision',x:4,y:6,args:{expression:'1 = 1'}}
    ]});
    expect(renderExpression(toModel(checkedBytes(m)).blocks[1].raw.expression)).toBe('1 = 1');
  });
  it('rejects dangling and invalid connections',()=>{
    const m=emptyModel();expect(()=>applyEdit(m,{op:'connect',id:m.blocks[0].id,port:'invalid',to:m.blocks[0].id})).toThrow();
    expect(()=>importReadableJSON({blocks:[{id:'1',type:'FlowBeginning',next:{onComplete:'missing'}}]})).toThrow(/Unknown target/);
  });
});
