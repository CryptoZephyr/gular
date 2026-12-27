// Runs Meteora Invent's OWN create-config and create-pool code (studio/src/lib/dbc/index.ts, unedited)
// against the local simulator. INVENT_DIR = path to a clone of github.com/MeteoraAg/meteora-invent
import {registerHooks} from 'node:module'; import {readFileSync,existsSync} from 'node:fs'; import {pathToFileURL,fileURLToPath} from 'node:url'; import path from 'node:path';
import {Gular,World,W,T,BN,DIR,rec,pct} from './lib.mjs'; import ts from 'typescript';
const inv=process.env.INVENT_DIR||'/tmp/ext3/inv', here=pathToFileURL(DIR+'/lib.mjs').href;
const stub='data:text/javascript,'+encodeURIComponent('export const createDammV2Config=()=>{},runSimulateTransaction=()=>{},uploadTokenMetadata=()=>{throw Error("no upload")},modifyComputeUnitPriceIx=()=>{};');
registerHooks({resolve(s,c,n){ if(c.parentURL?.includes('/studio/')){ if(s==='../../helpers'||s.endsWith('/metadata'))return{url:stub,shortCircuit:true};
    if(s.startsWith('.')){const f=path.resolve(path.dirname(fileURLToPath(c.parentURL)),s)+'.ts';if(existsSync(f))return{url:pathToFileURL(f).href,shortCircuit:true}} else return n(s,{...c,parentURL:here}); } return n(s,c)},
  load(u,c,n){ if(u.endsWith('.ts')&&u.includes('/studio/'))return{format:'module',shortCircuit:true,source:ts.transpileModule(readFileSync(fileURLToPath(u),'utf8'),{compilerOptions:{module:99,target:99}}).outputText}; return n(u,c)}});
const I=await import(pathToFileURL(inv+'/studio/src/lib/dbc/index.ts').href);
const w=new World(), g=new Gular(w), sent=[]; w.airdrop(g.shop.publicKey);
const info=k=>{const a=w.acc(k);return a?{data:Buffer.from(a.data),owner:new W.PublicKey(a.programAddress??a.owner),lamports:Number(a.lamports),executable:a.executable}:null};
const conn={commitment:'confirmed',rpcEndpoint:'http://localhost:8899',getEpochInfo:async()=>({epoch:0,absoluteSlot:1}),getSlot:async()=>1,getAccountInfo:async k=>info(k),getAccountInfoAndContext:async k=>({context:{slot:1},value:info(k)}),getMultipleAccountsInfo:async ks=>ks.map(info),
  getMinimumBalanceForRentExemption:async n=>Number(w.svm.minimumBalanceForRentExemption(BigInt(n))),getLatestBlockhash:async()=>({blockhash:w.svm.latestBlockhash(),lastValidBlockHeight:1}),
  sendTransaction:async(tx,s)=>{const r=w.send(tx.instructions,s);sent.push(r);if(!r.ok)throw Error(r.err+'\n'+r.logs.slice(-6).join('\n'));return 'local'},confirmTransaction:async()=>({value:{err:null}})};
const log=console.log; const quiet=async f=>{console.log=()=>{};try{return await f()}finally{console.log=log}};
const me=g.shop.publicKey.toBase58(), hook=g.hookId.toBase58();
const cfg={rpcUrl:'x',dryRun:false,keypairFilePath:'x',computeUnitPriceMicroLamports:0,quoteMint:g.stock.toBase58(),dbcConfig:{buildCurveMode:5,prices:[1,1.25,1.25125],liquidityWeights:[1,211000],
  token:{totalTokenSupply:+(process.env.SUPPLY||1e9),tokenBaseDecimal:6,tokenQuoteDecimal:6,tokenType:1,tokenAuthorityOption:1,leftover:0},
  fee:{baseFeeParams:{baseFeeMode:0,feeSchedulerParam:{startingFeeBps:25,endingFeeBps:25,numberOfPeriod:0,totalDuration:0}},dynamicFeeEnabled:false,collectFeeMode:0,creatorTradingFeePercentage:0,poolCreationFee:0,enableFirstSwapWithMinFee:false},
  migration:{migrationOption:1,migrationFeeOption:0,migrationFee:{feePercentage:0,creatorFeePercentage:0}},
  liquidityDistribution:{partnerLiquidityPercentage:0,partnerPermanentLockedLiquidityPercentage:100,creatorLiquidityPercentage:0,creatorPermanentLockedLiquidityPercentage:0},
  lockedVesting:{totalLockedVestingAmount:0,numberOfVestingPeriod:0,cliffUnlockAmount:0,totalVestingDuration:0,cliffDurationFromMigrationTime:0},activationType:1,leftoverReceiver:me,feeClaimer:me,transferHookProgram:hook},
  dbcPool:{creator:me,name:'Gular Coin',symbol:'GULAR',transferHookProgram:hook,metadata:{uri:'x'}}};
let key; try{ key=await quiet(()=>I.createDbcConfig(cfg,conn,{publicKey:g.shop.publicKey,payer:g.shop},g.stock)); rec('Invent','config with our hook, stock as quote, flat top curve',true,`created, ${sent.at(-1).size} bytes`) }catch(e){rec('Invent','config',false,e.message);process.exit(1)}
g.cfgK={publicKey:key};
try{ await quiet(()=>I.createDbcPool(cfg,conn,{publicKey:g.shop.publicKey,payer:g.shop},g.stock,g.mintK,key)); rec('Invent','pool with our hook',true,`created, ${sent.at(-1).size} bytes`)}catch(e){rec('Invent','pool',false,e.message);process.exit(1)}
// addresses depend on the config Invent generated
const {DBC,pda}=await import('./lib.mjs'); const [hi,lo]=[g.mint,g.stock].sort((a,b)=>Buffer.compare(b.toBuffer(),a.toBuffer())); g.pool=pda(['pool',key,hi,lo],DBC)[0]; g.bv=pda(['token_vault',g.mint,g.pool],DBC)[0]; g.qv=pda(['token_vault',g.stock,g.pool],DBC)[0];
g.shopStock=w.mintTo(g.stock,g.stockAuth,g.shop.publicKey,g.quote*50n);
const c=g.config(); rec('Invent','curve it built',null,`start ${(Number(c.sqrtStartPrice)/2**64)**2}, points ${c.curve.filter(p=>!p.liquidity.isZero()).map(p=>((Number(p.sqrtPrice)/2**64)**2).toFixed(4)).join(', ')}; fills at ${(Number(c.migrationQuoteThreshold)/1e6).toLocaleString()} stock`);
const out=w.user(); w.mintTo(g.stock,g.stockAuth,out.publicKey,10_000_000_000n);
const buy=()=>w.send([g.mkAta(out.publicKey,out.publicKey),g.swapIx(out.publicKey,g.stockAta(out.publicKey),g.ata(out.publicKey),1_000_000n)],[out]);
let r=buy(); rec('Invent','outsider buys in the gap before our rules are set',!r.ok,r.ok?'WORKED':'refused: '+r.err);
const thief=w.user(), ix=g.initIxs(); ix.forEach(i=>{i.keys=i.keys.map(k=>k.pubkey.equals(g.shop.publicKey)?{...k,pubkey:thief.publicKey}:k.pubkey.equals(g.mint)?{...k,isSigner:false}:k)}); r=w.send(ix,[thief]); rec('Invent','stranger sets the rules first in that gap, without the coin key',!r.ok,r.ok?'WORKED':'refused: '+r.err);
r=w.send(g.initIxs(),[g.shop,g.mintK]); rec('Invent','our own rule setup, a separate step Invent does not do',r.ok,r.ok?`${r.size} bytes`:r.err);
r=buy(); rec('Invent','outsider buys after setup',!r.ok,r.ok?'WORKED':'refused: '+r.err);
const cs=Array.from({length:30},()=>w.user()); const put=1_000_000_000n; for(const u of cs) g.reward(u.publicKey,put); let last,bad=0; for(const u of cs){r=g.sell(u);if(!r.ok)bad++;last=w.bal(g.stockAta(u.publicKey))}
rec('Invent','30 customers earn, then all swap back',bad===0,`stuck ${bad}, last one out ${pct(last,put)} on the plain contract without the pot`);
