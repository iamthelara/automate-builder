/** Read-only desktop canvas geometry. Original grid locations are preserved.
 * Routes are reconstructed from the stored connectivity, not Android's private
 * rendering implementation. Prefer short orthogonal paths outside block cards.
 */
import { outputPorts } from './blocks.ts';
import type { FlowModel } from './model.ts';
export type Point = { x: number; y: number };
export const CELL = 24, WIDTH = 96, HEIGHT = 72;
const GAP = 12;
type Rect = { x: number; y: number; right: number; bottom: number };
const point = (x: number,y: number): Point => ({x,y});
function compact(a: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of a) {
    const q = out.at(-1), r = out.at(-2);
    if (q && q.x===p.x && q.y===p.y) continue;
    if (q && r && ((r.x===q.x && q.x===p.x && (q.y-r.y)*(p.y-q.y)>=0) ||
      (r.y===q.y && q.y===p.y && (q.x-r.x)*(p.x-q.x)>=0))) out.pop();
    out.push(p);
  }
  return out;
}
function hits(a: Point,b: Point,r: Rect): boolean {
  if (a.x===b.x) return a.x>r.x && a.x<r.right && Math.max(a.y,b.y)>r.y && Math.min(a.y,b.y)<r.bottom;
  return a.y>r.y && a.y<r.bottom && Math.max(a.x,b.x)>r.x && Math.min(a.x,b.x)<r.right;
}
export function routeConnections(model: FlowModel) {
  const rects = new Map(model.blocks.map(b=>[b.id,{x:b.x*CELL,y:b.y*CELL,right:b.x*CELL+WIDTH,bottom:b.y*CELL+HEIGHT}]));
  const byId = new Map(model.blocks.map(b=>[b.id,b]));
  return model.connections.map(c=>{
    const a=rects.get(c.from),b=rects.get(c.to),src=byId.get(c.from);
    if(!a || !b || !src) return {...c,points:[],color:'#218AE6'};
    const port=outputPorts(src.typeId).find(p=>p.field===c.port);
    const side=port?.side ?? 'bottom';
    const s=side==='right'?point(a.right,a.y+HEIGHT/2):point(a.x+WIDTH/2,a.bottom);
    const t=point(b.x+WIDTH/2,b.y);
    const u=side==='right'?point(s.x+GAP,s.y):point(s.x,s.y+GAP);
    const v=point(t.x,t.y-GAP);
    const obstacles=[...rects.values()].map(r=>({x:r.x-4,y:r.y-4,right:r.right+4,bottom:r.bottom+4}));
    const candidates: Point[][]=[];
    const add=(...p:Point[])=>candidates.push(compact([s,u,...p,v,t]));
    if(u.x===v.x || u.y===v.y) add();
    add(point(u.x,v.y)); add(point(v.x,u.y));
    const xs=new Set([u.x,v.x,(u.x+v.x)/2,Math.min(a.x,b.x)-GAP,Math.max(a.right,b.right)+GAP]);
    const ys=new Set([u.y,v.y,(u.y+v.y)/2,Math.min(a.y,b.y)-GAP,Math.max(a.bottom,b.bottom)+GAP]);
    // Candidate lanes immediately outside the nearest block boundaries.
    for(const r of obstacles) {
      if(r.right>=Math.min(u.x,v.x)-CELL && r.x<=Math.max(u.x,v.x)+CELL &&
         r.bottom>=Math.min(u.y,v.y)-CELL && r.y<=Math.max(u.y,v.y)+CELL) {
        xs.add(r.x-8); xs.add(r.right+8); ys.add(r.y-8); ys.add(r.bottom+8);
      }
    }
    const nearest=(values:Set<number>,m:number)=>[...values].sort((a,b)=>Math.abs(a-m)-Math.abs(b-m)).slice(0,20);
    for(const x of nearest(xs,(u.x+v.x)/2)) add(point(x,u.y),point(x,v.y));
    for(const y of nearest(ys,(u.y+v.y)/2)) add(point(u.x,y),point(v.x,y));
    let best=candidates[0],score=Infinity;
    for(const p of candidates) {
      let cost=(p.length-2)*16;
      for(let i=1;i<p.length;i++) {
        const q=p[i-1],r=p[i]; cost+=Math.abs(q.x-r.x)+Math.abs(q.y-r.y);
        for(let j=0;j<obstacles.length;j++) {
          const id=model.blocks[j].id;
          if ((id===c.from && i===1)||(id===c.to && i===p.length-1)) continue;
          if(hits(q,r,obstacles[j])) cost+=100000;
        }
      }
      if(cost<score){score=cost;best=p;}
    }
    return {...c,points:best,color:port?.color??'#218AE6'};
  });
}
