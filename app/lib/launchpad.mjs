// The launchpad: build a coin launch, and list every coin from the chain.
// A launch is Meteora DBC the way Invent sets it up, plus our rule in one extra step (code/lib.mjs, checked in test/flow.mjs).
import {Keypair,PublicKey,SystemProgram,TransactionInstruction} from '@solana/web3.js';
import * as T from '@solana/spl-token';
import {unpack as unpackMetadata} from '@solana/spl-token-metadata';
import {createDbcProgram} from '@meteora-ag/dynamic-bonding-curve-sdk';
import BN from 'bn.js';
import {DBC,SPL,T22,pda,m,data,poolAuth} from './base.mjs';
import {PRESETS} from './presets.mjs';

const SYS=SystemProgram.programId;
const UNIT=1_000000, GATE_LEN=192, TERMS_LEN=152, POOL_LEN=424;
export const LAUNCH_SOL=30_000_000;   // what a launcher's wallet needs for every account a launch opens
const FUND_KEEPS=100_000_000;         // the launch fund never takes the guest fund below this

// ---- the curve: 1 to 1.25 over a little stock, then a flat top about 1000 times bigger, so it never completes ----
const Q64=1n<<64n;
const isqrt=n=>{ let x=BigInt(Math.floor(Math.sqrt(Number(n)))); for(let i=0;i<60;i++)x=(x+n/x)>>1n; while(x*x>n)x--; return x };
export function curveParams(quote){
  const b=x=>new BN(x.toString()), z=new BN(0), s0=Q64, s1=isqrt(1250000n*(1n<<128n)/1000000n), liq=(quote<<128n)/(s1-s0);
  const s2=s1+s1/2000n, shelf=quote*1000n, l2=(shelf<<128n)/(s2-s1);
  const vest={vestingPercentage:0,bpsPerPeriod:0,numberOfPeriods:0,cliffDurationFromMigrationTime:0,frequency:0};
  return {poolFees:{baseFee:{cliffFeeNumerator:new BN(2_500_000),firstFactor:0,secondFactor:z,thirdFactor:z,baseFeeMode:0},dynamicFee:null},collectFeeMode:0,migrationOption:1,activationType:1,tokenType:1,tokenDecimal:6,
    partnerLiquidityPercentage:0,partnerPermanentLockedLiquidityPercentage:100,creatorLiquidityPercentage:0,creatorPermanentLockedLiquidityPercentage:0,migrationQuoteThreshold:b(quote+shelf*9n/10n),sqrtStartPrice:b(s0),
    lockedVesting:{amountPerPeriod:z,cliffDurationFromMigrationTime:z,frequency:z,numberOfPeriod:z,cliffUnlockAmount:z},migrationFeeOption:6,tokenSupply:null,creatorTradingFeePercentage:0,tokenUpdateAuthority:1,
    migrationFee:{feePercentage:0,creatorFeePercentage:0},migratedPoolFee:{collectFeeMode:0,dynamicFee:0,poolFeeBps:25},poolCreationFee:z,partnerLiquidityVestingInfo:vest,creatorLiquidityVestingInfo:vest,
    migratedPoolBaseFeeMode:0,migratedPoolMarketCapFeeSchedulerParams:{numberOfPeriod:0,sqrtPriceStepBps:0,schedulerExpirationDuration:0,reductionFactor:z},enableFirstSwapWithMinFee:false,compoundingFeeBps:0,padding:[0,0],
    curve:[{sqrtPrice:b(s1),liquidity:b(liq)},{sqrtPrice:b(s2),liquidity:b(l2)}]};
}

export function launchpad(conn,cfg,{rewards,hook,stock,usdc,key,build,b64}){
  const dbc=createDbcProgram(conn,'confirmed');
  const at=(seeds,program)=>PublicKey.findProgramAddressSync(seeds,program);
  const B=s=>Buffer.from(s);

  // every address of one coin, from its config and mint keys
  function coin(config,mint){
    const [hi,lo]=[mint,stock].sort((a,b)=>Buffer.compare(b.toBuffer(),a.toBuffer()));
    const pool=pda(['pool',config,hi,lo],DBC);
    const [gate,gateBump]=at([B('gate'),mint.toBuffer()],rewards), [rule,ruleBump]=at([B('rule'),mint.toBuffer()],hook), [metas,metasBump]=at([B('extra-account-metas'),mint.toBuffer()],hook);
    return {config,mint,pool,gate,gateBump,rule,ruleBump,metas,metasBump,
      baseVault:pda(['token_vault',mint,pool],DBC), quoteVault:pda(['token_vault',stock,pool],DBC),
      pot:T.getAssociatedTokenAddressSync(stock,gate,true,SPL), terms:pda(['shop',mint],rewards)} }

  // the three steps of a launch, as instruction lists
  async function launchSteps({shop,config,mint,name,symbol,terms,rents}){
    const c=coin(config,mint), till=T.getAssociatedTokenAddressSync(usdc,shop,true,SPL), ix=(programId,keys,d)=>new TransactionInstruction({programId,keys,data:d});
    const curve=await dbc.methods.createConfigWithTransferHook(curveParams(BigInt(cfg.curveStock))).accountsPartial({config,feeClaimer:shop,leftoverReceiver:shop,quoteMint:stock,transferHookProgram:hook,payer:shop}).instruction();
    const pool=await dbc.methods.initializeVirtualPoolWithToken2022TransferHook({name,symbol,uri:''}).accountsPartial({config,poolAuthority:poolAuth,creator:shop,baseMint:mint,quoteMint:stock,pool:c.pool,baseVault:c.baseVault,quoteVault:c.quoteVault,transferHookProgram:hook,payer:shop,tokenQuoteProgram:SPL,tokenProgram:T22}).instruction();
    const safetyPot=T.createAssociatedTokenAccountIdempotentInstruction(shop,c.pot,c.gate,stock,SPL);
    const ourHook=ix(hook,[m(shop,1,1),m(mint,0,1),m(c.rule,1),m(c.metas,1),m(c.baseVault),m(c.gate),m(SYS)],Buffer.concat([data(1,rents[96],rents[86]),Buffer.from([c.ruleBump,c.metasBump])]));
    const ourGate=ix(rewards,[m(shop,1,1),m(mint,0,1),m(c.gate,1),m(c.pool),m(SYS),m(config),m(c.pot)],Buffer.concat([data(0,rents[GATE_LEN]),Buffer.from([c.gateBump])]));
    const tillIx=T.createAssociatedTokenAccountIdempotentInstruction(shop,till,shop,usdc,SPL);
    const setTerms=ix(rewards,[m(c.gate),m(shop,1,1),m(c.terms,1),m(till),m(SYS)],data(6,terms.rate,0,0,0,terms.window,terms.level,terms.off,rents[TERMS_LEN]));
    return {coin:c,steps:[[curve],[safetyPot,pool,ourHook,ourGate],[tillIx,setTerms]]} }

  // the launcher's wallet becomes the shop. The server makes the two one-time keys and signs with them, the launcher signs the rest
  async function launch({owner,name,symbol,reward,window,off,level}){
    const shop=new PublicKey(owner), config=Keypair.generate(), mint=Keypair.generate(), faucet=key('FAUCET_KEY_SECRET');
    const rents=Object.fromEntries(await Promise.all([86,96,TERMS_LEN,GATE_LEN].map(async n=>[n,await conn.getMinimumBalanceForRentExemption(n)])));
    const terms={rate:PRESETS.reward[reward],window:PRESETS.window[window],off:PRESETS.off[off],level:PRESETS.off[off]?PRESETS.level[level]:0};
    const [have,fund]=await conn.getMultipleAccountsInfo([shop,faucet.publicKey],'confirmed'), short=LAUNCH_SOL-(have?.lamports||0);
    if(!have)throw Error('This wallet has no devnet SOL yet. Press Try it first.');
    if(short>0&&(fund?.lamports||0)<short+FUND_KEEPS)throw Error('The launch fund is empty for now. It is test money, so tell us and we will refill it.');
    const {steps,coin:c}=await launchSteps({shop,config:config.publicKey,mint:mint.publicKey,name,symbol,terms,rents});
    // the top up rides in the first step, so it only moves if that step happens
    if(short>0)steps[0].unshift(SystemProgram.transfer({fromPubkey:faucet.publicKey,toPubkey:shop,lamports:short}));
    const signers=[short>0?[faucet,config]:[config],[mint],[]], recent=await conn.getLatestBlockhash('confirmed');
    const txs=[]; for(let i=0;i<steps.length;i++) txs.push(b64((await build(steps[i],shop,signers[i],null,400000,recent)).tx));
    return {txs,lastValidBlockHeight:recent.lastValidBlockHeight,mint:c.mint.toBase58()} }

  // ---- the launch board ----
  const read=(a,off)=>Buffer.from(a.data).readBigUInt64LE(off);
  const key32=(a,off)=>new PublicKey(Buffer.from(a.data).subarray(off,off+32));
  const many=async keys=>{ const out=[]; for(let i=0;i<keys.length;i+=100)out.push(...await conn.getMultipleAccountsInfo(keys.slice(i,i+100),'confirmed')); return out };
  const owned=(a,program)=>!!a&&a.owner.equals(program);

  // Anyone can open a gate on the program, so a coin is only listed if the chain shows the whole rule is on it
  async function board(){
    const found=(await conn.getProgramAccounts(rewards,{commitment:'confirmed',filters:[{dataSize:GATE_LEN}]})).slice(0,200);
    const gates=found.map(({pubkey,account})=>{ const mint=key32(account,32);
      return {gate:pubkey,shop:key32(account,0),mint,pool:key32(account,64),pot:key32(account,104),rule:pda(['rule',mint],hook),terms:pda(['shop',mint],rewards)} });
    const first=await many(gates.flatMap(g=>[g.mint,g.pool,g.rule,g.terms,g.pot]));
    const rows=gates.map((g,i)=>{ const [mint,pool,rule,terms,pot]=first.slice(i*5,i*5+5); return {...g,a:{mint,pool,rule,terms,pot}} })
      .filter(g=>g.gate.equals(pda(['gate',g.mint],rewards))&&owned(g.a.mint,T22)&&owned(g.a.pool,DBC)&&g.a.pool.data.length===POOL_LEN&&owned(g.a.rule,hook)
        &&key32(g.a.rule,32).equals(pda(['token_vault',g.mint,g.pool],DBC))&&key32(g.a.rule,64).equals(g.gate));
    const configs=await many(rows.map(g=>key32(g.a.pool,72)));
    const coins=[];
    rows.forEach((g,i)=>{ const config=configs[i];
      if(!owned(config,DBC)||!key32(config,8).equals(stock)||!g.a.pot)return;       // only stock the site knows
      let meta, hooked; try{ const mint=T.unpackMint(g.mint,g.a.mint,T22); hooked=T.getTransferHook(mint)?.programId.equals(hook);
        meta=unpackMetadata(T.getExtensionData(T.ExtensionType.TokenMetadata,mint.tlvData)) }catch{ return }
      if(!hooked)return;
      const d=Buffer.from(g.a.pool.data), sqrt=(d.readBigUInt64LE(288)<<64n)|d.readBigUInt64LE(280);
      const inCurve=Number(read(g.a.pool,240))/UNIT, inPot=Number(read(g.a.pot,64))/UNIT, t=owned(g.a.terms,rewards)?g.a.terms:null;
      const demo=Object.entries(cfg.shops).find(([,s])=>s.mint===g.mint.toBase58())?.[0]||null;
      coins.push({mint:g.mint.toBase58(),shop:g.shop.toBase58(),demo,name:meta.name.slice(0,32),symbol:meta.symbol.slice(0,10),
        inCurve,inPot,behind:inCurve+inPot,price:(Number(sqrt)/2**64)**2,
        terms:t?{rate:Number(read(t,96))/UNIT,window:Number(read(t,128)),level:Number(read(t,136))/UNIT,off:Number(read(t,144))/10000}:null}) });
    // the demo shops first, then whoever has the most stock behind them
    return coins.sort((a,b)=>(!!b.demo-!!a.demo)||b.behind-a.behind||a.name.localeCompare(b.name));
  }

  return {launch,launchSteps,board,coinOf:coin};
}
