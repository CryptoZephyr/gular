import {World,Gular,rec,W,T,T22,pct,DBC,pda,disc,m,depth} from './lib.mjs'; const {Keypair,SystemProgram,PublicKey}=W; const E=T.ExtensionType;
// a stock with the same Token-2022 features as xStocks and Backpack stocks, and a Meteora "token badge" written straight into the simulator
function mkStock(w,mult){ const a=w.user(), s=Keypair.generate(), k=s.publicKey, A=a.publicKey; const ex=[E.MetadataPointer,E.PermanentDelegate,E.DefaultAccountState,E.ScaledUiAmountConfig,E.PausableConfig,E.ConfidentialTransferMint,E.TransferHook].filter(x=>x!==undefined);
  const len=T.getMintLen(ex.filter(x=>x!==E.ConfidentialTransferMint)); 
  w.must([SystemProgram.createAccount({fromPubkey:A,newAccountPubkey:k,space:len,lamports:Number(w.svm.minimumBalanceForRentExemption(BigInt(len))),programId:T22}),
   T.createInitializeMetadataPointerInstruction(k,A,k,T22),T.createInitializePermanentDelegateInstruction(k,A,T22),T.createInitializeDefaultAccountStateInstruction(k,T.AccountState.Initialized,T22),
   T.createInitializeScaledUiAmountConfigInstruction(k,A,mult,T22),T.createInitializePausableConfigInstruction(k,A,T22),T.createInitializeTransferHookInstruction(k,A,PublicKey.default,T22),
   T.createInitializeMint2Instruction(k,6,A,A,T22)],[a,s]); return {a,k}; }
function badge(w,k){ const b=pda(['token_badge',k],DBC)[0]; const d=Buffer.alloc(168); disc('account:TokenBadge').copy(d,0); k.toBuffer().copy(d,8);
  w.svm.setAccount({address:b.toBase58(),data:d,executable:false,lamports:w.svm.minimumBalanceForRentExemption(168n),programAddress:DBC.toBase58(),space:168n}); return b; }
class G extends Gular{ async cfgIx(){const i=await super.cfgIx(); if(this.badge)i.keys.push(m(this.badge));return i} async poolIx(){const i=await super.poolIx(); if(this.badge)i.keys.push(m(this.badge));return i} }
{ const w=new World(),s=mkStock(w,1); const g=new G(w,{stock:s.k,stockProg:T22,stockAuth:s.a}); const r=w.send([await g.cfgIx()],[g.shop,g.cfgK]); rec('034','no badge: Meteora refuses the stock',!r.ok,r.ok?'accepted':'InvalidQuoteMint'); }
const w=new World(); 
// this older program file has no badge support, so open the pool on a plain Token-2022 stock, then turn that stock into a real-style one in place
const auth=w.user(), sm=Keypair.generate(); { const len=T.getMintLen([]); w.must([SystemProgram.createAccount({fromPubkey:auth.publicKey,newAccountPubkey:sm.publicKey,space:len,lamports:Number(w.svm.minimumBalanceForRentExemption(BigInt(len))),programId:T22}),T.createInitializeMint2Instruction(sm.publicKey,6,auth.publicKey,null,T22)],[auth,sm]); }
const g=new G(w,{stock:sm.publicKey,stockProg:T22,stockAuth:auth}); w.must([await g.cfgIx()],[g.shop,g.cfgK]); w.must([await g.poolIx(),...g.initIxs()],[g.shop,g.mintK]);
const s={...mkStock(w,1),k:sm.publicKey}; const rich=mkStock(w,1); s.a=rich.a; const put=(k,data)=>w.svm.setAccount({address:k.toBase58(),data,executable:false,lamports:w.svm.minimumBalanceForRentExemption(BigInt(data.length)),programAddress:T22.toBase58(),space:BigInt(data.length)});
{ const d=Buffer.from(w.acc(rich.k).data); for(let i=0;i+32<=d.length;i++) if(d.subarray(i,i+32).equals(rich.k.toBuffer())) s.k.toBuffer().copy(d,i); put(s.k,d);
  const own=new PublicKey(T.unpackAccount(g.qv,{...w.acc(g.qv),data:Buffer.from(w.acc(g.qv).data),owner:T22},T22).owner); const x=T.getAssociatedTokenAddressSync(s.k,own,true,T22); w.must([T.createAssociatedTokenAccountInstruction(s.a.publicKey,x,own,s.k,T22)],[s.a]); put(g.qv,Buffer.from(w.acc(x).data)); }
g.shopStock=w.mintTo(s.k,s.a,g.shop.publicKey,g.quote*2n,T22);

const cs=[];const cap=g.quote*10000n/9975n; for(let i=0;i<40;i++){const c=w.user();const r=g.reward(c.publicKey,cap/42n);if(!i)rec('034','first reward',true,`depth ${depth(r.logs)}, ${r.cu} CU`);cs.push(c)}
const out=w.user(); w.mintTo(s.k,s.a,out.publicKey,1000_000000n,T22); { const r=w.send([g.mkAta(out.publicKey,out.publicKey),g.swapIx(out.publicKey,g.stockAta(out.publicKey),g.ata(out.publicKey),1000000n)],[out]); rec('034','outsider buys directly',!r.ok,r.ok?'WORKED':'refused '+r.err.slice(0,120)); }
// split-style change: display multiplier 1 -> 2
w.must([T.createUpdateMultiplierDataInstruction(s.k,s.a.publicKey,2,0n,[],T22)],[s.a]); let r=g.sell(cs[0]); rec('034','sale after a 2-for-1 split',r.ok,r.ok?pct(w.bal(g.stockAta(cs[0].publicKey)),cap/42n)+' back':r.err);
w.must([T.createPauseInstruction(s.k,s.a.publicKey,[],T22)],[s.a]); r=g.sell(cs[1]); rec('034','sale while the issuer pauses the stock',null,r.ok?'works':'STUCK '+r.err.slice(-90));
w.must([T.createResumeInstruction(s.k,s.a.publicKey,[],T22)],[s.a]); r=g.sell(cs[1]); rec('034','sale after the issuer unpauses',r.ok,r.ok?'works':r.err);
let last,stuck=0; for(const c of cs.slice(2)){const q=g.sell(c);if(!q.ok)stuck++;else last=w.bal(g.stockAta(c.publicKey))} rec('034','everyone else leaves, oldest first',!stuck,`stuck ${stuck}, last one out ${pct(last,cap/42n)}`);
