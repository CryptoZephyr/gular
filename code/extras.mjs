import {World,Gular,rec,W,T,T22,pct} from './lib.mjs'; const {Keypair,SystemProgram}=W;
// 1) patient cheater: buys low, waits for customer rewards to lift the price, sells, repeats. Customers never sell.
for(const [k,pre,cust] of [[1.25,.1,.1],[1.25,.2,.05],[1.25,.4,.1],[1.25,.5,.02],[2,.4,.1]]){ const w=new World(); const g=await new Gular(w,{k}).setup(g_quote(100)); const cap=g.quote*10000n/9975n; const f=x=>cap*BigInt(Math.round(x*10000))/10000n;
  const self=w.user(); let spent=0n,paid=0n,cycles=0; const cs=[]; const room=()=>cap-BigInt(g.state().quoteReserve.toString())*10000n/9975n;
  while(cycles<60){ const b=f(pre); if(room()<=b+f(cust)+f(.001))break; g.reward(self.publicKey,b); spent+=b; const c=w.user(); g.reward(c.publicKey,f(cust)); paid+=f(cust); cs.push([c,f(cust)]); const r=g.sell(self); if(!r.ok)throw Error(r.err); cycles++; }
  const back=w.bal(g.stockAta(self.publicKey)); let got=0n,last; for(const [c,a] of cs){g.sell(c);const o=w.bal(g.stockAta(c.publicKey));got+=o;last=Number(o)/Number(a)*100}
  rec('030',`patient cheater at ${k}x, ${cycles} rounds of ${pre*100}% in and out`,null,`profit ${pct(back-spent,paid)} of customer rewards; customers then get ${pct(got,paid)}, last ${last.toFixed(1)}%`); }
function g_quote(n){return 100_000_000000n*BigInt(n)}
// 2) a stock token shaped like real tokenized stocks (Token-2022 with an issuer permanent delegate) as the quote
for(const [name,ext,mk] of [['issuer permanent delegate',T.ExtensionType.PermanentDelegate,(k,a)=>T.createInitializePermanentDelegateInstruction(k,a,T22)],['plain Token-2022, no extras',null,null]]){ const w=new World(); const auth=w.user(), sm=Keypair.generate(); const len=T.getMintLen(ext?[ext]:[]);
  w.must([SystemProgram.createAccount({fromPubkey:auth.publicKey,newAccountPubkey:sm.publicKey,space:len,lamports:Number(w.svm.minimumBalanceForRentExemption(BigInt(len))),programId:T22}),...(mk?[mk(sm.publicKey,auth.publicKey)]:[]),T.createInitializeMint2Instruction(sm.publicKey,6,auth.publicKey,null,T22)],[auth,sm]);
  const g=new Gular(w,{stock:sm.publicKey,stockProg:T22,stockAuth:auth}); const r=w.send([await g.cfgIx()],[g.shop,g.cfgK]); rec('extra',`stock is Token-2022 with ${name}`,null,r.ok?'Meteora accepts it':'Meteora REFUSES it: '+r.err.split('|')[1]);
  if(r.ok){const g2=await new Gular(w,{stock:sm.publicKey,stockProg:T22,stockAuth:auth}).setup();const c=w.user();const a=g2.reward(c.publicKey,1000_000000n),b=g2.sell(c);rec('extra','reward and sale with that stock',b.ok,`${a.cu} and ${b.cu} CU`)} }
