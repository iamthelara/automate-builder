import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalog, emptyModel, toModel } from '../src/flo/model.ts';
import { blockCategory } from '../src/flo/blocks.ts';
import { applyEdit, checkedBytes, importReadableJSON } from '../src/flo/editor.ts';

const [action,input,output,requestFile]=process.argv.slice(2);
try {
  if(action==='catalog') {
    console.log(JSON.stringify(Object.values(catalog).map(b=>({id:b.id,name:b.name,title:b.title??b.name,category:blockCategory(b)}))));
  } else if(action==='backup') {
    if(!input||!output||resolve(input)===resolve(output)||!output.toLowerCase().endsWith('.json'))throw new Error('Provide different input and JSON output paths');
    const bytes=readFileSync(input);toModel(bytes);
    writeFileSync(output,JSON.stringify({format:'automate-builder/native-backup@1',nativeBase64:bytes.toString('base64')},null,2),{flag:'wx'});
  } else {
    if(!output||!output.toLowerCase().endsWith('.flo')||(input&&resolve(input)===resolve(output)))throw new Error('Provide a new .flo output path');
    let bytes:Uint8Array;let selected:string|null=null;
    if(action==='new')bytes=checkedBytes(emptyModel());
    else if(action==='import') {
      const doc=JSON.parse(readFileSync(input,'utf8').replace(/^\uFEFF/,''));
      const m=importReadableJSON(doc);
      bytes=doc.format==='automate-builder/native-backup@1'?Buffer.from(doc.nativeBase64,'base64'):checkedBytes(m);
    } else if(action==='edit') {
      const m=toModel(readFileSync(input));selected=applyEdit(m,JSON.parse(readFileSync(requestFile,'utf8').replace(/^\uFEFF/,'')));
      bytes=checkedBytes(m);
    } else throw new Error('Usage: edit-flow.ts new - out.flo | import in.json out.flo | edit in.flo out.flo request.json | catalog | backup in.flo out.json');
    writeFileSync(output,bytes,{flag:'wx'});console.log(JSON.stringify({selected}));
  }
} catch(e) { console.error(e instanceof Error?e.message:String(e));process.exitCode=1; }
