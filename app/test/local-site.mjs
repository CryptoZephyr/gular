// The whole site on the local simulator: no devnet, nothing spent, fresh throwaway keys each run.
//   npm run build && node test/local-site.mjs     then open http://localhost:3000
import {createServer} from 'http'; import {spawn} from 'child_process'; import {createRequire} from 'module';
import {PublicKey,VersionedTransaction} from '@solana/web3.js';
const require=createRequire(new URL('../../code/lib.mjs',import.meta.url));
const {main}=await import('../../code/devnet.mjs'), {localNet}=await import('../../code/devnet-local.mjs'), {setup}=await import('../../code/demo.mjs');
const L=require('litesvm'), {getTransactionDecoder}=require('@solana/kit');

const {conn,keysDir}=localNet({sol:4}), quiet=()=>{};
await main({conn,keysDir,buildDir:keysDir+'/build',log:quiet});
const {config,env}=await setup({conn,keysDir,log:quiet,write:false,outDir:keysDir});

const account=a=>a&&{data:[a.data.toString('base64'),'base64'],owner:a.owner.toBase58(),lamports:a.lamports,executable:a.executable,rentEpoch:0,space:a.data.length};
const tx=b64=>VersionedTransaction.deserialize(Buffer.from(b64,'base64'));
const value=v=>({context:{slot:Number(conn.svm.getClock().slot)},value:v});
const calls={
  getGenesisHash:()=>'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG',       // the site refuses any other cluster
  getLatestBlockhash:()=>value({blockhash:conn.svm.latestBlockhash(),lastValidBlockHeight:1000}),
  getBlockHeight:()=>2, getSlot:()=>Number(conn.svm.getClock().slot),
  getAccountInfo:async([k])=>value(account(await conn.getAccountInfo(new PublicKey(k)))),
  getMultipleAccounts:async([ks])=>value(await Promise.all(ks.map(async k=>account(await conn.getAccountInfo(new PublicKey(k)))))),
  getProgramAccounts:async([p,o])=>(await conn.getProgramAccounts(new PublicKey(p),o)).map(x=>({pubkey:x.pubkey.toBase58(),account:account(x.account)})),
  getMinimumBalanceForRentExemption:([n])=>conn.getMinimumBalanceForRentExemption(n),
  getBalance:async([k])=>value(await conn.getBalance(new PublicKey(k))),
  sendTransaction:([b64,o])=>conn.sendRawTransaction(Buffer.from(b64,'base64'),o||{}),
  getSignatureStatuses:async([sigs])=>value(await Promise.all(sigs.map(async s=>{const x=(await conn.getSignatureStatus(s)).value; return x&&{slot:1,confirmations:null,...x}}))),
  simulateTransaction:async([b64,o])=>{ const r=await conn.simulateTransaction(tx(b64),{accounts:o?.accounts});
    return value({...r.value,accounts:r.value.accounts?.map(a=>a&&{executable:false,rentEpoch:0,lamports:0,owner:'11111111111111111111111111111111',...a})}) },
};
createServer((req,res)=>{ let body=''; req.on('data',d=>body+=d); req.on('end',async()=>{
  const q=JSON.parse(body), one=async({id,method,params})=>{
    conn.svm.setClock(Object.assign(conn.svm.getClock(),{unixTimestamp:BigInt(Math.floor(Date.now()/1000))}));   // the return window runs on real time
    try{ if(!calls[method])throw Error('not simulated: '+method); return {jsonrpc:'2.0',id,result:await calls[method](params||[])} }
    catch(e){ return {jsonrpc:'2.0',id,error:{code:-32002,message:e.message,data:{err:e.message,logs:e.logs||[]}}} } };
  res.setHeader('content-type','application/json'); res.end(JSON.stringify(Array.isArray(q)?await Promise.all(q.map(one)):await one(q))) }) })
.listen(8899,'127.0.0.1',()=>{
  const port=process.env.PORT||'3000';
  console.log(`Local copy ready. The site is on http://localhost:${port}. Explorer links won't open, since none of this is on devnet.`);
  const site=spawn('npx',['next','start','-p',port],{cwd:new URL('..',import.meta.url),stdio:'inherit',env:{...process.env,...env,GULAR_CONFIG:JSON.stringify(config),RPC_URL:'http://127.0.0.1:8899'}});
  site.on('exit',c=>process.exit(c||0));
});
