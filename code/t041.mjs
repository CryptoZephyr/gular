// Spike 041: a checkout the program runs itself. Only the buyer signs: most of the payment goes to the shop,
// a slice buys stock through a Meteora DAMM v2 pool, and the stock backs the coin the buyer gets.
// Local simulator, fake money. Uses the experimental build (build/gular_rewards_checkout.so), never the deployed one.
import {World,ShopGular,shelf,depth,rec,W,T,m,u64,disc,pda,DIR,DAMM,SPL,T22,SYS} from './lib.mjs';
const {Keypair,PublicKey,TransactionInstruction,AddressLookupTableAccount,AddressLookupTableProgram}=W;
const P='041', U=1_000000n, DAY=86400n, SLICE=24000n /* 2.4% */, CAP=20000n /* stock per 1,000,000 of slice: twice the $100 price */;
const dAuth=pda(['pool_authority'],DAMM)[0], dEv=pda(['__event_authority'],DAMM)[0];
const w=new World(), bank=w.user(), usdc=w.mint(bank), stockAuth=w.user();
const good=r=>{if(!r.ok)throw Error(r.err+'\n'+r.logs.slice(-8).join('\n'));return r};
const run=(ixs,signers,table)=>{try{return w.sendRaw(w.v0(ixs,signers,table).serialize())}catch(e){return {ok:false,err:/signature|signer/i.test(e.message)?'signature missing':/overruns|too large/i.test(e.message)?'too large':e.message,logs:[],size:0}}};

// ---- one program with the new instruction, shared by every shop here ----
const share={hookId:Keypair.generate().publicKey,rewId:Keypair.generate().publicKey,deployer:w.user()};
w.deployUpgradeable(share.hookId,`${DIR}/build/gular_hook.so`,share.deployer.publicKey);
w.deployUpgradeable(share.rewId,`${DIR}/build/gular_rewards_checkout.so`,share.deployer.publicKey);
const sm=Keypair.generate(), stock=sm.publicKey;
w.must([W.SystemProgram.createAccount({fromPubkey:stockAuth.publicKey,newAccountPubkey:stock,space:82,lamports:1461600,programId:SPL}),T.createInitializeMint2Instruction(stock,6,stockAuth.publicKey,null)],[stockAuth,sm]);
const ata=(mint,o)=>T.getAssociatedTokenAddressSync(mint,o,true,SPL);
const cash=o=>w.bal(ata(usdc,o)), shares=o=>w.bal(ata(stock,o));
const give=(mint,auth,o,amt)=>w.mintTo(mint,auth,o,amt);

// ---- a test stock / test USDC pool at $100, 1,000 stock and $100,000 ----
const lp=w.user(); give(stock,stockAuth,lp.publicKey,100_000n*U); give(usdc,bank,lp.publicKey,10_000_000n*U);
function makePool(owner,stockMint,sqrtPrice,usdcIn){
  const nft=Keypair.generate(), [hi,lo]=[stockMint,usdc].sort((a,b)=>Buffer.compare(b.toBuffer(),a.toBuffer()));
  const pool=pda(['cpool',hi,lo],DAMM)[0], vault=x=>pda(['token_vault',x,pool],DAMM)[0], MIN=4295048016n, MAX=79226673521066979257578248091n;
  const liq=(usdcIn<<128n)/(sqrtPrice-MIN), le=(v,n)=>{const b=Buffer.alloc(n);for(let i=0;i<n;i++)b[i]=Number((v>>BigInt(8*i))&0xffn);return b};
  const fee=Buffer.alloc(27); fee.writeBigUInt64LE(2_500_000n,0);     // a flat 0.25% pool fee
  const data=Buffer.concat([disc('global:initialize_customizable_pool'),fee,le(0n,2),le(0n,1),le(0n,1),le(MIN,16),le(MAX,16),le(0n,1),le(liq,16),le(sqrtPrice,16),le(1n,1),le(0n,1),le(0n,1)]);
  const o=owner.publicKey, k=[m(o),m(nft.publicKey,1,1),m(pda(['position_nft_account',nft.publicKey],DAMM)[0],1),m(o,1,1),m(dAuth),m(pool,1),m(pda(['position',nft.publicKey],DAMM)[0],1),
    m(stockMint),m(usdc),m(vault(stockMint),1),m(vault(usdc),1),m(ata(stockMint,o),1),m(ata(usdc,o),1),m(SPL),m(SPL),m(T22),m(SYS),m(dEv),m(DAMM)];
  w.must([new TransactionInstruction({programId:DAMM,keys:k,data})],[owner,nft]);
  return {pool,va:vault(stockMint),vb:vault(usdc)};
}
const TEN=10n<<64n;                                  // sqrt of the price: $100
const market=makePool(lp,stock,TEN,100_000n*U);
const price=()=>Number(w.bal(market.vb))/Number(w.bal(market.va));    // good enough for a full range pool
const swap=(who,sellStock,amt)=>{const u=who.publicKey; return new TransactionInstruction({programId:DAMM,keys:[m(dAuth),m(market.pool,1),
  m(ata(sellStock?stock:usdc,u),1),m(ata(sellStock?usdc:stock,u),1),m(market.va,1),m(market.vb,1),m(stock),m(usdc),m(u,0,1),m(SPL),m(SPL),m(DAMM),m(dEv),m(DAMM)],
  data:Buffer.concat([disc('global:swap'),u64(amt),u64(0)])})};

// ---- shops. They sign once, to launch and to name the pool. After that they sign nothing to sell ----
async function openShop({window=0n,slice=SLICE,cap=CAP,pool=market,quote=100_000_000000n}={}){
  const g=shelf(new ShopGular(w,{share,stock,stockAuth,quote})); await g.setup(1n*U); g.usdc=usdc; g.terms=pda(['shop',g.mint],g.rewId)[0]; g.till=ata(usdc,g.shop.publicKey); g.market=pool;
  w.must([T.createAssociatedTokenAccountIdempotentInstruction(g.shop.publicKey,g.till,g.shop.publicKey,usdc)],[g.shop]);
  g.pin=(sl,c,p=pool.pool,signer=g.shop)=>{const ix=g.termsIx(sl,0n,c,0n,window,0n,0n); ix.keys.push(m(p)); return ix};
  w.must([g.pin(slice,cap)],[g.shop]);
  const table=[g.gate,g.terms,g.till,usdc,SPL,g.pot,stock,SYS,g.pool,DAMM,dAuth,pool.pool,pool.va,pool.vb,dEv,g.mint,g.cfgK.publicKey,g.bv,g.qv,T22,g.rule,g.metas,g.hookId,g.rewId,
    ...g.dbcMetas(g.gate,g.pot,g.pot).map(k=>k.pubkey)];
  g.table=lookup([...new Map(table.map(k=>[k.toBase58(),k])).values()]); return g;
}
function lookup(addrs){ const slot=w.svm.getClock().slot; w.svm.warpToSlot(slot+2n); const h=Buffer.alloc(56); h.writeUInt32LE(1,0); h.writeBigUInt64LE(0xffffffffffffffffn,4);
  const d=Buffer.concat([h,...addrs.map(a=>a.toBuffer())]), key=Keypair.generate().publicKey;
  w.svm.setAccount({address:key.toBase58(),data:d,executable:false,lamports:BigInt(w.svm.minimumBalanceForRentExemption(BigInt(d.length))),programAddress:AddressLookupTableProgram.programId.toBase58(),space:BigInt(d.length)});
  return new AddressLookupTableAccount({key,state:AddressLookupTableAccount.deserialize(d)}); }

let seq=1n;
const openIx=(g,c,usd,id,{min=0n,window=g.window,pool=g.market,from=ata(usdc,c)}={})=>new TransactionInstruction({programId:g.rewId,keys:[m(g.gate,1),m(g.shop.publicKey),m(g.terms),m(g.wait(c,id),1),m(c,1,1),m(from,1),m(g.till,1),m(usdc),m(SPL),
  m(g.pot,1),m(stock),m(SPL),m(SYS),m(g.pool),m(DAMM),m(dAuth),m(pool.pool,1),m(pool.va,1),m(pool.vb,1),m(dEv)],data:Buffer.concat([u64(10),u64(usd),u64(min),u64(window),u64(id),u64(g.rent(152)),u64(0)])});
const claimIx=(g,c,id,{sender=c,rentTo=c}={})=>g.claimIx(c,id,{sender,edit:k=>{k[k.length-1]=m(rentTo,1)}});
const buyIxs=(g,c,usd,id,o={})=>[g.mkAta(c,c),openIx(g,c,usd,id,o),claimIx(g,c,id)];
const buyer=(usd=1000n)=>{const c=w.user(); give(usdc,bank,c.publicKey,usd*U); give(stock,stockAuth,c.publicKey,0n); return c};
const buy=(g,c,usd=100n,o={})=>{const id=seq++, r=run(buyIxs(g,c.publicKey,usd*U,id,o),[c],g.table); r.id=id; return r};
const coins=(g,c)=>w.bal(g.ata(c.publicKey));
const back=(g,c)=>{const before=shares(c.publicKey), r=run([g.backIx(c.publicKey,coins(g,c))],[c],g.table); return {...r,got:shares(c.publicKey)-before}};
const sol=k=>w.svm.getBalance(k.toBase58());
const show=x=>(Number(x)/1e6).toFixed(6), usd=x=>'$'+(Number(x)/1e6).toFixed(2);

const A=await openShop();
// everything a failed purchase could have moved
const snap=(g,c)=>JSON.stringify([cash(c.publicKey),shares(c.publicKey),coins(g,c),g.record(c.publicKey),cash(g.shop.publicKey),g.books(),w.bal(market.va),w.bal(market.vb),Buffer.from(w.acc(g.terms).data).toString('hex')],(k,v)=>typeof v==='bigint'?String(v):v);
const refuse=(what,g,c,ixs,signers,re)=>{const a=snap(g,c), r=run(ixs,signers,g.table), same=snap(g,c)===a, why=r.err+' '+r.logs.join(' ');
  rec(P,what,!r.ok&&same&&re.test(why),r.ok?'WENT THROUGH':!same?'refused but something moved':re.test(why)?'refused, nothing moved':'refused for another reason: '+why.slice(0,200))};

// 1) one purchase, one signature
{ const c=buyer(), k=c.publicKey, s0=sol(k), t0=cash(A.shop.publicKey), id=seq++, ixs=buyIxs(A,k,100n*U,id);
  const tx=w.v0(ixs,[c],A.table), locks=tx.message.staticAccountKeys.length+A.table.state.addresses.length*0+tx.message.addressTableLookups.reduce((n,l)=>n+l.writableIndexes.length+l.readonlyIndexes.length,0);
  const r=good(w.sendRaw(tx.serialize())), x=A.record(k);
  rec(P,'a $100 purchase signed by the buyer alone',cash(A.shop.publicKey)-t0===97_600000n&&coins(A,c)>0n&&!A.waiting(k,id),`shop got ${usd(cash(A.shop.publicKey)-t0)}, buyer holds ${show(coins(A,c))} coins backed by ${show(x.b)} test stock (${usd(x.b*100n)} at $100)`);
  rec(P,'size, compute, depth, accounts',r.size<=1232&&depth(r.logs)<=5&&locks<=64,`${r.size} of 1232 bytes, ${r.cu} compute units, ${depth(r.logs)} of 5 calls deep, ${locks} of 64 accounts (with a lookup table)`);
  const bare=run(buyIxs(A,buyer().publicKey,100n*U,seq++),[buyer()]);
  let size; try{const t=w.v0(buyIxs(A,k,100n*U,seq++),[c]); size=t.serialize().length}catch(e){size='over 1232'}
  rec(P,'the same purchase without a lookup table',null,typeof size==='number'&&size<=1232?`${size} bytes, fits`:`does not fit (${size} bytes)`);
  const again=good(buy(A,c)); rec(P,'a second purchase by the same buyer',A.record(k).b>x.b,`${again.cu} compute units, ${again.size} bytes`);
  rec(P,'what the buyer paid in SOL, first purchase',null,`${(Number(s0-sol(k))/1e9).toFixed(6)} SOL for two purchases: their coin account and record stay, the waiting record's rent came back`); }

// 2) a failed step leaves everything as it was
{ const c=buyer(), k=c.publicKey; good(buy(A,c));
  refuse('asks for more stock than the pool will give',A,c,buyIxs(A,k,100n*U,seq++,{min:1_000000n}),[c],/0x1b69|TooLittleOut/);
  { const id=seq++; refuse('the payment step works but delivering the coin fails',A,c,[A.mkAta(k,k),openIx(A,k,100n*U,id),claimIx(A,k,id,{rentTo:A.shop.publicKey})],[c],/0x1b5a|NotTheRegisteredShop/); }
  { // a copy of the real pool at another address: owned by the pool program, holding valid data, but not the shop's choice
    const fake={pool:Keypair.generate().publicKey,va:market.va,vb:market.vb}; const a=w.acc(market.pool); w.svm.setAccount({address:fake.pool.toBase58(),data:a.data,executable:false,lamports:a.lamports,programAddress:DAMM.toBase58(),space:BigInt(a.data.length)});
    refuse("another pool than the shop's",A,c,buyIxs(A,k,100n*U,seq++,{pool:fake}),[c],/0x1b8e/); }
  refuse("paying from the shop's own account",A,c,[A.mkAta(k,k),openIx(A,k,100n*U,seq++,{from:A.till})],[c],/0x1b7d|PaymentDidNotArrive|owner does not match|0x4/);
  refuse('more than the buyer has',A,c,buyIxs(A,k,1_000000n*U,seq++),[c],/0x1$|0x1 |insufficient/i);
  { const id=seq++, ix=[openIx(A,k,100n*U,id)]; ix[0].keys[4].isSigner=false; const x=w.user(); refuse('the buyer did not sign',A,c,[openIx(A,k,100n*U,id)].map(i=>(i.keys[4].isSigner=false,i)),[x],/signature|0x1b7b|CustomerDidNotSign|privilege/i); }
  { const signed=A.buyIx(k,100n*U,{bonus:false}); refuse('the old shop-signed checkout at a shop that uses a pool',A,c,[A.mkAta(A.shop.publicKey,k),signed],[A.shop,c],/0x1b8e/); }
  { const x=w.user(), ix=A.pin(SLICE,CAP,market.pool,x); ix.keys[1]=m(x.publicKey,1,1); refuse('a stranger changing which pool a shop uses',A,c,[ix],[x],/0x1b5a|NotTheRegisteredShop/); } }

// 3) the shop buys from itself
{ const G=await openShop({quote:400000n}), alt=buyer(10_000n), own=()=>cash(G.shop.publicKey)+cash(alt.publicKey)+shares(alt.publicKey)*100n+shares(G.shop.publicKey)*100n;
  const trip=()=>{const b=own(); good(buy(G,alt,1000n)); good(back(G,alt)); if(shares(alt.publicKey)>0n)good(run([swap(alt,true,shares(alt.publicKey))],[alt])); return b-own()};
  const loss=trip(); rec(P,'shop pays itself $1,000, takes the stock out and sells it',loss>0n,`down ${usd(loss)} of $1,000: the pool fee twice and the curve fee twice`);
  // the same, with real customers buying after the shop and before it leaves
  for(const n of [10,30,60]){
    const H=await openShop({quote:400000n}), me=buyer(10_000n), mine=()=>cash(me.publicKey)+shares(me.publicKey)*100n;
    const b0=mine(), t0=cash(H.shop.publicKey); good(buy(H,me,1000n)); const cs=Array.from({length:n},()=>buyer()); for(const c of cs)good(buy(H,c));
    const put=cs.map(c=>H.record(c.publicKey).b); good(back(H,me)); good(run([swap(me,true,shares(me.publicKey))],[me]));
    const net=mine()-b0+(cash(H.shop.publicKey)-t0)-BigInt(n)*97_600000n;
    rec(P,`shop buys $1,000 first, ${n} customers buy $100 each, shop takes out`,null,`apart from the ${n} sales, the shop's own round trip ended ${net>=0n?'up':'down'} ${usd(net<0n?-net:net)}`);
    let short=0, worst=10; for(const [i,c] of cs.entries()){const r=back(H,c); worst=Math.min(worst,Number(r.got)/Number(put[i])); if(!r.ok||r.got+1n<put[i])short++}
    rec(P,`and those ${n} customers still get at least what was put in`,!short,`${n-short} of ${n}, lowest ${(worst*100).toFixed(2)}%`); } }

// 4) the last holder swaps back
{ const G=await openShop({quote:400000n}), cs=Array.from({length:30},()=>buyer()), coinPrice=g=>Number(g.state().sqrtPrice.toString())**2/2**128*100; const p0=coinPrice(G); for(const c of cs)good(buy(G,c));
  const put=cs.map(c=>G.record(c.publicKey).b), p1=coinPrice(G); rec(P,'the coin price while those 30 bought',null,`from $${p0.toFixed(2)} to $${p1.toFixed(2)}, so early leavers pull it down under later buyers`); let short=0, got=[]; for(const [i,c] of cs.entries()){const r=back(G,c); got.push(Number(r.got)/Number(put[i])); if(!r.ok||r.got+1n<put[i])short++}
  rec(P,'30 buyers all swap back, earliest first',!short,`first ${(got[0]*100).toFixed(2)}% of what was put in, last ${(got[29]*100).toFixed(2)}%, nobody short: ${!short}`);
  const b=G.books(); rec(P,'after everyone left',b.pot>=b.need,`safety pot holds ${show(b.pot)} test stock, owes ${show(b.need)}. The shop can take the spare`);
  const H=await openShop({quote:400000n}), ds=Array.from({length:30},()=>buyer()); for(const c of ds)good(buy(H,c)); const hp=ds.map(c=>H.record(c.publicKey).b);
  let s2=0, low=10; for(let i=29;i>=0;i--){const r=back(H,ds[i]); low=Math.min(low,Number(r.got)/Number(hp[i])); if(!r.ok||r.got+1n<hp[i])s2++}
  rec(P,'30 buyers all swap back, latest first',!s2,`lowest ${(low*100).toFixed(2)}% of what was put in, nobody short: ${!s2}`); }

// 5) returns
{ const R=await openShop({window:7n*DAY}), c=buyer(), k=c.publicKey; good(run([T.createAssociatedTokenAccountIdempotentInstruction(k,ata(stock,k),k,stock,SPL)],[c]));
  const u0=cash(k), id=seq++, r=good(run([openIx(R,k,100n*U,id)],[c],R.table)), x=R.waiting(k,id);
  rec(P,'purchase at a shop that takes returns',!!x&&coins(R,c)===0n,`${r.cu} compute units, ${r.size} bytes, depth ${depth(r.logs)}. ${show(x.stock)} stock set aside plus ${show(x.extra)} for the pot, no coin yet`);
  refuse('collecting before the window ends',R,c,[R.mkAta(k,k),claimIx(R,k,id)],[c],/0x1b86|TooEarly/);
  const refund=(who,amt)=>{const ix=R.refundIx(k,id,amt); ix.keys.push(m(who,1)); return ix};
  refuse('a refund sent without the shop',R,c,[(()=>{const ix=refund(k,100n*U); ix.keys[1].isSigner=false; return ix})()],[c],/0x1b5a|NotTheRegisteredShop|privilege/i);
  // the shop kept $97.60, so it has to bring the other $2.40 itself
  refuse('the shop refunding $100 with only this sale in its account',R,c,[refund(k,100n*U)],[R.shop],/0x1$|0x1 |insufficient/i);
  give(usdc,bank,R.shop.publicKey,2_400000n);
  refuse('a refund that would send the rent to the shop',R,c,[refund(R.shop.publicKey,100n*U)],[R.shop],/0x1b85|RefundNotToTheCustomer/);
  const st0=shares(R.shop.publicKey), t0=cash(R.shop.publicKey), s1a=sol(k);
  good(run([refund(k,100n*U)],[R.shop],R.table)); const back_=shares(R.shop.publicKey)-st0;
  rec(P,'full refund inside the window',cash(k)===u0&&!R.waiting(k,id)&&sol(k)>s1a,`buyer has every dollar back and the record's rent. The shop paid ${usd(t0-cash(R.shop.publicKey))} and got ${show(back_)} test stock, worth ${usd(back_*100n)}, so the return cost it ${usd(2_400000n-back_*100n)} net`);
  const id2=seq++; good(run([openIx(R,k,100n*U,id2)],[c],R.table)); w.pass(7n*DAY+1n);
  { const ix=R.refundIx(k,id2,100n*U); ix.keys.push(m(k,1)); refuse('a refund after the window',R,c,[ix],[R.shop],/0x1b83|RefundWindowOver/); }
  const server=w.user(), s1=sol(k), cl=run([R.mkAta(server.publicKey,k),claimIx(R,k,id2,{sender:server.publicKey})],[server],R.table);
  rec(P,'after the window anyone can deliver the coin',cl.ok&&coins(R,c)>0n&&sol(k)>s1,`${cl.ok?'delivered':'failed: '+cl.err}, ${cl.cu} compute units, the buyer's waiting rent came back to them`); }

// 6) someone pushes the pool's price around to get cheap stock
for(const [name,cap] of [['with the cap at twice the $100 price',CAP],['with no cap',1_000_000000n]]){
  const G=await openShop({cap});
  const att=buyer(1_000_000n); give(stock,stockAuth,att.publicKey,20_000n*U);
  const worth=()=>cash(att.publicKey)+shares(att.publicKey)*100n;            // at the honest $100
  const honest=buyer(); good(buy(G,honest)); const fair=G.record(honest.publicKey).b;
  const p0=price(), w0=worth(), had=shares(att.publicKey);
  good(run([swap(att,true,3000n*U)],[att])); const low=price();             // sell 3,000 stock into a 1,000 stock pool
  good(buy(G,att)); const backing=G.record(att.publicKey).b;
  good(run([swap(att,false,cash(att.publicKey)>0n?quoteFor(p0):0n)],[att]));
  const cost=w0-worth();
  rec(P,`price pushed from $${p0.toFixed(0)} to $${low.toFixed(2)} before a $100 purchase, ${name}`,cap===CAP?backing<=fair*25n/10n:null,
    `backing ${show(backing)} stock against ${show(fair)} for an honest buyer (${(Number(backing)/Number(fair)).toFixed(1)}x). The whole move, the $100 purchase included, ${cost<0n?'gained':'cost'} ${usd(cost>0n?cost:-cost)}`);
  // put the pool back near $100 for the next run
}
// buy stock back until the pool is at the starting price again
function quoteFor(p){ const vs=Number(w.bal(market.va)), vu=Number(w.bal(market.vb)), target=Math.sqrt(vs*vu*p); return BigInt(Math.max(1,Math.round((target-vu)/0.9975))) }
{ const G=await openShop(), c=buyer(), k=c.publicKey; good(buy(G,c)); const fair=G.record(k).b, pusher=buyer(1_000_000n);
  good(run([swap(pusher,false,20_000n*U)],[pusher]));            // stock made expensive just before an honest purchase
  refuse('an honest buyer who asked for at least 98% of the usual stock, after a price jump',G,c,buyIxs(G,k,100n*U,seq++,{min:fair*98n/100n}),[c],/0x1b69|TooLittleOut/);
  good(buy(G,c)); rec(P,'the same purchase with no minimum, after the price jump',null,`got ${show(G.record(k).b-fair)} stock against ${show(fair)} before, so the app must always send a minimum`); }
