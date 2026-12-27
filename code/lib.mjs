import {createRequire} from 'module'; import {createHash} from 'crypto'; import {readFileSync} from 'fs'; import {fileURLToPath} from 'url'; import path from 'path';
const require=createRequire(import.meta.url);
import {LESSON} from './testkey.mjs'; export {LESSON};
const W=require('@solana/web3.js'), T=require('@solana/spl-token'), L=require('litesvm'), {getTransactionDecoder}=require('@solana/kit');
const BN=require('bn.js'), {createDbcProgram}=require('@meteora-ag/dynamic-bonding-curve-sdk');
export {W,T,L,BN}; const {PublicKey,Keypair,Transaction,TransactionInstruction,SystemProgram,ComputeBudgetProgram}=W;
export const DIR=path.dirname(fileURLToPath(import.meta.url));
export const DBC=new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN'), DAMM=new PublicKey('cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG');
export const T22=T.TOKEN_2022_PROGRAM_ID, SPL=T.TOKEN_PROGRAM_ID, ATA=T.ASSOCIATED_TOKEN_PROGRAM_ID, SYS=SystemProgram.programId;
export const LOADER=new PublicKey('BPFLoaderUpgradeab1e11111111111111111111111');
export const disc=s=>createHash('sha256').update(s).digest().subarray(0,8);
export const pda=(seeds,p)=>PublicKey.findProgramAddressSync(seeds.map(s=>typeof s==='string'?Buffer.from(s):s instanceof PublicKey?s.toBuffer():s),p);
export const m=(pubkey,w=0,s=0)=>({pubkey,isWritable:!!w,isSigner:!!s});
export const u64=n=>{const b=Buffer.alloc(8);b.writeBigUInt64LE(BigInt(n));return b};
const Q64=1n<<64n; const isqrt=n=>{let x=BigInt(Math.floor(Math.sqrt(Number(n))));for(let i=0;i<60;i++)x=(x+n/x)>>1n;while(x*x>n)x--;return x};
const poolAuth=pda(['pool_authority'],DBC)[0], evAuth=pda(['__event_authority'],DBC)[0];
export const dbc=createDbcProgram({rpcEndpoint:'http://localhost:1',getAccountInfo(){throw Error('offline')}}, 'confirmed');

export class World{
  constructor(){ // cu budget defaults; fake balances only
    this.keys=new Map(); this.auth=new Map(); // test wallets and test mint authorities, by address
    this.svm=new L.LiteSVM(); this.svm.withTransactionHistory(0n); 
    this.svm.addProgramFromFile(DBC.toBase58(),(process.env.SO_DIR||DIR+'/../inputs')+'/dynamic_bonding_curve.so'); this.svm.addProgramFromFile(DAMM.toBase58(),(process.env.SO_DIR||DIR+'/../inputs')+'/damm_v2.so');
    this.airdrop(poolAuth,100); }
  airdrop(k,sol=1000){this.svm.airdrop(k.toBase58(),BigInt(sol)*1000000000n)}
  user(){const k=Keypair.generate();this.airdrop(k.publicKey);this.keys.set(k.publicKey.toBase58(),k);return k}
  acc(k){const a=this.svm.getAccount(k.toBase58());return a.exists?a:null}
  bal(k){const a=this.acc(k);return a?Buffer.from(a.data).readBigUInt64LE(64):0n}
  // returns {ok,cu,logs,err}
  send(ixs,signers,cu=400000){ this.svm.expireBlockhash(); const tx=new Transaction(); tx.add(ComputeBudgetProgram.setComputeUnitLimit({units:cu}),...ixs);
    tx.recentBlockhash=this.svm.latestBlockhash(); tx.feePayer=signers[0].publicKey; tx.sign(...signers); const raw=tx.serialize();
    const r=this.svm.sendTransaction(getTransactionDecoder().decode(raw)); const bad=r instanceof L.FailedTransactionMetadata; const md=bad?r.meta():r;
    const logs=md.logs(); return {ok:!bad,cu:Number(md.computeUnitsConsumed()),logs,size:raw.length,err:bad?describe(r,logs):null}; }
  must(ixs,s,cu){const r=this.send(ixs,s,cu); if(!r.ok){console.error(r.logs.join('\n'));throw Error('setup step failed: '+r.err)} return r}
  mintTo(mint,auth,owner,amt,prog=SPL){const a=T.getAssociatedTokenAddressSync(mint,owner,true,prog);
    this.must([T.createAssociatedTokenAccountIdempotentInstruction(auth.publicKey,a,owner,mint,prog),T.createMintToInstruction(mint,a,auth.publicKey,amt,[],prog)],[auth]);return a}
  // deploy like the real upgradeable loader does: program account -> programdata account with an authority
  deployUpgradeable(id,file,auth){ const pd=pda([id],LOADER)[0], code=readFileSync(file); const p=Buffer.alloc(36);p.writeUInt32LE(2,0);pd.toBuffer().copy(p,4);
    const h=Buffer.alloc(45);h.writeUInt32LE(3,0);h.writeBigUInt64LE(0n,4);h[12]=1;auth.toBuffer().copy(h,13); const d=Buffer.concat([h,code]);
    const set=(k,data,x)=>this.svm.setAccount({address:k.toBase58(),data,executable:x,lamports:this.svm.minimumBalanceForRentExemption(BigInt(data.length)),programAddress:LOADER.toBase58(),space:BigInt(data.length)});
    set(pd,d,false); set(id,p,true); return pd; }
}
export const ERR={8001:'HookAccountsMissing',8002:'FakeRule',8003:'WalletToWalletRefused',8004:'FakeGate',8005:'BuyOutsideRewardsProgram',8006:'AccountOwnerCanChange',7001:'FakeGate',7002:'NotTheRegisteredShop',7003:'FakeCurveProgram',7004:'WrongPool',7005:'PayerIsNotShop',7006:'GateAlreadyOpen',7007:'FakePot',7008:'FakeOrForeignRecord',7009:'WrongTokenProgram',7010:'FakePool',7011:'FeeNotFlat',7012:'CoinCanBeMinted',7013:'BadPotAccount',7014:'PriceOutOfRange',7015:'WrongTokenOrBackwards',7016:'NotYourAccount',7017:'TooLittleOut',7018:'CurveNearlyComplete',7019:'LockTooBig',7020:'PotShort',7021:'NothingSold',7022:'WrongCoin',7023:'PotOwedToCustomers',7030:'AnotherShopsTerms',7031:'NoLessonProof',7032:'BonusAlreadyUsed',7033:'ShopBonusCapReached',7034:'NotTheShopsPaymentAccount',7035:'CustomerDidNotSign',7036:'CoinsMustGoToThePayer',7037:'PaymentDidNotArrive',7038:'NotAFirstPurchase',7040:'ShopTakesReturns',7041:'WrongWindow',7042:'NoSuchWaitingReward',7043:'RefundWindowOver',7044:'MoreThanWasPaid',7045:'RefundNotToTheCustomer',7046:'TooEarlyToClaim',7050:'ShopHasNoPerk',7051:'NotYourCoinAccount',7052:'BelowThePerkLevel',7053:'MoreThanYouAgreedToPay',7104:'NoSuchInstruction',2724315840:'IncorrectAccount (Token-2022 hook library)'};
const FIELDLESS={6:'AlreadyProcessed',7:'BlockhashNotFound',11:'SignatureFailure'}; // from litesvm's TransactionErrorFieldless
function describe(r,logs){ const l=logs.filter(x=>/Error|failed|insufficient|unauthorized|exceeded|privilege/i.test(x)); const c=logs.join('\n').match(/custom program error: 0x([0-9a-f]+)/); const n=c&&parseInt(c[1],16);
  const a=logs.join('\n').match(/Error Code: (\w+)/); const e0=r.err(),fl=typeof e0==='number'?FIELDLESS[e0]:null; if(fl)return fl; return [String(e0).slice(0,120), n!=null?`0x${n.toString(16)}${a&&!a[1].startsWith('Custom')?' '+a[1]:ERR[n]?' '+ERR[n]:''}`:'', l[0]||''].filter(Boolean).join(' | '); }

// one Gular shop: stock mint, DBC config + pool, hook, gate
export class Gular{
  constructor(w,{k=1.25,quote=100_000_000000n,hookFile='gular_hook.so',rewardsFile='gular_rewards.so',upgradeAuth=null,stock=null,stockProg=SPL,stockAuth=null,cfg={},share=null}={}){ this.w=w; const S=w.svm;
    if(share){this.hookId=share.hookId;this.rewId=share.rewId;this.deployer=share.deployer}else{ this.hookId=Keypair.generate().publicKey; this.rewId=Keypair.generate().publicKey; this.deployer=upgradeAuth||w.user();
    this.hookPd=w.deployUpgradeable(this.hookId,`${DIR}/build/${hookFile}`,this.deployer.publicKey); this.rewPd=w.deployUpgradeable(this.rewId,`${DIR}/build/${rewardsFile}`,this.deployer.publicKey); }
    this.shop=w.user(); this.stockAuth=stockAuth||w.user(); this.stockProg=stockProg;
    if(stock) this.stock=stock; else { const sm=Keypair.generate(); this.stock=sm.publicKey;
      w.must([SystemProgram.createAccount({fromPubkey:this.stockAuth.publicKey,newAccountPubkey:sm.publicKey,space:82,lamports:1461600,programId:SPL}),T.createInitializeMint2Instruction(sm.publicKey,6,this.stockAuth.publicKey,null)],[this.stockAuth,sm]); }
    this.layout({k,quote,cfg,cfgK:Keypair.generate(),mintK:Keypair.generate()}); }
  // every address and the curve itself, worked out from the keys. Needs hookId, rewId, shop and stock set first
  layout({k=1.25,quote=100_000_000000n,cfg={},cfgK,mintK}){
    this.k=k; this.quote=quote; const s0=Q64, s1=isqrt(BigInt(Math.round(k*1e6))*(1n<<128n)/1000000n), liq=(quote<<128n)/(s1-s0);
    this.s0=s0;this.s1=s1; const b=x=>new BN(x.toString()); this.cfgK=cfgK; this.mintK=mintK; this.mint=this.mintK.publicKey;
    const [hi,lo]=[this.mint,this.stock].sort((a,b)=>Buffer.compare(b.toBuffer(),a.toBuffer()));
    this.pool=pda(['pool',this.cfgK.publicKey,hi,lo],DBC)[0]; this.bv=pda(['token_vault',this.mint,this.pool],DBC)[0]; this.qv=pda(['token_vault',this.stock,this.pool],DBC)[0];
    [this.rule,this.ruleB]=pda(['rule',this.mint],this.hookId); [this.metas,this.metasB]=pda(['extra-account-metas',this.mint],this.hookId); [this.gate,this.gateB]=pda(['gate',this.mint],this.rewId);
    const z=new BN(0), vest={vestingPercentage:0,bpsPerPeriod:0,numberOfPeriods:0,cliffDurationFromMigrationTime:0,frequency:0};
    this.params={poolFees:{baseFee:{cliffFeeNumerator:new BN(2_500_000),firstFactor:0,secondFactor:z,thirdFactor:z,baseFeeMode:0},dynamicFee:null},collectFeeMode:0,migrationOption:1,activationType:1,tokenType:1,tokenDecimal:6,
      partnerLiquidityPercentage:0,partnerPermanentLockedLiquidityPercentage:100,creatorLiquidityPercentage:0,creatorPermanentLockedLiquidityPercentage:0,migrationQuoteThreshold:b(quote),sqrtStartPrice:b(s0),
      lockedVesting:{amountPerPeriod:z,cliffDurationFromMigrationTime:z,frequency:z,numberOfPeriod:z,cliffUnlockAmount:z},migrationFeeOption:6,tokenSupply:null,creatorTradingFeePercentage:0,tokenUpdateAuthority:1,
      migrationFee:{feePercentage:0,creatorFeePercentage:0},migratedPoolFee:{collectFeeMode:0,dynamicFee:0,poolFeeBps:25},poolCreationFee:z,partnerLiquidityVestingInfo:vest,creatorLiquidityVestingInfo:vest,
      migratedPoolBaseFeeMode:0,migratedPoolMarketCapFeeSchedulerParams:{numberOfPeriod:0,sqrtPriceStepBps:0,schedulerExpirationDuration:0,reductionFactor:z},enableFirstSwapWithMinFee:false,compoundingFeeBps:0,padding:[0,0],curve:[{sqrtPrice:b(s1+s1/1000n),liquidity:b(liq)}],...cfg}; }
  async cfgIx(){return dbc.methods.createConfigWithTransferHook(this.params).accountsPartial({config:this.cfgK.publicKey,feeClaimer:this.shop.publicKey,leftoverReceiver:this.shop.publicKey,quoteMint:this.stock,transferHookProgram:this.hookId,payer:this.shop.publicKey}).instruction()}
  async poolIx(){return dbc.methods.initializeVirtualPoolWithToken2022TransferHook({name:'Gular Coin',symbol:'GULAR',uri:'x'}).accountsPartial({config:this.cfgK.publicKey,poolAuthority:poolAuth,creator:this.shop.publicKey,baseMint:this.mint,quoteMint:this.stock,pool:this.pool,baseVault:this.bv,quoteVault:this.qv,transferHookProgram:this.hookId,payer:this.shop.publicKey,tokenQuoteProgram:this.stockProg,tokenProgram:T22}).instruction()}
  initIxs(){ const R=n=>this.w.svm.minimumBalanceForRentExemption(BigInt(n));
    return [new TransactionInstruction({programId:this.hookId,keys:[m(this.shop.publicKey,1,1),m(this.mint,0,1),m(this.rule,1),m(this.metas,1),m(this.bv),m(this.gate),m(SYS)],data:Buffer.concat([u64(1),u64(R(96)),u64(R(86)),Buffer.from([this.ruleB,this.metasB])])}),
      new TransactionInstruction({programId:this.rewId,keys:[m(this.shop.publicKey,1,1),m(this.mint,0,1),m(this.gate,1),m(this.pool),m(SYS)],data:Buffer.concat([u64(0),u64(R(104)),Buffer.from([this.gateB])])})]; }
  async setup(stockForShop){ const w=this.w; w.must([await this.cfgIx()],[this.shop,this.cfgK]); w.must([await this.poolIx(),...this.initIxs()],[this.shop,this.mintK]);
    this.shopStock=w.mintTo(this.stock,this.stockAuth,this.shop.publicKey,stockForShop??this.quote*2n,this.stockProg); return this; }
  ata(o,p=T22,mint=this.mint){return T.getAssociatedTokenAddressSync(mint,o,true,p)}
  mkAta(payer,o){return T.createAssociatedTokenAccountIdempotentInstruction(payer,this.ata(o),o,this.mint,T22)}
  hookMetas(){return [m(this.rule),m(this.gate),m(this.hookId),m(this.metas)]}
  dbcMetas(user,inp,out){return [m(poolAuth),m(this.cfgK.publicKey),m(this.pool,1),m(inp,1),m(out,1),m(this.bv,1),m(this.qv,1),m(this.mint,1),m(this.stock),m(user,0,1),m(T22),m(this.stockProg),m(DBC),m(evAuth),m(DBC)]}
  swapIx(user,inp,out,amt,min=0n,mode=0,hm=this.hookMetas()){ const d=Buffer.concat([disc('global:swap2_with_transfer_hook'),u64(amt),u64(min),Buffer.from([mode, ...(hm.length?[1,0,0,0,0,hm.length]:[0,0,0,0])])]);
    return new TransactionInstruction({programId:DBC,keys:[...this.dbcMetas(user,inp,out),...hm],data:d}) }
  rewardIx(to,amt,{shop=this.shop.publicKey,shopStock=this.shopStock,min=0n,mode=0,gate=this.gate,dbcId=DBC,hm=this.hookMetas(),edit}={}){ const keys=[m(gate,1),m(shop,1,1),m(dbcId),...this.dbcMetas(shop,shopStock,this.ata(to)),...hm]; if(edit)edit(keys);
    return new TransactionInstruction({programId:this.rewId,keys,data:Buffer.concat([u64(1),u64(amt),u64(min),u64(mode)])}) }
  reward(to,amt,o){return this.w.must([this.mkAta(this.shop.publicKey,to),this.rewardIx(to,amt,o)],[this.shop])}
  stockAta(o){return this.ata(o,this.stockProg,this.stock)}
  sellIxs(user,amt,o={}){return [T.createAssociatedTokenAccountIdempotentInstruction(user,this.stockAta(user),user,this.stock,this.stockProg),this.swapIx(user,this.ata(user),this.stockAta(user),amt,0n,0,o.hm)]}
  sell(u,amt,o){return this.w.send(this.sellIxs(u.publicKey,amt??this.w.bal(this.ata(u.publicKey)),o),[u])}
  state(){return dbc.coder.accounts.decode('transferHookPool',Buffer.from(this.w.acc(this.pool).data)).poolState}
  config(){return dbc.coder.accounts.decode('configWithTransferHook',Buffer.from(this.w.acc(this.cfgK.publicKey).data)).config}
}
export const depth=logs=>Math.max(...logs.map(l=>+(l.match(/invoke \[(\d+)\]/)?.[1]||0)));
export const results=[]; export const rec=(spike,what,pass,got)=>{results.push({spike,what,pass,got});console.log(`${pass===null?'INFO':pass?'ok  ':'BAD '} ${spike} ${what}: ${got}`)};
export const pct=(a,b)=>(Number(a)*100/Number(b)).toFixed(1)+'%';

// Gular with the safety pot: same shop, different rewards program
export class PotGular extends Gular{
  constructor(w,o={}){super(w,{...o,rewardsFile:'gular_rewards_pot.so'})}
  layout(o){super.layout(o); this.pot=T.getAssociatedTokenAddressSync(this.stock,this.gate,true,this.stockProg)}
  rent(n){return this.w.svm.minimumBalanceForRentExemption(BigInt(n))}
  potIx(){return T.createAssociatedTokenAccountIdempotentInstruction(this.shop.publicKey,this.pot,this.gate,this.stock,this.stockProg)}
  initIxs(){const [h]=super.initIxs(); return [h,new TransactionInstruction({programId:this.rewId,keys:[m(this.shop.publicKey,1,1),m(this.mint,0,1),m(this.gate,1),m(this.pool),m(SYS),m(this.cfgK.publicKey),m(this.pot)],data:Buffer.concat([u64(0),u64(this.rent(192)),Buffer.from([this.gateB])])})]}
  async setup(s){this.w.must([this.potIx()],[this.shop]); return super.setup(s)}
  rec(coin){return pda(['cust',coin],this.rewId)}
  // the 25 accounts a reward touches. Checkout starts with these. On their own (tag 1) they are the old reward with no payment, which the program refuses
  accountsIx(to,amt,o={}){const ix=super.rewardIx(to,amt,{...o,edit:undefined}); const [r,b]=this.rec(o.coin||this.ata(to)); if(o.coin)ix.keys[7].pubkey=o.coin; ix.keys.push(m(this.pot,1),m(r,1),m(SYS));
    ix.data=Buffer.concat([u64(1),u64(amt),u64(o.min??0n),u64(o.mode??0),u64(o.maxLock??(1n<<62n)),u64(this.rent(80)),Buffer.from([b])]); if(o.edit)o.edit(ix.keys); return ix}
  termsIx(rate,bonus,maxBonus,left,window=0n,level=0n,discount=0n){this.window=window;return new TransactionInstruction({programId:this.rewId,keys:[m(this.gate),m(this.shop.publicKey,1,1),m(this.terms,1),m(this.till),m(SYS)],data:Buffer.concat([u64(6),u64(rate),u64(bonus),u64(maxBonus),u64(left),u64(window),u64(level),u64(discount),u64(this.rent(152))])})}
  // a checkout: the 25 reward accounts, then terms, customer, their payment account, the shop's, the payment mint and its program
  payIx(c,price,o={}){const ix=this.accountsIx(c,price,o); ix.keys.push(m(this.terms,1),m(c,0,1),m(this.ata(c,SPL,this.usdc),1),m(this.till,1),m(this.usdc),m(SPL));
    ix.data=Buffer.concat([u64(5),u64(price),u64(o.min??0n),u64(o.mode??0),u64(o.maxLock??(1n<<62n)),u64(this.rent(80)),u64(0),u64(this.rent(8)),u64(o.perk?1:0),u64(o.most??price)]); return ix}
  // Tests that only need "this customer has earned a reward" buy it at a test shop whose terms give 1 raw stock per raw payment, so price = stock
  ensureCheckout(){ if(this.terms)return; const w=this.w,bank=w.user(); this.usdc=w.mint(bank); this.terms=pda(['shop',this.mint],this.rewId)[0]; this.till=this.ata(this.shop.publicKey,SPL,this.usdc);
    w.must([T.createAssociatedTokenAccountIdempotentInstruction(this.shop.publicKey,this.till,this.shop.publicKey,this.usdc),this.termsIx(1_000000n,0n,0n,0n)],[this.shop]) }
  // gives the customer the test USDC and builds the checkout. The customer has to sign it as well as the shop
  rewardIx(to,amt,o={}){ this.ensureCheckout(); this.w.mintTo(this.usdc,this.w.auth.get(this.usdc.toBase58()),to,amt); const ix=this.payIx(to,amt,{...o,edit:undefined}); if(o.edit)o.edit(ix.keys); return ix}
  // for a shop with other terms (its own rate, or a return window): switch to 1 to 1 and instant, run f, put the terms back
  instant(f){ this.ensureCheckout(); const d=Buffer.from(this.w.acc(this.terms).data), old=[96,104,112,120,128,136,144].map(o=>d.readBigUInt64LE(o));
    if(old[0]===1_000000n&&old[4]===0n)return f(); const set=t=>this.w.must([this.termsIx(...t)],[this.shop]), keep=this.window;
    set([1_000000n,old[1],old[2],old[3],0n,old[5],old[6]]); const r=f(); set(old); this.window=keep; return r }
  reward(to,amt,o){const c=this.w.keys.get(to.toBase58()); return this.instant(()=>this.w.must([this.mkAta(this.shop.publicKey,to),this.rewardIx(to,amt,o)],[this.shop,c]))}
  tableAddresses(){const fixed=[...this.dbcMetas(this.shop.publicKey,this.shopStock,this.pot),...this.hookMetas()].map(k=>k.pubkey).concat([this.gate,this.pot,SYS,this.terms,this.till,this.usdc,ATA,this.rewId]).filter(k=>!k.equals(this.shop.publicKey)); const seen=new Set(); return fixed.filter(k=>!seen.has(k.toBase58())&&seen.add(k.toBase58()))}
  // address lookup table: the shop's fixed addresses, stored once on chain so each checkout only points at them
  makeTable(){const w=this.w,slot=w.svm.getClock().slot; w.svm.warpToSlot(slot+2n); const sh=Buffer.alloc(16); 
    const addrs=this.tableAddresses();
    const key=Keypair.generate().publicKey; const h=Buffer.alloc(56); h.writeUInt32LE(1,0); h.writeBigUInt64LE(0xffffffffffffffffn,4); h.writeBigUInt64LE(0n,12); h[20]=0; h[21]=0; const d=Buffer.concat([h,...addrs.map(a=>a.toBuffer())]); const prog=W.AddressLookupTableProgram.programId;
    w.svm.setAccount({address:key.toBase58(),data:d,executable:false,lamports:this.rent(d.length),programAddress:prog.toBase58(),space:BigInt(d.length)}); this.table=new W.AddressLookupTableAccount({key,state:W.AddressLookupTableAccount.deserialize(d)}); this.tableRent=this.rent(d.length); return this.table}
  backIx(user,amt,o={}){const c=this.ata(user),k=[m(this.gate,1),m(user,1,1),m(DBC),...this.dbcMetas(user,c,this.stockAta(user)),...this.hookMetas(),m(this.pot,1),m(this.rec(c)[0],1)]; if(o.edit)o.edit(k);
    return new TransactionInstruction({programId:this.rewId,keys:k,data:Buffer.concat([u64(2),u64(amt),u64(o.min??0n),u64(0)])})}
  back(u,amt,o){const k=u.publicKey; return this.w.send([T.createAssociatedTokenAccountIdempotentInstruction(k,this.stockAta(k),k,this.stock,this.stockProg),this.backIx(k,amt??this.w.bal(this.ata(k)),o)],[u])}
  syncIx(owner){const c=this.ata(owner);return new TransactionInstruction({programId:this.rewId,keys:[m(this.gate,1),m(this.rec(c)[0],1),m(c)],data:u64(3)})}
  takeIx(amt,o={}){const k=[m(this.gate),m(this.shop.publicKey,0,1),m(this.pot,1),m(o.to||this.shopStock,1),m(this.stock),m(this.stockProg)]; if(o.edit)o.edit(k); return new TransactionInstruction({programId:this.rewId,keys:k,data:Buffer.concat([u64(4),u64(amt)])})}
  books(){const d=Buffer.from(this.w.acc(this.gate).data),r=o=>d.readBigUInt64LE(o); const B=r(136),Tc=r(144),fl=r(152),v=(Tc*fl)>>40n; const wait=r(168); return {B,T:Tc,fl,wait,need:(B>v?B-v:0n)+wait,pot:this.w.bal(this.pot)}}
  record(owner){const a=this.w.acc(this.rec(this.ata(owner))[0]); if(!a)return null; const d=Buffer.from(a.data); return {b:d.readBigUInt64LE(64),t:d.readBigUInt64LE(72)}}
}
// the never-filling curve: 1.25x ramp, then a flat top about 1000x bigger
export function shelf(g){const b=x=>new BN(x.toString()),s2=g.s1+g.s1/2000n,sh=g.quote*1000n,l2=(sh<<128n)/(s2-g.s1),p=g.params;p.migrationQuoteThreshold=b(g.quote+sh*9n/10n);p.curve=[{sqrtPrice:b(g.s1),liquidity:p.curve[0].liquidity},{sqrtPrice:b(s2),liquidity:b(l2)}];return g}

// a Gular shop with a checkout: payment, reward and lesson bonus in one instruction
export class ShopGular extends PotGular{
  async open({usdc,lesson=LESSON,rate=200n,bonus=500n,maxBonus=1n<<60n,left=50n,window=0n,level=0n,discount=0n,stock}){ await this.setup(stock); this.usdc=usdc; this.lesson=lesson; this.terms=pda(['shop',this.mint],this.rewId)[0]; this.till=this.ata(this.shop.publicKey,SPL,usdc);
    this.w.must([T.createAssociatedTokenAccountIdempotentInstruction(this.shop.publicKey,this.till,this.shop.publicKey,usdc),this.termsIx(rate,bonus,maxBonus,left,window,level,discount)],[this.shop]); return this}
  marker(c){return pda(['used',c],this.rewId)[0]}
  buyIx(c,price,{perk=false,bonus=!perk,edit,min=0n,most=price}={}){const ix=this.payIx(c,price,{perk,min,most}); if(bonus)ix.keys.push(m(this.lesson.publicKey,0,1),m(this.marker(c),1)); if(edit)edit(ix.keys); return ix}
  // shops that take returns: set aside, then claim or refund
  wait(c,id){return pda(['pend',c,u64(id)],this.rewId)[0]}
  holdIx(c,price,id,{perk=false,bonus=!perk,edit,min=0n,window=this.window,most=price}={}){const usdc=this.usdc,k=[m(this.gate,1),m(this.shop.publicKey,1,1),m(this.terms,1),m(this.wait(c,id),1),m(c,0,1),m(this.ata(c,SPL,usdc),1),m(this.till,1),m(usdc),m(SPL),m(this.shopStock,1),m(this.pot,1),m(this.stock),m(this.stockProg),m(SYS),m(this.pool)]; if(bonus)k.push(m(this.lesson.publicKey,0,1),m(this.marker(c),1)); if(perk)k.push(m(this.rec(this.ata(c))[0],1),m(this.ata(c))); if(edit)edit(k);
    return new TransactionInstruction({programId:this.rewId,keys:k,data:Buffer.concat([u64(7),u64(price),u64(min),u64(window),u64(id),u64(this.rent(152)),u64(this.rent(8)),u64(perk?1:0),u64(most)])})}
  refundIx(c,id,usd,{edit}={}){const usdc=this.usdc,k=[m(this.gate,1),m(this.shop.publicKey,1,1),m(this.wait(c,id),1),m(this.pot,1),m(this.shopStock,1),m(this.stock),m(this.stockProg),m(this.till,1),m(this.ata(c,SPL,usdc),1),m(usdc),m(SPL),m(this.terms,1)]; if(edit)edit(k); return new TransactionInstruction({programId:this.rewId,keys:k,data:Buffer.concat([u64(8),u64(usd)])})}
  claimIx(c,id,{sender=c,edit}={}){const coin=this.ata(c),k=[m(this.gate,1),m(sender,1,1),m(DBC),...this.dbcMetas(this.gate,this.pot,coin),...this.hookMetas(),m(this.pot,1),m(this.rec(coin)[0],1),m(SYS),m(this.wait(c,id),1),m(this.shop.publicKey,1)]; k[12].isSigner=false; if(edit)edit(k);
    return new TransactionInstruction({programId:this.rewId,keys:k,data:Buffer.concat([u64(9),u64(0),u64(0),u64(0),u64(0),u64(this.rent(80)),u64(0)])})}
  claimIxs(c,id,o={}){return [this.mkAta(o.sender||c,c),this.claimIx(c,id,o)]}
  waiting(c,id){const a=this.w.acc(this.wait(c,id)); if(!a)return null; const d=Buffer.from(a.data),r=o=>d.readBigUInt64LE(o); return {price:r(96),stock:r(104),extra:r(112),ready:r(120),bonus:r(128),lamports:a.lamports}}
  buyIxs(c,price,o){return [this.mkAta(this.shop.publicKey,c),this.buyIx(c,price,o)]}
}
// version 0 transaction, optionally with a lookup table. Returns the signed transaction so tests can tamper with it
World.prototype.v0=function(ixs,signers,table,cu=400000){this.svm.expireBlockhash();const t=new W.VersionedTransaction(new W.TransactionMessage({payerKey:signers[0].publicKey,recentBlockhash:this.svm.latestBlockhash(),instructions:[ComputeBudgetProgram.setComputeUnitLimit({units:cu}),...ixs]}).compileToV0Message(table?[table]:[]));t.sign(signers);return t};
World.prototype.sendRaw=function(raw){const r=this.svm.sendTransaction(getTransactionDecoder().decode(raw));const bad=r instanceof L.FailedTransactionMetadata,md=bad?r.meta():r,logs=md.logs();return {ok:!bad,cu:Number(md.computeUnitsConsumed()),logs,size:raw.length,err:bad?describe(r,logs):null}};
World.prototype.mint=function(auth,dec=6){const k=Keypair.generate();this.auth.set(k.publicKey.toBase58(),auth);this.must([SystemProgram.createAccount({fromPubkey:auth.publicKey,newAccountPubkey:k.publicKey,space:82,lamports:1461600,programId:SPL}),T.createInitializeMint2Instruction(k.publicKey,dec,auth.publicKey,null)],[auth,k]);return k.publicKey};
World.prototype.pass=function(sec){const c=this.svm.getClock();c.unixTimestamp=c.unixTimestamp+BigInt(sec);this.svm.setClock(c)};
