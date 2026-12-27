import {World,ShopGular,shelf,depth,rec,pct,W,T,m,u64,SPL,T22,SYS} from './lib.mjs'; const {Keypair,SystemProgram,TransactionInstruction,VersionedTransaction}=W; const P='038';
const w=new World(),bank=w.user(),lesson=w.user(),usdc=w.mint(bank),cu=c=>c.publicKey,S=2_000_000_000000n; const D=1_000000n; // $1 of test USDC
const open=async(o={})=>{const g=await shelf(new ShopGular(w,o.base)).open({usdc,lesson,stock:S,...o}); g.makeTable(); return g}; const A=await open(), B=await open({base:{share:A,stock:A.stock,stockAuth:A.stockAuth},bonus:5000n});
const buyer=(usd=1000n)=>{const c=w.user(); if(usd)w.mintTo(usdc,bank,cu(c),usd*D); return c}; const cash=c=>w.bal(A.ata(cu(c),SPL,usdc)), coins=(g,c)=>w.bal(g.ata(cu(c)));
const go=(g,c,price,o={})=>w.sendRaw(w.v0(o.ixs||g.buyIxs(cu(c),price,o),o.signers||[g.shop,c,...(o.bonus===false?[]:[o.key||lesson])],g.table).serialize());
// 1) does it fit
{ const c=buyer(),sg=[A.shop,c,lesson]; const size=(ixs,s,t)=>{try{return w.v0(ixs,s,t).serialize().length}catch{return 'over'}}; const plain=size(A.buyIxs(cu(c),20n*D),sg),noAta=size([A.buyIx(cu(c),20n*D)],sg),noB=size([A.buyIx(cu(c),20n*D,{bonus:false})],[A.shop,c]);
  const r=go(A,c,20n*D); const b=A.record(cu(c)); rec(P,'payment, reward and bonus in one transaction',r.ok&&w.bal(A.till)===20n*D&&b.b===14000n&&coins(A,c)===b.t&&!!w.acc(A.marker(cu(c))),`paid $20, ${Number(b.b)/1e6} stock put in (0.004 reward + 0.01 bonus), depth ${depth(r.logs)}, ${r.cu} CU, ${r.size} of 1232 bytes`);
  rec(P,'(size) without a lookup table',null,`${plain} bytes with a new coin account, ${noAta} without one, ${noB} for a repeat buy with no bonus. The table holds ${A.table.state.addresses.length} addresses and costs the shop ${Number(A.tableRent)/1e9} SOL once`);
  const r2=go(A,c,20n*D,{bonus:false}); rec(P,'second purchase: normal reward, no bonus',r2.ok&&A.record(cu(c)).b===18000n,`+${Number(A.record(cu(c)).b-14000n)/1e6} stock, ${r2.cu} CU, ${r2.size} bytes`); }
{ const c=buyer(); rec(P,'finished the lesson, never bought',!A.record(cu(c))&&!w.acc(A.marker(cu(c)))&&coins(A,c)===0n,'gets nothing, and nothing was written on chain'); }
// 2) all or nothing, 3) attacks: every refusal must leave money, coins, pot, cap and marker untouched
const state=cs=>JSON.stringify([...cs.map(c=>[cash(c),coins(A,c),coins(B,c),!!w.acc(A.marker(cu(c)))]),...[A,B].map(g=>[w.bal(g.till),w.bal(g.shopStock),w.bal(g.pot),g.books(),Buffer.from(w.acc(g.terms).data).toString('hex')])],(k,v)=>typeof v==='bigint'?String(v):v);
const refuse=(what,cs,f,re)=>{const a=state(cs);let r;try{r=f()}catch(e){r={ok:false,err:'signature missing, '+e.message,logs:[]}} const same=state(cs)===a; rec(P,what,!r.ok&&same&&re.test(r.err+r.logs.join('\n')),r.ok?'WENT THROUGH':!same?'refused but something moved':'refused, nothing moved: '+(r.err==='SignatureFailure'?'signature no longer valid':r.err.match(/0x[0-9a-f]+ \w+/)?.[0]||r.err.split('|').pop().trim().slice(0,90)))};
const poor=buyer(5n),c1=buyer(),c2=buyer(),old=buyer(); go(A,old,20n*D,{bonus:false}); const X=[poor,c1,c2,old];
refuse('payment fails (customer has $5 of $20): no reward, no bonus',X,()=>go(A,poor,20n*D),/insufficient/);
refuse('reward fails (customer asks for more coins than it buys): no payment',X,()=>go(A,c1,20n*D,{min:99999n}),/TooLittleOut/);
{ const e=await open({stock:10000n}); refuse('shop has too little stock: no payment',X,()=>go(e,c1,20n*D),/insufficient/); const e2=await open({stock:14050n}); refuse('stock covers the reward but not the pot: no payment',X,()=>go(e2,c1,20n*D),/insufficient/); }
refuse('a later step in the same transaction fails: all undone',X,()=>go(A,c1,20n*D,{ixs:[...A.buyIxs(cu(c1),20n*D),T.createTransferInstruction(A.ata(cu(c1),SPL,usdc),A.till,cu(c1),10n**15n)]}),/insufficient/);
const fake=Keypair.generate(),thief=w.user();
refuse('no lesson: the lesson key never signed',X,()=>go(A,c1,20n*D,{edit:k=>{k[31].isSigner=false},signers:[A.shop,c1]}),/NoLessonProof/);
refuse('forged lesson: signed by a made-up key',X,()=>go(A,c1,20n*D,{edit:k=>{k[31].pubkey=cu(fake)},key:fake}),/NoLessonProof/);
{ const t=w.v0(A.buyIxs(cu(c1),20n*D),[A.shop,c1,lesson],A.table); const swap=(raw,from,to)=>{const b=Buffer.from(raw);let n=0;for(let i=0;i+32<=b.length;i++)if(b.subarray(i,i+32).equals(from.toBuffer())){to.toBuffer().copy(b,i);n++}return b};
  const msg=t.message.serialize(); const bad=VersionedTransaction.deserialize(swap(t.serialize(),cu(c1),cu(c2))); bad.signatures[1]=(()=>{const x=new VersionedTransaction(bad.message);x.signatures=[...bad.signatures];x.sign([c2]);return x.signatures[1]})();
  refuse("borrowed lesson: my friend's proof with my wallet put in",X,()=>w.sendRaw(bad.serialize()),/Signature/i);
  const raw=Buffer.from(t.serialize()),i=raw.indexOf(Buffer.concat([u64(5),u64(20n*D)])); raw.writeBigUInt64LE(2000n*D,i+8); refuse('price changed after signing',X,()=>w.sendRaw(raw),/Signature/i); }
refuse('bonus for someone who already shopped here',X,()=>go(A,old,20n*D),/NotAFirstPurchase/);
refuse('two bonus purchases in one transaction',X,()=>go(A,c1,20n*D,{ixs:[...A.buyIxs(cu(c1),20n*D),A.buyIx(cu(c1),20n*D)]}),/NotAFirstPurchase|BonusAlreadyUsed/);
{ const t=w.v0(A.buyIxs(cu(c2),20n*D),[A.shop,c2,lesson],A.table).serialize(); const r=w.sendRaw(t); if(!r.ok)throw Error(r.err); refuse('the same signed purchase sent again',X,()=>w.sendRaw(t),/NotAFirst|BonusAlready|AlreadyProcessed|Blockhash/); }
refuse('one lesson, bonus at a second shop too',X,()=>go(B,c2,20n*D),/BonusAlreadyUsed/);
refuse('same, with a different marker account',X,()=>go(B,c2,20n*D,{edit:k=>{k[32].pubkey=cu(thief)}}),/custom program error: 0x5b|0x5b/);
refuse("another shop's richer terms",X,()=>go(A,c1,20n*D,{edit:k=>{k[25].pubkey=B.terms}}),/AnotherShopsTerms/);
{ const ev=await open({lesson:thief,base:{share:A,stock:A.stock,stockAuth:A.stockAuth}}); refuse('terms from a shop whose lesson key I own',X,()=>go(A,c1,20n*D,{edit:k=>{k[25].pubkey=ev.terms;k[31].pubkey=cu(thief)},key:thief}),/AnotherShopsTerms/); }
refuse('customer rewrites the terms',X,()=>w.send([(()=>{const i=A.termsIx(1n,900000n,1n<<60n,999n);i.keys[1].pubkey=cu(c1);return i})()],[c1]),/NotTheRegisteredShop/);
{ const f=w.mint(thief); w.mintTo(f,thief,cu(c1),1000n*D); const mine=A.ata(cu(c1),SPL,f); refuse('fake USDC',X,()=>go(A,c1,20n*D,{edit:k=>{k[27].pubkey=mine;k[29].pubkey=f}}),/Mint|0x3/); const ft=w.mintTo(f,thief,cu(A.shop),0n); refuse("fake USDC into a fake till in the shop's name",X,()=>go(A,c1,20n*D,{edit:k=>{k[27].pubkey=mine;k[28].pubkey=ft;k[29].pubkey=f}}),/NotTheShops/); }
refuse('payment sent to my own account',X,()=>go(A,c1,20n*D,{edit:k=>{k[28].pubkey=A.ata(cu(c1),SPL,usdc)}}),/NotTheShops/);
refuse("payment taken from the shop's own till",X,()=>go(A,c1,20n*D,{edit:k=>{k[27].pubkey=A.till}}),/PaymentDidNotArrive|owner/);
refuse('no payment: price of $0',X,()=>go(A,c1,0n),/AmountIsZero/);
refuse('fake payment program',X,()=>go(A,c1,20n*D,{edit:k=>{k[30].pubkey=A.hookId}}),/WrongTokenProgram/);
refuse('coins sent to a wallet that is not paying',X,()=>go(A,c1,20n*D,{edit:k=>{const o=A.rec(A.ata(cu(old)))[0];k[7].pubkey=A.ata(cu(old));k[23].pubkey=o}}),/CoinsMustGo/);
refuse('shop charges a customer who never signed',X,()=>go(A,c1,20n*D,{edit:k=>{k[26].isSigner=false},signers:[A.shop,lesson]}),/CustomerDidNotSign/);
refuse('customer checks out without the shop signing',X,()=>go(A,c1,20n*D,{edit:k=>{k[1].isSigner=false;k[12].isSigner=false},ixs:(()=>{const i=A.buyIx(cu(c1),20n*D);i.keys[1].isSigner=false;i.keys[12].isSigner=false;return [A.mkAta(cu(c1),cu(c1)),i]})(),signers:[c1,lesson]}),/NotTheRegisteredShop/);
// a payment token that skims a fee on the way: less arrives than the price
{ const a=w.user(),k=Keypair.generate(),len=T.getMintLen([T.ExtensionType.TransferFeeConfig]); w.must([SystemProgram.createAccount({fromPubkey:cu(a),newAccountPubkey:cu(k),space:len,lamports:Number(w.svm.minimumBalanceForRentExemption(BigInt(len))),programId:T22}),T.createInitializeTransferFeeConfigInstruction(cu(k),cu(a),cu(a),100,10n**12n,T22),T.createInitializeMint2Instruction(cu(k),6,cu(a),null,T22)],[a,k]);
  const till=w.mintTo(cu(k),a,cu(A.shop),0n,T22),mine=w.mintTo(cu(k),a,cu(c1),1000n*D,T22); const keep=A.till; A.till=till; w.must([A.termsIx(200n,500n,1n<<60n,50n)],[A.shop]); refuse('less arrives than the price (token that skims 1%)',X,()=>go(A,c1,20n*D,{edit:q=>{q[27].pubkey=mine;q[29].pubkey=cu(k);q[30].pubkey=T22}}),/PaymentDidNotArrive/); A.till=keep; w.must([A.termsIx(200n,500n,1n<<60n,50n)],[A.shop]); }
// caps
{ const g=await open({left:3n,maxBonus:20000n}); let ok=0,big; for(let i=0;i<3;i++){const c=buyer(); const r=go(g,c,(i?20n:1000n)*D); if(r.ok)ok++; if(!i)big=g.record(cu(c)).b} refuse('4th bonus when the shop allowed 3',X,()=>go(g,c1,20n*D),/ShopBonusCapReached/); const n=buyer(); const r=go(g,n,20n*D,{bonus:false}); rec(P,"caps: count and size",ok===3&&big===220000n&&r.ok,`$1000 purchase: bonus cut to the 0.02 stock limit, reward stays 0.2. After the cap, a normal purchase still works: ${r.ok}`); }
// what co-signing means
{ const c=buyer(); const r=go(A,c,20n*D,{ixs:[...A.buyIxs(cu(c),20n*D),T.createTransferInstruction(A.till,A.ata(cu(c),SPL,usdc),cu(A.shop),20n*D)]}); rec(P,"(limit) payment sent back in the same transaction, if the shop's server signs whatever it is handed",null,r.ok?'WORKS. The program cannot stop it. The server must build the transaction itself and never sign one it is given':r.err); }
