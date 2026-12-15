import { describe, expect, it } from 'vitest';
import { createBlock, connect, emptyModel } from '../src/flo/model';
import { routeConnections } from '../src/flo/view-layout';
describe('desktop lane layout',()=>{
  it('uses only horizontal and vertical segments and respects port endpoints',()=>{
    const m=emptyModel(),a=m.blocks[0];
    const d=createBlock(m,1058,0,6),y=createBlock(m,1120,0,12),n=createBlock(m,1120,8,12);
    connect(m,a.id,'onComplete',d.id);connect(m,d.id,'onPositive',y.id);connect(m,d.id,'onNegative',n.id);
    const routes=routeConnections(m);
    expect(routes).toHaveLength(3);
    for(const r of routes) for(let i=1;i<r.points.length;i++) expect(r.points[i].x===r.points[i-1].x || r.points[i].y===r.points[i-1].y).toBe(true);
    const no=routes.find(r=>r.port==='onNegative')!;
    expect(no.points[0]).toEqual({x:96,y:180});expect(no.points.at(-1)).toEqual({x:240,y:288});
  });
});
