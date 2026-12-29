import {Connection,PublicKey} from '@solana/web3.js';
import {unstable_cache} from 'next/cache';
import {G,route,SHOPS} from '../../../lib/server.mjs';
import {read,totals} from '../../../lib/activity.mjs';
import {pda} from '../../../lib/base.mjs';
import saved from '../../../config/activity.json';
export const dynamic='force-dynamic';

// The public devnet node only lets history be read slowly. So what happened before the last save is in
// config/activity.json (node scripts/activity.mjs), and only newer transactions are read here, a few at a
// time, each one once. Everyone shares the same answer for 20 seconds.
const cfg=G.cfg, local=!!process.env.GULAR_CONFIG, past=local?{records:[],newest:{}}:saved;
const conn=new Connection(process.env.RPC_URL||'https://api.devnet.solana.com',{commitment:'confirmed',disableRetryOnRateLimit:true});
const PER_READ=15;
const one=unstable_cache(async signature=>{
  const t=await conn.getTransaction(signature,{commitment:'confirmed',maxSupportedTransactionVersion:0});
  if(!t)throw Error('not there yet');
  return read(signature,t,cfg);
},['gular-activity-1'],{revalidate:false});
const found=new Map();      // signature -> line, or null when there is nothing to show
let coins={at:0,list:[]}, last=null, busy=null;

async function fresh(){
  const lists=await Promise.all([cfg.rewards,cfg.testUsdc].map(a=>
    conn.getSignaturesForAddress(new PublicKey(a),{until:past.newest[a],limit:1000},'confirmed')));
  const known=new Set(past.records.map(r=>r.signature));
  const todo=[...new Map(lists.flat().filter(s=>!s.err&&!known.has(s.signature)).map(s=>[s.signature,s])).values()]
    .filter(s=>!found.has(s.signature)).sort((a,b)=>b.blockTime-a.blockTime);
  let done=0;
  for(const s of todo.slice(0,PER_READ)){ try{ found.set(s.signature,await one(s.signature)); done++ }catch{ break } }
  return todo.length-done;
}

async function answer(){
  let unread=0, stale=false;
  try{ unread=await fresh() }catch(e){ console.error(e.message); stale=true }
  const records=[...past.records,...[...found.values()].filter(Boolean)].sort((a,b)=>b.at-a.at);
  if(Date.now()-coins.at>60000||records.some(r=>r.kind==='launch'&&r.at*1000>coins.at-20000&&!coins.list.some(c=>c.gate===r.gate))){    // a new coin needs its name now
    try{ coins={at:Date.now(),list:(await G.board()).map(c=>({...c,gate:pda(['gate',new PublicKey(c.mint)],new PublicKey(cfg.rewards)).toBase58()}))} }catch(e){ console.error(e.message) } }
  const now=Math.floor(Date.now()/1000);
  const recent=records.slice(0,20).map(({wallet,gate,...r})=>{ const c=coins.list.find(x=>x.gate===gate);
    return {...r,who:wallet?wallet.slice(0,4)+'…'+wallet.slice(-4):'',coin:c?.name||'',shop:c?.demo?SHOPS[c.demo].name:''} });
  return {stats:totals(records,now),recent,unread,stale,serverTime:now};
}

export const GET=route(async()=>{
  if(!last||Date.now()-last.at>20000){
    busy??=answer().then(value=>{ last={at:Date.now(),value} }).finally(()=>{ busy=null });
    if(!last)await busy; else busy.catch(e=>console.error(e.message));
  }
  return Response.json(last.value,{headers:{'cache-control':'public, max-age=0, s-maxage=20, stale-while-revalidate=120'}});
});
