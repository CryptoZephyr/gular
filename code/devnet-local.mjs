// The rehearsal network for devnet.mjs --local: the handful of RPC calls it uses, answered by the local simulator.
// SO_DIR can point at other copies of Meteora's programs (for example ones downloaded from devnet).
import {createRequire} from 'module'; import {mkdtempSync,writeFileSync} from 'fs'; import {tmpdir} from 'os'; import path from 'path';
import {L,W,DBC,DAMM,DIR,pda} from './lib.mjs';
const require=createRequire(import.meta.url); const bs58=(x=>x.default||x)(require('bs58')), {getTransactionDecoder}=require('@solana/kit');
const {PublicKey,Keypair,VersionedTransaction}=W;

export function localNet({sol=1}={}){
  const svm=new L.LiteSVM(), so=process.env.SO_DIR||path.join(DIR,'..','inputs'), seen=new Map(), lamports=n=>BigInt(Math.round(n*1e9));
  svm.addProgramFromFile(DBC.toBase58(),so+'/dynamic_bonding_curve.so'); svm.addProgramFromFile(DAMM.toBase58(),so+'/damm_v2.so');
  svm.airdrop(pda(['pool_authority'],DBC)[0].toBase58(),lamports(100));
  const keysDir=mkdtempSync(path.join(tmpdir(),'gular-local-')), wallet=Keypair.generate();
  writeFileSync(path.join(keysDir,'wallet.json'),JSON.stringify([...wallet.secretKey]),{mode:0o600}); svm.airdrop(wallet.publicKey.toBase58(),lamports(sol));
  // the real network lists recent slots, and making a lookup table needs one of them
  const recent=[]; const tick=()=>{const s=svm.getClock().slot+1n; svm.warpToSlot(s); const h=svm.getSlotHashes()[0]; h.slot=s-1n; recent.unshift(h); recent.length=Math.min(recent.length,500); svm.setSlotHashes(recent); return Number(s)};
  const known=new Set();                     // every account a transaction has named, for getProgramAccounts
  const conn={ local:true, svm,
    getProgramAccounts:async(program,{filters=[]}={})=>{ const out=[]; for(const k of known){ const pubkey=new PublicKey(k), account=await conn.getAccountInfo(pubkey);
      if(account&&account.owner.equals(program)&&filters.every(f=>f.dataSize===undefined||account.data.length===f.dataSize))out.push({pubkey,account}) } return out },
    getAccountInfo:async k=>{const a=svm.getAccount(k.toBase58()); return a.exists?{data:Buffer.from(a.data),owner:new PublicKey(a.programAddress),lamports:Number(a.lamports),executable:a.executable}:null},
    getBalance:async k=>Number(svm.getBalance(k.toBase58())??0n),
    getMultipleAccountsInfo:async keys=>Promise.all(keys.map(k=>conn.getAccountInfo(k))),
    simulateTransaction:async(tx,{accounts}={})=>{ svm.withSigverify(false); const r=svm.simulateTransaction(getTransactionDecoder().decode(tx.serialize())); svm.withSigverify(true);
      if(r instanceof L.FailedTransactionMetadata)return {value:{err:String(r.err()),logs:r.meta().logs(),accounts:null}};
      const post=new Map(r.postAccounts().map(a=>[a.address,a]));
      return {value:{err:null,logs:r.meta().logs(),accounts:accounts?.addresses.map(k=>post.has(k)?{data:[Buffer.from(post.get(k).data).toString('base64'),'base64']}:null)}}; },
    getMinimumBalanceForRentExemption:async n=>Number(svm.minimumBalanceForRentExemption(BigInt(n))),
    getLatestBlockhash:async()=>{tick(); svm.expireBlockhash(); return {blockhash:svm.latestBlockhash(),lastValidBlockHeight:1}},
    getBlockHeight:async()=>2, getSlot:async c=>{const s=tick(); return c==='finalized'?s-1:s},
    getSignatureStatus:async s=>({value:seen.get(s)??null}),
    sendRawTransaction:async(raw,{skipPreflight}={})=>{ if(raw.length>1232) throw Error(`transaction too large: ${raw.length} of 1232 bytes`);
      const parsed=VersionedTransaction.deserialize(raw), sig=bs58.encode(parsed.signatures[0]); if(seen.has(sig))return sig; tick();
      for(const k of parsed.message.staticAccountKeys)known.add(k.toBase58());
      const r=svm.sendTransaction(getTransactionDecoder().decode(raw)), bad=r instanceof L.FailedTransactionMetadata;
      let err=null; if(bad){ const logs=r.meta().logs(), c=logs.join('\n').match(/custom program error: 0x([0-9a-f]+)/); err=c?{InstructionError:[0,{Custom:parseInt(c[1],16)}]}:String(r.err());
        if(!skipPreflight) throw Object.assign(Error(String(r.err()).slice(0,200)),{logs}) }
      seen.set(sig,{err,confirmationStatus:'confirmed'}); return sig } };
  return {conn,keysDir,wallet};
}
