import { describe, expect, it } from 'vitest';
import { emptyModel, createBlock, connect } from '../src/flo/model';
import { diagnoseFlow } from '../src/flo/diagnostics';
describe('desktop diagnostics',()=>{
  it('reports disconnected blocks and clears the graph warning after connecting',()=>{
    const m=emptyModel(), b=createBlock(m,1120,4,6);
    expect(diagnoseFlow(m).some(x=>x.blockId===b.id&&x.source==='Graph')).toBe(true);
    connect(m,m.blocks[0].id,'onComplete',b.id);
    expect(diagnoseFlow(m).some(x=>x.blockId===b.id&&x.source==='Graph')).toBe(false);
  });
  it('detects invalid output and duplicate output conflicts',()=>{
    const m=emptyModel(), b=createBlock(m,1120,4,6);
    m.connections.push({from:m.blocks[0].id,port:'bogus',to:b.id},{from:m.blocks[0].id,port:'bogus',to:b.id});
    expect(diagnoseFlow(m).filter(x=>x.source==='Graph'&&x.severity==='error').length).toBeGreaterThanOrEqual(2);
  });
});
