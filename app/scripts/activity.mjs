// Saves what has happened so far to config/activity.json, so the site only has to read what is newer.
//   node scripts/activity.mjs     (read only, takes a few minutes on the public node)
import {readFileSync,writeFileSync,existsSync} from 'fs';
import {Connection,PublicKey} from '@solana/web3.js';
import {read} from '../lib/activity.mjs';
const at=f=>new URL('../config/'+f,import.meta.url), cfg=JSON.parse(readFileSync(at('devnet.json')));
const conn=new Connection(process.env.RPC_URL||'https://api.devnet.solana.com',{commitment:'finalized',disableRetryOnRateLimit:true});
const patient=async fn=>{ for(let wait=1000;;wait=Math.min(wait*2,8000)){ try{ return await fn() }catch(e){ if(!/429/.test(e.message))throw e; await new Promise(r=>setTimeout(r,wait)) } } };

const old=existsSync(at('activity.json'))?JSON.parse(readFileSync(at('activity.json'))):{records:[],newest:{}};
const records=new Map(old.records.map(r=>[r.signature,r])), newest={...old.newest}, todo=new Set();
for(const address of [cfg.rewards,cfg.testUsdc]){
  let before; const all=[];
  for(;;){ const page=await patient(()=>conn.getSignaturesForAddress(new PublicKey(address),{before,until:old.newest[address],limit:1000}));
    all.push(...page); if(page.length<1000)break; before=page.at(-1).signature }
  if(all.length)newest[address]=all[0].signature;
  for(const s of all) if(!s.err&&!records.has(s.signature))todo.add(s.signature);
}
console.log(todo.size,'new transactions to read');
for(const signature of todo){
  const t=await patient(()=>conn.getTransaction(signature,{maxSupportedTransactionVersion:0}));
  if(!t)throw Error('Devnet did not return '+signature);
  const line=read(signature,t,cfg); if(line)records.set(signature,line);
}
const list=[...records.values()].sort((a,b)=>b.at-a.at);
writeFileSync(at('activity.json'),JSON.stringify({newest,records:list},null,0)+'\n');
console.log('saved',list.length,'lines:',Object.entries(list.reduce((n,r)=>(n[r.kind]=(n[r.kind]||0)+1,n),{})).map(([k,v])=>v+' '+k).join(', '));
