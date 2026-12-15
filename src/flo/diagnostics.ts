import { validateModel, portOps } from './model.ts';
import { hasInputPort } from './blocks.ts';
import { lintFlow } from './lint.ts';
import type { FlowModel } from './model.ts';
export interface Diagnostic {
  severity: 'error' | 'warning' | 'info';
  source: string;
  blockId?: string;
  field?: string;
  message: string;
}
export function diagnoseFlow(m: FlowModel): Diagnostic[] {
  const out: Diagnostic[] = validateModel(m).map(message=>({
    severity:'error',source:'Structure',blockId:/^#(\d+)\b/.exec(message)?.[1],message
  }));
  for(const f of lintFlow(m)) out.push({severity:f.severity,source:'Lint',blockId:f.blockId,field:f.field,message:f.message});
  const byId=new Map(m.blocks.map(b=>[b.id,b]));
  const seen=new Set<string>(), adjacency=new Map<string,string[]>();
  for(const c of m.connections) {
    const from=byId.get(c.from),to=byId.get(c.to);
    const key=c.from+'\0'+c.port;
    if(seen.has(key)) out.push({severity:'error',source:'Graph',blockId:c.from,field:c.port,message:'Multiple connections use the same output port.'});
    seen.add(key);
    if(from&&!portOps(from.typeId).some(p=>p.f===c.port&&(p.min??0)<=m.version&&m.version<=(p.max??Infinity)))
      out.push({severity:'error',source:'Graph',blockId:c.from,field:c.port,message:'Unknown or inactive output port.'});
    if(to&&!hasInputPort(to.typeId))out.push({severity:'error',source:'Graph',blockId:c.to,message:'Connection targets a block without an input port.'});
    if(from&&to){const next=adjacency.get(c.from)??[];next.push(c.to);adjacency.set(c.from,next);}
  }
  const roots=m.blocks.filter(b=>b.entry?.layout==='block_beginning').map(b=>b.id);
  if(!roots.length)out.push({severity:'warning',source:'Graph',message:'No Flow beginning block was found.'});
  const reachable=new Set<string>(), queue=[...roots];
  while(queue.length){const id=queue.pop()!;if(reachable.has(id))continue;reachable.add(id);for(const n of adjacency.get(id)??[])queue.push(n);}
  for(const b of m.blocks)if(!reachable.has(b.id))out.push({severity:'warning',source:'Graph',blockId:b.id,message:'Not reachable through explicit connections from a Flow beginning; may be intentional for indirect control flow.'});
  if(m.aheadOfBuild)out.push({severity:'warning',source:'Format',message:'Newer native format: editing is disabled.'});
  return out.sort((a,b)=>({error:0,warning:1,info:2}[a.severity]-{error:0,warning:1,info:2}[b.severity]));
}
