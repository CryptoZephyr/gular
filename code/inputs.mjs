// Meteora's two programs, which the local simulator loads. They aren't stored in this repo. They're under Meteora's
// own licence, so each one is downloaded from Meteora's GitHub at a fixed commit and checked before it's used.
import {createHash} from 'crypto'; import {readFileSync,writeFileSync,existsSync,mkdirSync,renameSync} from 'fs';
import {execFileSync} from 'child_process'; import {fileURLToPath} from 'url'; import path from 'path';
const me=fileURLToPath(import.meta.url), DIR=path.join(path.dirname(me),'..','inputs'), RAW='https://raw.githubusercontent.com/MeteoraAg/';

export const INPUTS={
  'dynamic_bonding_curve.so':{ sha256:'9706cee1961f8a71eab78ef12ae920e0d87eace365a1d12a44748701a90727c2',
    url:RAW+'dynamic-bonding-curve-sdk/5ce6429b889eb87d2d34ef348151bda5f51c9240/packages/dynamic-bonding-curve/tests/fixtures/dynamic_bonding_curve.so' },
  'damm_v2.so':{ sha256:'586ed1f98c38db6cc4f3f03382575a2ae82671c0532a29aeddd8aa77c56924c9',
    url:RAW+'dynamic-bonding-curve/4d8f638bca11ddd6e9a84bde3d8077abd4fbc127/tests/fixtures/damm_v2.so' },
};
const right=(file,sha256)=>existsSync(file)&&createHash('sha256').update(readFileSync(file)).digest('hex')===sha256;

// where the simulator should load a program from. SO_DIR points at your own copies, and those aren't checked
export function inputPath(name){
  if(process.env.SO_DIR) return path.join(process.env.SO_DIR,name);
  const file=path.join(DIR,name);
  if(!right(file,INPUTS[name].sha256)) execFileSync(process.execPath,[me],{stdio:'inherit'});
  return file;
}

async function fetchAll(){
  mkdirSync(DIR,{recursive:true});
  for(const [name,{url,sha256}] of Object.entries(INPUTS)){
    const file=path.join(DIR,name); if(right(file,sha256)) continue;
    console.log(`downloading ${name} from Meteora`);
    let why;
    try{ const r=await fetch(url); if(!r.ok) throw Error(`the server answered ${r.status}`);
      const data=Buffer.from(await r.arrayBuffer());
      if(createHash('sha256').update(data).digest('hex')!==sha256) throw Error('the file has a different checksum, so it was not saved');
      writeFileSync(file+'.part',data); renameSync(file+'.part',file) }
    catch(e){ why=e.cause?.message||e.message }
    if(why){ console.error(`\nCould not get ${name}: ${why}.\nDownload it by hand to inputs/${name} and run again:\n  ${url}\n  sha256 ${sha256}\n`); process.exit(1) }
  }
}
if(process.argv[1]===me) await fetchAll();
