// Sets up the demo shops the site sells from, on the programs devnet.mjs deployed.
//   node demo.mjs           devnet
//   node demo.mjs --local   the same steps on the local simulator (run devnet.mjs's programs there first, see app/test)
// Safe to run again: anything that already exists is left alone. Writes app/config/devnet.json (public addresses)
// and app/.env.local (the site server's own keys, never committed). No key is printed.
import {createRequire} from 'module'; import {createHash} from 'crypto'; import {readFileSync,writeFileSync,existsSync} from 'fs';
import {homedir} from 'os'; import path from 'path'; import {fileURLToPath} from 'url';
import {ShopGular,shelf,dbc,W,T,SPL,T22,DIR,m,pda} from './lib.mjs';
import {DEVNET_GENESIS} from './devnet.mjs';
const require=createRequire(import.meta.url); const bs58=(x=>x.default||x)(require('bs58'));
const {Keypair,PublicKey,SystemProgram,TransactionMessage,VersionedTransaction,ComputeBudgetProgram,AddressLookupTableProgram}=W;

const D=1_000000n;
const CURVE_STOCK=5n*D;   // stock that walks the price from 1 to 1.25. Small on purpose, so one sale visibly moves it
const RATE=200n, BONUS=500n, MAX_BONUS=50_000n, BONUSES=500n, LEVEL=10_000n, OFF=500n;
const SHOP_SOL=100_000_000 /* a shop pays about 0.0017 for each new customer */, FAUCET_SOL=500_000_000, SHOP_STOCK=200n*D, FAUCET_STOCK=10n*D;
const APP=path.join(DIR,'..','app');
export const SHOPS=JSON.parse(readFileSync(path.join(APP,'config','shops.json'),'utf8'));

export async function setup({conn,keysDir,log=console.log,outDir=APP,write=true}){
  const local=!!conn.local, sleep=ms=>local?Promise.resolve():new Promise(r=>setTimeout(r,ms));
  if(!local){ if(await conn.getGenesisHash()!==DEVNET_GENESIS) throw Error('This RPC is not Solana devnet. Stopping.') }
  const wallet=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path.join(keysDir,'wallet.json'),'utf8'))));
  const derive=label=>Keypair.fromSeed(createHash('sha256').update(wallet.secretKey.subarray(0,32)).update('gular-devnet:'+label).digest());
  const hook=derive('program:hook'), rewards=derive('program:rewards'), lesson=derive('lesson'), stockK=derive('test-stock'), usdcK=derive('demo:usdc'), faucet=derive('demo:faucet');

  const account=async k=>{await sleep(120); return conn.getAccountInfo(k,'confirmed')};
  const must=async(f,what)=>{for(let i=0;i<20;i++){const v=await f(); if(v)return v; await sleep(1500)} throw Error('check failed: '+what)};
  const link=s=>local?`local:${s.slice(0,16)}`:`https://explorer.solana.com/tx/${s}?cluster=devnet`;
  const send=async(what,ixs,signers,{table,units=400000}={})=>{
    for(let attempt=0;attempt<4;attempt++){ const {blockhash,lastValidBlockHeight}=await conn.getLatestBlockhash('confirmed');
      const tx=new VersionedTransaction(new TransactionMessage({payerKey:signers[0].publicKey,recentBlockhash:blockhash,instructions:[ComputeBudgetProgram.setComputeUnitLimit({units}),...ixs]}).compileToV0Message(table?[table]:[]));
      tx.sign(signers); const raw=tx.serialize(), sig=bs58.encode(tx.signatures[0]);
      try{ await conn.sendRawTransaction(raw) }catch(e){ if(!/Blockhash not found|429|address table/i.test(e.message)) throw Error(`${what}: ${e.message}\n${(e.logs||[]).slice(-6).join('\n')}`); await sleep(2000); continue }
      for(let i=0;;i++){ const s=(await conn.getSignatureStatus(sig)).value; if(s?.err) throw Error(`${what} failed: ${JSON.stringify(s.err)} ${link(sig)}`);
        if(s&&(s.confirmationStatus==='confirmed'||s.confirmationStatus==='finalized')){ log(`  ${what}: ${link(sig)}`); return sig }
        if(!s&&await conn.getBlockHeight('confirmed')>lastValidBlockHeight)break; if(i%4===3)await conn.sendRawTransaction(raw,{skipPreflight:true}).catch(()=>{}); await sleep(1500) } }
    throw Error(`${what} did not land. Run the script again`) };

  if(!(await account(rewards.publicKey))?.executable) throw Error('The programs are not deployed here. Run devnet.mjs first');
  if(!(await account(stockK.publicKey))) throw Error('The test stock is missing. Run devnet.mjs first');
  const rents={}; for(const n of [8,80,82,86,96,104,152,192]){rents[n]=await conn.getMinimumBalanceForRentExemption(n)}
  const bal=async k=>{const a=await account(k);return a?Buffer.from(a.data).readBigUInt64LE(64):0n};
  const ata=(mint,owner,prog=SPL)=>T.getAssociatedTokenAddressSync(mint,owner,true,prog);
  const giveStock=async(owner,amt)=>{const a=ata(stockK.publicKey,owner); if(await bal(a)<amt/2n) await send('test stock',[T.createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey,a,owner,stockK.publicKey,SPL),T.createMintToInstruction(stockK.publicKey,a,wallet.publicKey,amt,[],SPL)],[wallet])};
  const giveSol=async(owner,lamports)=>{ if(await conn.getBalance(owner,'confirmed')<lamports/2) await send('SOL',[SystemProgram.transfer({fromPubkey:wallet.publicKey,toPubkey:owner,lamports})],[wallet]) };

  log('The site\'s faucet and test USDC');
  await giveSol(faucet.publicKey,FAUCET_SOL); await giveStock(faucet.publicKey,FAUCET_STOCK);
  if(!(await account(usdcK.publicKey))) await send('test USDC mint',[SystemProgram.createAccount({fromPubkey:wallet.publicKey,newAccountPubkey:usdcK.publicKey,space:82,lamports:rents[82],programId:SPL}),T.createInitializeMint2Instruction(usdcK.publicKey,6,faucet.publicKey,null)],[wallet,usdcK]);

  const file=path.join(outDir,'config','devnet.json'), old=existsSync(file)?JSON.parse(readFileSync(file,'utf8')):null;
  const out={hook:hook.publicKey.toBase58(),rewards:rewards.publicKey.toBase58(),testStock:stockK.publicKey.toBase58(),testUsdc:usdcK.publicKey.toBase58(),
    lesson:lesson.publicKey.toBase58(),faucet:faucet.publicKey.toBase58(),terms:{rate:Number(RATE),bonus:Number(BONUS),maxBonus:Number(MAX_BONUS),level:Number(LEVEL),off:Number(OFF)},curveStock:Number(CURVE_STOCK),shops:{}};

  for(const [id,cfg] of Object.entries(SHOPS)){
    log(cfg.name); const shop=derive(`demo:shop:${id}`), window=BigInt(cfg.returnSeconds);
    await giveSol(shop.publicKey,SHOP_SOL); await giveStock(shop.publicKey,SHOP_STOCK);
    const g=Object.create(ShopGular.prototype);
    Object.assign(g,{w:{svm:{minimumBalanceForRentExemption:n=>rents[Number(n)]}},hookId:hook.publicKey,rewId:rewards.publicKey,shop,stock:stockK.publicKey,stockProg:SPL,usdc:usdcK.publicKey,lesson});
    g.layout({quote:CURVE_STOCK,cfgK:derive(`demo:config:${id}`),mintK:derive(`demo:coin:${id}`)}); shelf(g);
    g.shopStock=g.ata(shop.publicKey,SPL,g.stock); g.terms=pda(['shop',g.mint],g.rewId)[0]; g.till=g.ata(shop.publicKey,SPL,g.usdc);

    if(!(await account(g.cfgK.publicKey))) await send('curve',[await g.cfgIx()],[shop,g.cfgK]);
    if(!(await account(g.pot))) await send('safety pot',[g.potIx()],[shop]);
    if(!(await account(g.mint))){
      const pool=await dbc.methods.initializeVirtualPoolWithToken2022TransferHook({name:cfg.coinName,symbol:cfg.coinSymbol,uri:''}).accountsPartial({config:g.cfgK.publicKey,poolAuthority:pda(['pool_authority'],dbc.programId)[0],creator:shop.publicKey,baseMint:g.mint,quoteMint:g.stock,pool:g.pool,baseVault:g.bv,quoteVault:g.qv,transferHookProgram:g.hookId,payer:shop.publicKey,tokenQuoteProgram:SPL,tokenProgram:T22}).instruction();
      await send('coin and its rule',[pool,...g.initIxs()],[shop,g.mintK]) }   // one step, so nobody can set the rule first
    if(!(await account(g.terms))) await send('shop terms',[T.createAssociatedTokenAccountIdempotentInstruction(shop.publicKey,g.till,shop.publicKey,g.usdc),g.termsIx(RATE,BONUS,MAX_BONUS,BONUSES,window,LEVEL,OFF)],[shop]);

    const want=g.tableAddresses(); let tableKey=old?.shops?.[id]?.table&&old.rewards===out.rewards?new PublicKey(old.shops[id].table):null;
    const readTable=async()=>{const a=tableKey&&await account(tableKey); return a?new W.AddressLookupTableAccount({key:tableKey,state:W.AddressLookupTableAccount.deserialize(Buffer.from(a.data))}):null};
    let t=await readTable();
    for(let attempt=0;!t;attempt++){ const slot=await conn.getSlot('finalized'); const [ix,address]=AddressLookupTableProgram.createLookupTable({authority:shop.publicKey,payer:shop.publicKey,recentSlot:slot});
      tableKey=address;   // public nodes can disagree about which slots are recent, so ask again with a fresh one
      try{ await send('lookup table',[ix],[shop]) }catch(e){ if(attempt<5&&/recent slot|invalid instruction data/i.test(e.message)){await sleep(3000); continue} throw e }
      t=await must(readTable,'the lookup table exists') }
    for(let i=t.state.addresses.length;i<want.length;i+=20) await send('lookup table entries',[AddressLookupTableProgram.extendLookupTable({lookupTable:tableKey,authority:shop.publicKey,payer:shop.publicKey,addresses:want.slice(i,i+20)})],[shop]);
    await must(async()=>(await readTable())?.state.addresses.length===want.length,'the lookup table is full');

    out.shops[id]={shop:shop.publicKey.toBase58(),mint:g.mint.toBase58(),config:g.cfgK.publicKey.toBase58(),pool:g.pool.toBase58(),table:tableKey.toBase58(),returnSeconds:cfg.returnSeconds};
    if(write) writeFileSync(file,JSON.stringify({...old,...out,shops:{...old?.shops,...out.shops}},null,2)+'\n');
  }
  // the server's own keys: the shops, the lesson key and the faucet. None of these can change the programs
  const env={LESSON_KEY_SECRET:lesson,FAUCET_KEY_SECRET:faucet,...Object.fromEntries(Object.keys(SHOPS).map(id=>[`SHOP_${id.toUpperCase()}_SECRET`,derive(`demo:shop:${id}`)]))};
  const sessionSecret=createHash('sha256').update(wallet.secretKey.subarray(0,32)).update('gular-devnet:demo:session').digest('hex');
  if(write){ writeFileSync(path.join(outDir,'config','devnet.json'),JSON.stringify(out,null,2)+'\n');
    writeFileSync(path.join(outDir,'.env.local'),Object.entries(env).map(([k,v])=>`${k}=${bs58.encode(v.secretKey)}`).join('\n')+`\nSESSION_SECRET=${sessionSecret}\n`,{mode:0o600}) }
  return {config:out,env:{...Object.fromEntries(Object.entries(env).map(([k,v])=>[k,bs58.encode(v.secretKey)])),SESSION_SECRET:sessionSecret}};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  try{ const conn=new W.Connection(process.env.RPC_URL||'https://api.devnet.solana.com','confirmed');
    const before=Date.now(), keysDir=process.env.GULAR_KEYS||path.join(homedir(),'.config','gular-devnet');
    await setup({conn,keysDir}); console.log(`\nDone in ${Math.round((Date.now()-before)/1000)}s. Addresses are in app/config/devnet.json, the server's keys in app/.env.local.`) }
  catch(e){ console.error('\nStopped: '+e.message); process.exitCode=1 }
}
