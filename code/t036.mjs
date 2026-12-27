import {World,PotGular,shelf,rec,pct,W,T,m,SPL,SYS,u64} from './lib.mjs'; const {Keypair,SystemProgram,TransactionInstruction}=W; const P='036';
const w=new World(); const g=await shelf(new PotGular(w)).setup(900_000_000000n); const g2=await shelf(new PotGular(w,{share:g,stock:g.stock,stockAuth:g.stockAuth})).setup(900_000_000000n); // second launch, same two programs, same stock
const [c1,c2,c3,out]=[w.user(),w.user(),w.user(),w.user()]; const amt=20_000_000000n; for(const c of [c1,c2,c3])g.reward(c.publicKey,amt); g2.reward(c1.publicKey,amt); g2.reward(out.publicKey,amt);
w.mintTo(g.stock,g.stockAuth,out.publicKey,1000_000000n); w.must([T.createAssociatedTokenAccountIdempotentInstruction(c1.publicKey,g.stockAta(c1.publicKey),c1.publicKey,g.stock)],[c1]);
const snap=()=>[g,g2].map(x=>{const b=x.books();return [b.B,b.T,b.pot].join()}).join('|');
const refuse=(what,ixs,s,re)=>{const a=snap(),r=w.send([].concat(ixs),s); rec(P,what,!r.ok&&snap()===a&&re.test(r.err+r.logs.join('\n')),r.ok?'WENT THROUGH':'refused: '+(r.err.match(/0x[0-9a-f]+ \w+/)?.[0]||r.err.split('|').pop().trim()))};
const ed=(i,k)=>({edit:x=>{x[i].pubkey=k}}), cu=c=>c.publicKey, R=(G,c)=>G.rec(G.ata(cu(c)))[0];
// records
const blank=Keypair.generate(); w.must([SystemProgram.createAccount({fromPubkey:cu(c1),newAccountPubkey:blank.publicKey,space:80,lamports:2000000,programId:SYS})],[c1,blank]);
refuse('made-up customer record',g.backIx(cu(c1),1_000000n,ed(23,blank.publicKey)),[c1],/FakeOrForeign/);
refuse("another customer's record",g.backIx(cu(c1),1_000000n,ed(23,R(g,c2))),[c1],/FakeOrForeign/);
refuse('my record from a different launch',g.backIx(cu(c1),1_000000n,ed(23,R(g2,c1))),[c1],/FakeOrForeign/);
refuse("the curve's own account passed as the record",g.backIx(cu(c1),1_000000n,ed(23,g.pool)),[c1],/FakeOrForeign/);
refuse("swapping back someone else's coins",g.backIx(cu(c1),1_000000n,{edit:k=>{k[6].pubkey=g.ata(cu(c2));k[23].pubkey=R(g,c2)}}),[c1],/NotYourAccount/);
refuse('swapping back for a customer who never signed',g.backIx(cu(c2),1_000000n,{edit:k=>{k[1].isSigner=false;k[12].isSigner=false}}),[c1],/NotTheRegisteredShop/);
refuse('more coins than I hold',g.backIx(cu(c1),amt*2n),[c1],/insufficient/);
// pot, pool, stock swapped for others
refuse("the other launch's pot",g.backIx(cu(c1),1_000000n,ed(22,g2.pot)),[c1],/FakePot/);
refuse('my own stock account passed as the pot',g.backIx(cu(c1),1_000000n,ed(22,g.stockAta(cu(c1)))),[c1],/FakePot/);
refuse("the other launch's curve",g.backIx(cu(c1),1_000000n,ed(5,g2.pool)),[c1],/WrongPool/);
refuse("the other launch's gate",g.backIx(cu(c1),1_000000n,ed(0,g2.gate)),[c1],/WrongPool/);
refuse('fake curve program',g.backIx(cu(c1),1_000000n,ed(2,g.hookId)),[c1],/FakeCurveProgram/);
refuse('payout sent into the pot itself',g.backIx(cu(c1),1_000000n,ed(7,g.pot)),[c1],/WrongToken/);
// wipe a victim's promise
refuse("wiping another customer's promise with an empty account",(()=>{const i=g.syncIx(cu(c2));i.keys[2].pubkey=g.ata(cu(out));return i})(),[out],/FakeOrForeign/);
refuse("clearing the other launch's debts from my books",(()=>{const i=g.syncIx(cu(c2));i.keys[1].pubkey=R(g2,out);i.keys[2].pubkey=g2.ata(cu(out));return i})(),[out],/FakeOrForeign/);
{const a=snap();w.must([g.syncIx(cu(c2))],[out]);rec(P,'a stranger refreshing an honest record changes nothing',a===snap(),'same books');}
// launcher and the pot
const b=g.books(), spare=b.pot-b.need;
refuse('launcher takes 1 unit more than is spare',g.takeIx(spare+1n),[g.shop],/PotOwed/);
refuse('launcher takes the whole pot',g.takeIx(b.pot),[g.shop],/PotOwed/);
refuse('outsider takes spare stock',(()=>{const i=g.takeIx(0n,{to:g.stockAta(cu(out))});i.keys[1].pubkey=cu(out);return i})(),[out],/NotTheRegisteredShop/);
refuse("launcher takes from the other launch's pot",g.takeIx(1n,ed(2,g2.pot)),[g.shop],/FakePot/);
refuse('launcher moves the pot with a plain transfer',T.createTransferInstruction(g.pot,g.shopStock,cu(g.shop),1n),[g.shop],/owner/);
refuse('launcher closes the pot account',T.createCloseAccountInstruction(g.pot,cu(g.shop),cu(g.shop)),[g.shop],/./);
refuse('fake token program when taking stock',g.takeIx(0n,ed(5,g.hookId)),[g.shop],/WrongTokenProgram/);
refuse('launcher resets the books with a second setup',g.initIxs()[1],[g.shop,g.mintK],/already in use/);
refuse('reward run backwards to fake a big coin count',(()=>{return g.rewardIx(cu(c1),1_000000n,{edit:k=>{const x=k[6].pubkey;k[6].pubkey=k[7].pubkey;k[7].pubkey=x}})})(),[g.shop,c1],/CoinsMustGoToThePayer/);
refuse('the old reward with no payment, sent by the shop itself',[g.mkAta(cu(g.shop),cu(c1)),g.accountsIx(cu(c1),1_000000n)],[g.shop],/NoSuchInstruction/);
{ const poor=w.user(); const k=Keypair.generate(); w.must([SystemProgram.createAccount({fromPubkey:cu(g.shop),newAccountPubkey:k.publicKey,space:165,lamports:2039280,programId:SPL}),T.createInitializeAccount3Instruction(k.publicKey,g.stock,cu(g.shop)),T.createTransferInstruction(g.shopStock,k.publicKey,cu(g.shop),1000_000000n)],[g.shop,k]);
  refuse('reward with nothing left over for the pot',[g.mkAta(cu(g.shop),cu(poor)),g.rewardIx(cu(poor),1000_000000n,{shopStock:k.publicKey})],[g.shop,poor],/insufficient/); }
// dishonest launches
const launch=async(what,o,re,tweak)=>{const x=shelf(new PotGular(w,{share:g,stock:g.stock,stockAuth:g.stockAuth,...o})); if(tweak)await tweak(x); w.must([x.potIx()],[x.shop]); const c=w.send([await x.cfgIx()],[x.shop,x.cfgK]); if(!c.ok){rec(P,what,null,'Meteora itself refuses it: '+c.err.split('|')[1]);return} const r=w.send([await x.poolIx(),...x.initIxs()],[x.shop,x.mintK]); rec(P,what,!r.ok&&re.test(r.err),r.ok?'WENT THROUGH':'refused: '+r.err.split('|')[1].trim())};
await launch('launch where the launcher keeps the right to mint coins',{cfg:{tokenUpdateAuthority:3}},/CoinCanBeMinted/);
await launch('launch with a trading fee that changes over time',{},/FeeNotFlat/,x=>{const f=x.params.poolFees.baseFee; f.firstFactor=10;f.secondFactor=new (f.cliffFeeNumerator.constructor)(60);f.thirdFactor=new (f.cliffFeeNumerator.constructor)(1000000);f.cliffFeeNumerator=new (f.cliffFeeNumerator.constructor)(20000000)});
{ const junkA=w.user(),j=Keypair.generate(); w.must([SystemProgram.createAccount({fromPubkey:cu(junkA),newAccountPubkey:j.publicKey,space:82,lamports:1461600,programId:SPL}),T.createInitializeMint2Instruction(j.publicKey,6,cu(junkA),null)],[junkA,j]);
  await launch('launch with a pot of worthless tokens',{},/BadPotAccount/,x=>{x.pot=T.getAssociatedTokenAddressSync(j.publicKey,x.gate,true); x.potIx=()=>T.createAssociatedTokenAccountIdempotentInstruction(cu(x.shop),x.pot,x.gate,j.publicKey)});
  await launch('launch with a pot the launcher owns',{},/BadPotAccount/,x=>{x.pot=T.getAssociatedTokenAddressSync(x.stock,cu(x.shop)); x.potIx=()=>T.createAssociatedTokenAccountIdempotentInstruction(cu(x.shop),x.pot,cu(x.shop),x.stock)}); }
// claiming twice, and selling directly first
{ const s0=w.bal(g.stockAta(cu(c1))),all=w.bal(g.ata(cu(c1))); const ix=[g.backIx(cu(c1),all),g.backIx(cu(c1),all)]; refuse('claim twice in one transaction',ix,[c1],/insufficient|AmountIsZero|NothingSold/); w.must([ix[0]],[c1]); refuse('claim again afterwards',g.backIx(cu(c1),1n),[c1],/insufficient/); rec(P,'the honest single claim',w.bal(g.stockAta(cu(c1)))-s0>=amt,`${pct(w.bal(g.stockAta(cu(c1)))-s0,amt)} back`); }
{ const sk=()=>w.bal(g.stockAta(cu(c2))),h=w.bal(g.ata(cu(c2))); const r=g.sell(c2,h/2n); const d1=sk(); const n0=g.books(); w.must([g.syncIx(cu(c2))],[out]); const n1=g.books(); rec(P,'direct sale on Meteora loses the top-up for those coins',r.ok&&n1.need<=n0.need&&n1.B<n0.B,`got ${pct(d1,amt/2n)}; refreshing the record frees ${pct(n0.need-n1.need,amt/2n)} for the launcher`);
  g.sell(c2); const b0=g.books(); const s1=sk(); g.reward(cu(c2),1000_000000n); const q=g.back(c2); rec(P,'sell all directly, earn again, then claim: old promise is gone',q.ok&&sk()-s1<=1003_000000n&&sk()-s1>=1000_000000n-1n,`put in 1000, got ${Number(sk()-s1)/1e6}`); }
// burn, then close and reopen the coin account
{ const a=g.ata(cu(c3)),h=w.bal(a); w.must([T.createBurnInstruction(a,g.mint,cu(c3),h,[],g.dbcMetas(cu(c3),a,a)[10].pubkey),T.createCloseAccountInstruction(a,cu(c3),cu(c3),[],g.dbcMetas(cu(c3),a,a)[10].pubkey)],[c3]); g.reward(cu(c3),500_000000n); const s=w.bal(g.stockAta(cu(c3))); const q=g.back(c3); const got=w.bal(g.stockAta(cu(c3)))-s; rec(P,'burn, close, reopen the coin account, then claim',q.ok&&got<=501_000000n&&got>=500_000000n-1n,`put in 500 after reopening, got ${Number(got)/1e6}`); }
{ const e=g.books(); const r=w.send([g.takeIx(e.pot-e.need)],[g.shop]); const f=g.books(); rec(P,'launcher can take exactly what is spare',r.ok&&f.pot===f.need,`${Number(e.pot-e.need)/1e6} stock taken, ${f.pot} left, ${f.need} owed`); }

// dust sent ahead of time to a new customer's record address
{ const n=w.user(); const a=g.rec(g.ata(cu(n)))[0]; w.must([SystemProgram.transfer({fromPubkey:cu(out),toPubkey:a,lamports:900000})],[out]); const r=w.send([g.mkAta(cu(g.shop),cu(n)),g.rewardIx(cu(n),100_000000n)],[g.shop,n]); const q=r.ok&&g.back(n); rec(P,"griefer sends dust to block a new customer's record",r.ok&&q.ok,r.ok?'reward and swap back still work':'BLOCKED: '+r.err); }
