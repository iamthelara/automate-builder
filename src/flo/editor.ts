/** Typed edit operations for the local desktop editor. Native fields not edited
 * are preserved. Readable JSON is deliberately not treated as a native backup. */
import { CURRENT_VERSION, schema } from './codec.ts';
import { editableFields, fieldKind, fieldLabel, hasInputPort } from './blocks.ts';
import { integerBox, isExpression, isPrimitiveBox, primitiveText, renderExpression, variableRef, UNKNOWN, TRUNCATED } from './expr.ts';
import { parseExpression } from './exprparse.ts';
import { catalog, connect, createBlock, deleteBlock, disconnect, emptyModel, fromModel, portOps, toModel, validateModel } from './model.ts';
import type { Block, FlowModel } from './model.ts';
import type { FloObject } from './types.ts';

const scalar = new Set(['expression','variable','variable-array','integer','text','flag','number','bigint']);
function active(b:Block, version:number, name:string) {
  return schema[String(b.typeId)]?.ops?.find(o=>o.f===name && (o.min??0)<=version && version<=(o.max??Infinity));
}
function textValue(v:unknown, kind:string):string|null {
  if(v==null) return null;
  if(kind==='variable-array') {
    const a=(v as {_arr?:unknown[]})._arr;
    if(!Array.isArray(a)) return null;
    return JSON.stringify(a.map(x=>x==null?null:String((x as FloObject).X)));
  }
  if(isPrimitiveBox(v)) return primitiveText(v);
  if(isExpression(v)) return renderExpression(v);
  if(typeof v==='number'||typeof v==='string'||typeof v==='bigint') return String(v);
  return null;
}
export function fieldRows(b:Block,version:number) {
  return editableFields(b.typeId).filter(f=>active(b,version,f.name)).map(f=>{
    const kind=fieldKind(b.typeId,f.name)??'opaque';
    const value=textValue(b.raw[f.name],kind);
    return {name:f.name,label:fieldLabel(f.name),kind,value,
      editable:scalar.has(kind) && (b.raw[f.name]==null || (value!==null && !value.includes(UNKNOWN) && !value.includes(TRUNCATED)))};
  });
}
function checkedInt(s:string,min:number,max:number) {
  if(!/^[+-]?\d+$/.test(s.trim())) throw new Error('Expected an integer');
  const n=Number(s); if(!Number.isSafeInteger(n)||n<min||n>max) throw new Error('Integer outside valid range');
  return n;
}
function variable(s:string) {
  const v=parseExpression(s) as FloObject;
  if(!v || v._type!==102) throw new Error('Expected a variable name');
  return variableRef(String(v.X));
}
export function setArgument(b:Block,version:number,name:string,value:string|null) {
  const row=fieldRows(b,version).find(f=>f.name===name);
  if(!row||!row.editable) throw new Error('Unsupported or inactive field '+name);
  const op=active(b,version,name)!;
  if(value===null) {
    if(op.op==='obj'||op.op==='utf_null') { b.raw[name]=null;return; }
    if(row.kind==='variable-array') { b.raw[name]={_arr:[]};return; }
    throw new Error('This field cannot be unset');
  }
  if(typeof value!=='string') throw new Error('Field value must be text or null');
  switch(row.kind) {
    case 'expression': {const v=parseExpression(value); if(v==null) throw new Error('Empty expression: use Unset instead'); b.raw[name]=v;break;}
    case 'variable': b.raw[name]=variable(value);break;
    case 'variable-array': {
      const a:unknown=JSON.parse(value);
      if(!Array.isArray(a)||a.some(v=>v!==null&&typeof v!=='string')) throw new Error('Expected JSON array of variable names or null');
      b.raw[name]={_arr:a.map(v=>v===null?null:variable(v))};break;
    }
    case 'integer': b.raw[name]=integerBox(checkedInt(value,-2147483648,2147483647));break;
    case 'text': b.raw[name]=value;break;
    case 'flag': b.raw[name]=checkedInt(value,0,1);break;
    case 'bigint': {
      if(!/^[+-]?\d+$/.test(value.trim())) throw new Error('Expected 64-bit integer');
      const n=BigInt(value);
      if(n<-(1n<<63n)||n>(1n<<63n)-1n) throw new Error('64-bit integer outside range');
      b.raw[name]=n;break;
    }
    case 'number': {
      if(op.op==='f32'||op.op==='f64') {
        if(!value.trim()||!Number.isFinite(Number(value))) throw new Error('Expected finite number');
        b.raw[name]=Number(value);
      } else {
        const range=op.op==='i16'?[-32768,32767]:op.op==='uvar32'?[0,4294967295]:[-2147483648,2147483647];
        b.raw[name]=checkedInt(value,range[0],range[1]);
      }break;
    }
    default: throw new Error('Unsupported field '+name);
  }
}
function coord(n:unknown) {
  if(typeof n!=='number'||!Number.isSafeInteger(n)||n < -2147483648||n>2147483647) throw new Error('Invalid grid coordinate');
  return n;
}
function block(m:FlowModel,id:unknown) {
  const b=m.blocks.find(b=>b.id===String(id));if(!b)throw new Error('Unknown block '+String(id));return b;
}
function validPort(m:FlowModel,b:Block,port:unknown) {
  if(typeof port!=='string'||!portOps(b.typeId).some(p=>p.f===port&&(p.min??0)<=m.version&&m.version<=(p.max??Infinity)))throw new Error('Invalid output port');
  return port;
}
export function link(m:FlowModel,from:unknown,port:unknown,to:unknown) {
  const a=block(m,from), b=block(m,to);
  if(!hasInputPort(b.typeId)) throw new Error('Target has no input port');
  connect(m,a.id,validPort(m,a,port),b.id);
}
export function applyEdit(m:FlowModel, request:Record<string,unknown>) {
  if(m.aheadOfBuild || m.version>CURRENT_VERSION) throw new Error('Newer native format is read-only');
  switch(request.op) {
    case 'add': {
      const type=Number(request.typeId); if(!catalog[String(type)])throw new Error('Unknown block type');
      const b=createBlock(m,type,coord(request.x),coord(request.y));
      // Blocks added to an older flow must not silently lose required fields.
      if(m.version!==CURRENT_VERSION) throw new Error('Creating blocks requires the current native format');
      return b.id;
    }
    case 'delete': {const b=block(m,request.id);deleteBlock(m,b.id);return null;}
    case 'move': {const b=block(m,request.id);b.x=coord(request.x);b.y=coord(request.y);return b.id;}
    case 'edit': {
      const b=block(m,request.id);
      if(request.x!==undefined)b.x=coord(request.x);
      if(request.y!==undefined)b.y=coord(request.y);
      if(!request.fields || typeof request.fields!=='object'||Array.isArray(request.fields))throw new Error('Missing field changes');
      for(const [k,v] of Object.entries(request.fields)) {
        if(v!==null&&typeof v!=='string')throw new Error('Invalid field value');
        setArgument(b,m.version,k,v);
      }
      return b.id;
    }
    case 'connect': link(m,request.id,request.port,request.to);return String(request.id);
    case 'disconnect': {const b=block(m,request.id);disconnect(m,b.id,validPort(m,b,request.port));return b.id;}
    default: throw new Error('Unknown edit action');
  }
}
export function checkedBytes(m:FlowModel):Uint8Array {
  const errors=validateModel(m);if(errors.length)throw new Error(errors.join('\n'));
  const bytes=fromModel(m), again=toModel(bytes);
  if(again.blocks.length!==m.blocks.length||again.connections.length!==m.connections.length)throw new Error('Native graph failed verification');
  if(!Buffer.from(fromModel(again)).equals(Buffer.from(bytes)))throw new Error('Native round-trip failed');
  return bytes;
}
type PlainBlock={id:unknown;type?:string;typeId?:number;x?:number;y?:number;args?:Record<string,unknown>;next?:Record<string,unknown>};
export function importReadableJSON(doc:unknown):FlowModel {
  if(!doc||typeof doc!=='object')throw new Error('Expected a flow JSON object');
  const d=doc as {format?:string;version?:number;blocks?:PlainBlock[];nativeBase64?:string};
  if(d.format==='automate-builder/native-backup@1') {
    if(typeof d.nativeBase64!=='string')throw new Error('Missing native backup bytes');
    return toModel(Buffer.from(d.nativeBase64,'base64'));
  }
  if(!Array.isArray(d.blocks)||!d.blocks.length)throw new Error('Missing blocks');
  if(d.format && !['automate-builder/flow@1','automate-web-builder/flow@1'].includes(d.format))throw new Error('Unsupported JSON format');
  const version=d.version??CURRENT_VERSION;
  if(version!==CURRENT_VERSION)throw new Error('Readable JSON import requires format v'+CURRENT_VERSION);
  const m=emptyModel();m.blocks=[];m.order=[];m.nextId=1n;
  const ids=new Map<string,string>();
  for(const item of d.blocks) {
    if(!item||item.id==null||ids.has(String(item.id)))throw new Error('Missing or duplicate block ID');
    const type=item.typeId??Object.values(catalog).find(c=>c.name===item.type)?.id;
    if(type===undefined||!catalog[String(type)])throw new Error('Unknown block type '+String(item.type??type));
    const b=createBlock(m,type,coord(item.x??0),coord(item.y??0));
    ids.set(String(item.id),b.id);
    for(const [name,value] of Object.entries(item.args??{})) {
      if(value===null)continue;
      if(!['string','number','boolean'].includes(typeof value))throw new Error('Unsupported JSON argument '+name);
      try {setArgument(b,m.version,name,typeof value==='boolean'?(value?'1':'0'):String(value));}
      catch(e){throw new Error('Block '+String(item.id)+' field '+name+': '+(e as Error).message);}
    }
  }
  for(const item of d.blocks)for(const [port,to] of Object.entries(item.next??{})) {
    const target=ids.get(String(to));if(!target)throw new Error('Unknown target '+String(to));
    link(m,ids.get(String(item.id)),port,target);
  }
  return m;
}
