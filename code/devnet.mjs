// Deploys Gular to Solana devnet, launches a coin and runs the seven proofs, with a link for each.
//   node devnet.mjs             devnet
//   node devnet.mjs --local     the same steps on the local simulator. Nothing leaves this machine
//   node devnet.mjs --new-coin  launch another coin and run the proofs on it (the programs are reused)
// Safe to run again: it picks up where it stopped.
// The only secret is the wallet file (default ~/.config/gular-devnet/wallet.json). Every other key is worked out
// from it, so keeping that one file keeps the programs' upgrade key and the lesson key. No key is ever printed.
import {createRequire} from 'module'; import {createHash} from 'crypto'; import {readFileSync,writeFileSync,existsSync,mkdirSync} from 'fs';
import {execFileSync} from 'child_process'; import {homedir} from 'os'; import path from 'path'; import {fileURLToPath} from 'url';
import {ShopGular,shelf,dbc,DBC,LOADER,W,T,SPL,SYS,T22,DIR,m,u64,pda} from './lib.mjs';
const require=createRequire(import.meta.url); const bs58=(x=>x.default||x)(require('bs58'));
const {Keypair,PublicKey,SystemProgram,TransactionInstruction,TransactionMessage,VersionedTransaction,ComputeBudgetProgram,AddressLookupTableProgram}=W;

export const DEVNET_GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const NEEDED=0.6; // SOL a first run needs in the wallet. A run that finds the programs already deployed needs far less
const D=1_000000n; // one test USDC, and also one whole test stock (both have 6 decimals)
// the demo shop. The stock is priced at $100 in this test, so 200 raw stock per $1 is a 2% reward
const RATE=200n, BONUS=500n, MAX_BONUS=50_000n /* $5 */, BONUSES=50n, LEVEL=10_000n /* $1 of stock held */, OFF=500n /* 5% */, RETURN_WINDOW=120n;
const CHUNK=900, HEADROOM=4096; // bytes per upload write, and spare room so a fixed program can be upgraded in place

export async function main({conn,keysDir,newCoin=false,buildDir=path.join(DIR,'build','devnet'),log=console.log}){
  const local=!!conn.local, sleep=ms=>local?Promise.resolve():new Promise(r=>setTimeout(r,ms));
  if(!local){ const g=await conn.getGenesisHash(); if(g!==DEVNET_GENESIS) throw Error('This RPC is not Solana devnet. Stopping. Genesis: '+g) }

  // ---- keys ----
  mkdirSync(keysDir,{recursive:true,mode:0o700}); const walletFile=path.join(keysDir,'wallet.json'), stateFile=path.join(keysDir,'state.json');
  if(!existsSync(walletFile)){ writeFileSync(walletFile,JSON.stringify([...Keypair.generate().secretKey]),{mode:0o600,flag:'wx'}); log('Made a new devnet wallet in '+walletFile) }
  const wallet=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(walletFile,'utf8'))));
  const derive=label=>Keypair.fromSeed(createHash('sha256').update(wallet.secretKey.subarray(0,32)).update('gular-devnet:'+label).digest());
  const hook=derive('program:hook'), rewards=derive('program:rewards'), lesson=derive('lesson'), shop=derive('shop'), stockK=derive('test-stock'), usdcK=derive('test-usdc');

  // ---- reading the chain ----
  const account=async k=>await conn.getAccountInfo(k,'confirmed'), bal=async k=>{const a=await account(k);return a?Buffer.from(a.data).readBigUInt64LE(64):0n};
  const rents={}; const rent=async n=>rents[n]??=await conn.getMinimumBalanceForRentExemption(n);
  const sol=async()=>(await conn.getBalance(wallet.publicKey,'confirmed'))/1e9, startSol=await sol();
  log(`Wallet ${wallet.publicKey.toBase58()}  ${startSol.toFixed(4)} SOL`);

  // ---- state: which steps are done, so a second run continues instead of repeating ----
  let state=existsSync(stateFile)?JSON.parse(readFileSync(stateFile,'utf8')):{};
  const save=()=>writeFileSync(stateFile,JSON.stringify(state,null,1),{mode:0o600});
  state.programs??={};
  if(!state.run||newCoin){ let n=(state.run||0)+1; while(await account(derive(`config:${n}`).publicKey))n++; state={programs:state.programs,run:n,done:{},pending:{}}; save() }
  if(startSol<(state.done.launch?0.05:(await account(rewards.publicKey))?0.15:NEEDED)){
    log(`\nThe wallet needs devnet SOL. Send at least ${NEEDED} SOL to ${wallet.publicKey.toBase58()}\n(https://faucet.solana.com, choose devnet), then run this again.`); return {funded:false,wallet:wallet.publicKey.toBase58()} }
  if(!(await account(DBC))?.executable) throw Error("Meteora's curve program is not on this cluster");

  // ---- sending ----
  const link=sig=>local?`local:${sig.slice(0,16)}`:`https://explorer.solana.com/tx/${sig}?cluster=devnet`;
  const settle=async(sig,lastValid,raw)=>{ for(let i=0;;i++){ const s=(await conn.getSignatureStatus(sig,{searchTransactionHistory:true})).value;
      if(s&&(s.confirmationStatus==='confirmed'||s.confirmationStatus==='finalized'))return s;
      if(!s&&await conn.getBlockHeight('confirmed')>lastValid)return null; // it can no longer land
      if(raw&&i%4===3)await conn.sendRawTransaction(raw,{skipPreflight:true}).catch(()=>{}); await sleep(1500) } };
  const build=async(ixs,signers,table,units)=>{ const {blockhash,lastValidBlockHeight}=await conn.getLatestBlockhash('confirmed');
    const tx=new VersionedTransaction(new TransactionMessage({payerKey:signers[0].publicKey,recentBlockhash:blockhash,instructions:[ComputeBudgetProgram.setComputeUnitLimit({units}),...ixs]}).compileToV0Message(table?[table]:[]));
    tx.sign(signers); return {tx,raw:tx.serialize(),sig:bs58.encode(tx.signatures[0]),lastValid:lastValidBlockHeight} };
  // a run that was cut off may have left transactions in the air. Find out what happened to them before looking at anything else
  for(const [name,p] of Object.entries(state.pending??{})){ const s=await settle(p.sig,p.lastValid); if(s&&!!s.err===p.fails)state.done[name]={sig:p.sig,err:s.err||null}; delete state.pending[name]; save() }
  // one named step = one transaction. fails: the step is meant to be refused by the program, and should still land on chain
  const send=async(name,ixs,signers,{table,units=400000,fails=false}={})=>{
    if(state.done[name])return state.done[name];
    const finish=(sig,s)=>{ if(!!s.err!==fails) throw Error(`step "${name}" ${s.err?'failed: '+JSON.stringify(s.err):'was expected to be refused and went through'}  ${link(sig)}`);
      state.done[name]={sig,err:s.err||null}; delete state.pending[name]; save(); return state.done[name] };
    for(let attempt=0;attempt<3;attempt++){ const t=await build(ixs,signers,table,units); state.pending[name]={sig:t.sig,lastValid:t.lastValid,fails}; save();
      try{ await conn.sendRawTransaction(t.raw,{skipPreflight:fails}) }catch(e){ if(!/Blockhash not found|429|address table/i.test(e.message)) throw Error(`step "${name}" was rejected: ${e.message}\n${(e.logs||[]).slice(-6).join('\n')}`); await sleep(2000); continue }
      const s=await settle(t.sig,t.lastValid,t.raw); if(s)return finish(t.sig,s) }
    throw Error(`step "${name}" did not land after 3 tries. Run the script again`) };
  const fire=async(ixs,signers,units=200000)=>{ const t=await build(ixs,signers,null,units); await conn.sendRawTransaction(t.raw,{skipPreflight:local?false:true}).catch(e=>{if(local)throw e}); return t };
  const once=async(name,f)=>{ state.checked??={}; if(!state.checked[name]){ await f(); state.checked[name]=true; save() } };
  // a public node can answer from a moment ago, so a check that fails gets a few more looks before it counts
  const must=async(cond,what)=>{for(let i=0;i<8;i++){const v=await cond(); if(v)return v; await sleep(1500)} throw Error('check failed: '+what)};

  // ---- build the two programs, with this wallet's lesson key inside ----
  execFileSync('bash',[path.join(DIR,'build.sh')],{env:{...process.env,LESSON_KEY:lesson.publicKey.toBase58(),OUT:buildDir},stdio:['ignore','ignore','inherit']});

  // ---- proof 1: both programs deploy ----
  const L=(tag,...rest)=>{const b=Buffer.alloc(4);b.writeUInt32LE(tag);return Buffer.concat([b,...rest])}, u32=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
  const RENT_SYSVAR=new PublicKey('SysvarRent111111111111111111111111111111111'), CLOCK_SYSVAR=new PublicKey('SysvarC1ock11111111111111111111111111111111');
  const writeBuffer=async(buf,code)=>{ const size=code.length+37;
    if(!await account(buf.publicKey)){ const t=await fire([SystemProgram.createAccount({fromPubkey:wallet.publicKey,newAccountPubkey:buf.publicKey,lamports:await rent(size),space:size,programId:LOADER}),
          new TransactionInstruction({programId:LOADER,keys:[m(buf.publicKey,1),m(wallet.publicKey)],data:L(0)})],[wallet,buf]); await must(()=>settle(t.sig,t.lastValid,t.raw),'the upload buffer was created') }
    for(let round=0;round<8;round++){ const have=Buffer.from((await must(()=>account(buf.publicKey),'the upload buffer is there')).data).subarray(37); const todo=[];
      for(let i=0;i<code.length;i+=CHUNK)if(!have.subarray(i,i+CHUNK).equals(code.subarray(i,i+CHUNK)))todo.push(i);
      if(!todo.length)return; const sent=[];
      for(const i of todo){ const d=code.subarray(i,i+CHUNK); sent.push(await fire([new TransactionInstruction({programId:LOADER,keys:[m(buf.publicKey,1),m(wallet.publicKey,0,1)],data:L(1,u32(i),u64(d.length),d)})],[wallet])); await sleep(300) }
      for(const t of sent)await settle(t.sig,t.lastValid) }
    throw Error('the upload did not complete. Run the script again') };
  const deploy=async(label,file,prog)=>{ const code=readFileSync(path.join(buildDir,file)), hash=createHash('sha256').update(code).digest('hex').slice(0,16), id=prog.publicKey, pd=pda([id],LOADER)[0];
    const onChain=await account(id);
    if(onChain){ const d=Buffer.from((await account(pd)).data), live=d.subarray(45);
      if(live.subarray(0,code.length).equals(code)&&live.subarray(code.length).every(x=>x===0)){ log(`  ${label}: already deployed at ${id.toBase58()}`)
        return state.programs[label]?.sig||state.done[`deploy:${label}:${hash}`]?.sig||(local?undefined:(await conn.getSignaturesForAddress(pd,{limit:20})).find(x=>!x.err)?.signature) }
      if(d[12]!==1)throw Error(`${label} is final and can't be changed`); if(code.length>live.length)throw Error(`the new ${label} is bigger than the room left for it`) }
    const buf=derive(`buffer:${label}:${hash}:${state.programs[label]?.n||0}`); log(`  ${label}: uploading ${code.length} bytes`); await writeBuffer(buf,code);
    const name=`deploy:${label}:${hash}`; delete state.done[name]; // the chain says this code is not live, so this step has to run
    const r=onChain
      ? await send(name,[new TransactionInstruction({programId:LOADER,keys:[m(pd,1),m(id,1),m(buf.publicKey,1),m(wallet.publicKey,1),m(RENT_SYSVAR),m(CLOCK_SYSVAR),m(wallet.publicKey,0,1)],data:L(3)})],[wallet],{units:1400000})
      : await send(name,[SystemProgram.createAccount({fromPubkey:wallet.publicKey,newAccountPubkey:id,lamports:await rent(36),space:36,programId:LOADER}),
          new TransactionInstruction({programId:LOADER,keys:[m(wallet.publicKey,1,1),m(pd,1),m(id,1),m(buf.publicKey,1),m(RENT_SYSVAR),m(CLOCK_SYSVAR),m(SYS),m(wallet.publicKey,0,1)],data:L(2,u64(code.length+HEADROOM))})],[wallet,prog],{units:1400000});
    state.programs[label]={sig:r.sig,n:(state.programs[label]?.n||0)+1}; save(); if(!local)await sleep(3000); return r.sig };
  log('\n1. Deploying both programs'); const sigHook=await deploy('hook','gular_hook.so',hook), sigRewards=await deploy('rewards','gular_rewards_pot.so',rewards);

  // ---- a test stock and test USDC, made once. Neither is a real asset ----
  const fund=async(name,who,lamports)=>{ if(await conn.getBalance(who,'confirmed')<lamports/2)await send(name,[SystemProgram.transfer({fromPubkey:wallet.publicKey,toPubkey:who,lamports})],[wallet]) };
  await fund('fund-shop',shop.publicKey,80_000_000);
  for(const [name,k] of [['test-stock',stockK],['test-usdc',usdcK]]) if(!await account(k.publicKey))
    await send(`mint:${name}`,[SystemProgram.createAccount({fromPubkey:wallet.publicKey,newAccountPubkey:k.publicKey,space:82,lamports:await rent(82),programId:SPL}),T.createInitializeMint2Instruction(k.publicKey,6,wallet.publicKey,null)],[wallet,k]);
  const give=(mint,owner,amt)=>{const a=T.getAssociatedTokenAddressSync(mint,owner,true,SPL); return [T.createAssociatedTokenAccountIdempotentInstruction(wallet.publicKey,a,owner,mint,SPL),T.createMintToInstruction(mint,a,wallet.publicKey,amt,[],SPL)]};

  // ---- the shop, built with the same code the tests use ----
  for(const n of [8,80,86,96,104,152,192])await rent(n);
  const g=Object.create(ShopGular.prototype);
  Object.assign(g,{w:{svm:{minimumBalanceForRentExemption:n=>rents[Number(n)]}},hookId:hook.publicKey,rewId:rewards.publicKey,shop,stock:stockK.publicKey,stockProg:SPL,usdc:usdcK.publicKey,lesson});
  g.layout({cfgK:derive(`config:${state.run}`),mintK:derive(`coin:${state.run}`)}); shelf(g); // 1.25x ramp, then the flat top that never fills
  g.shopStock=g.ata(shop.publicKey,SPL,g.stock); g.terms=pda(['shop',g.mint],g.rewId)[0]; g.till=g.ata(shop.publicKey,SPL,g.usdc);
  const terms=window=>g.termsIx(RATE,BONUS,MAX_BONUS,BONUSES,window,LEVEL,OFF);
  const record=async owner=>{const a=await account(g.rec(g.ata(owner))[0]); if(!a)return 0n; return Buffer.from(a.data).readBigUInt64LE(64)};

  // ---- proof 2: a coin launches with our rule and the curve that never fills ----
  log('\n2. Launching a coin');
  await send('shop-stock',give(g.stock,shop.publicKey,g.quote*2n),[wallet]);
  const cfg=await send('config',[await g.cfgIx()],[shop,g.cfgK]);
  await send('pot',[g.potIx()],[shop]);
  const launch=await send('launch',[await g.poolIx(),...g.initIxs()],[shop,g.mintK]); // pool and rule in one step, so nobody can set the rule first
  await send('terms',[T.createAssociatedTokenAccountIdempotentInstruction(shop.publicKey,g.till,shop.publicKey,g.usdc),terms(0n)],[shop]);
  await must(async()=>{const a=await account(g.mint); return a&&T.getTransferHook(T.unpackMint(g.mint,{...a,data:Buffer.from(a.data)},T22))?.programId.equals(g.hookId)},'the coin carries our rule');
  await must(async()=>{const a=await account(g.cfgK.publicKey); return a&&dbc.coder.accounts.decode('configWithTransferHook',Buffer.from(a.data)).config.curve.filter(p=>!p.liquidity.isZero()).length===2},'the curve has the ramp and the flat top');
  if(!state.done.table){ const slot=await conn.getSlot('finalized'); // the address is saved before sending, so a cut off run can't lose it
    const [ix,address]=AddressLookupTableProgram.createLookupTable({authority:shop.publicKey,payer:shop.publicKey,recentSlot:slot});
    state.table=address.toBase58(); save(); await send('table',[ix],[shop]) }
  const tableKey=new PublicKey(state.table), want=g.tableAddresses();
  const readTable=async()=>{const a=await account(tableKey); return a?new W.AddressLookupTableAccount({key:tableKey,state:W.AddressLookupTableAccount.deserialize(Buffer.from(a.data))}):null};
  for(let have=(await must(readTable,'the lookup table exists')).state.addresses.length, i=have;i<want.length;i+=20)
    await send(`table-fill:${i}`,[AddressLookupTableProgram.extendLookupTable({lookupTable:tableKey,authority:shop.publicKey,payer:shop.publicKey,addresses:want.slice(i,i+20)})],[shop]);
  const table=await must(async()=>{const t=await readTable(); return t?.state.addresses.length===want.length&&t},'the lookup table holds every address');
  while(await conn.getSlot('confirmed')<=Number(table.state.lastExtendedSlot)+1)await sleep(1000); // new entries work from the next slot

  // ---- proof 3: an outsider's buy is refused ----
  log('\n3. An outsider tries to buy the coin');
  const outsider=derive(`outsider:${state.run}`), oc=outsider.publicKey;
  await fund(`fund-outsider`,oc,20_000_000);
  await send('outsider-stock',give(g.stock,oc,10n*D),[wallet]);
  const buy=await send('outsider-buy',[g.mkAta(oc,oc),g.swapIx(oc,g.ata(oc,SPL,g.stock),g.ata(oc),D)],[outsider],{fails:true});
  if(buy.err?.InstructionError?.[1]?.Custom!==8005)throw Error(`expected our rule to refuse it (8005 BuyOutsideRewardsProgram), got ${JSON.stringify(buy.err)}  ${link(buy.sig)}`);
  await must(async()=>await bal(g.ata(oc))===0n,'the outsider holds no coin');

  // ---- proof 4: payment, lesson bonus and reward in one transaction, through a real lookup table ----
  log('\n4. A customer who finished a lesson buys for $20');
  const a=derive(`customer:${state.run}:a`), A=a.publicKey;
  await send('a-usdc',give(g.usdc,A,120n*D),[wallet]);
  const till0=async()=>await bal(g.till);
  if(!state.done.checkout){ state.tillBefore4=String(await till0()); save() }
  const checkout=await send('checkout',[g.mkAta(shop.publicKey,A),g.buyIx(A,20n*D)],[shop,a,lesson],{table});
  await once('p4',async()=>{ await must(async()=>await record(A)===4000n+10000n,'0.004 reward and 0.01 bonus were put in'); await must(async()=>await bal(g.till)-BigInt(state.tillBefore4)===20n*D,'the shop got $20'); await must(()=>account(g.marker(A)),'the bonus is marked used') });

  // ---- proof 5: a refund returns the money and the stock together ----
  log('\n5. A second customer buys from the returns counter, then is refunded');
  const id=1n, now=async()=>Buffer.from((await account(CLOCK_SYSVAR)).data).readBigInt64LE(32);
  const customerB=()=>derive(`customer:${state.run}:b:${state.returns??=0}`);
  // if an earlier run stopped after the purchase and the window has closed since, that sale can't be refunded any more. Start a new one
  { const n=state.returns??=0; if(state.done[`hold:${n}`]&&!state.done[`refund:${n}`]){ const w=await account(g.wait(customerB().publicKey,id)); if(w&&Buffer.from(w.data).readBigInt64LE(120)<await now()+30n){ state.returns=n+1; save() } } }
  const b=customerB(), B=b.publicKey, n=state.returns;
  await send(`b-usdc:${n}`,give(g.usdc,B,20n*D),[wallet]);
  await send('window-on',[terms(RETURN_WINDOW)],[shop]);
  if(!state.done[`hold:${n}`]){ state.stockBefore5=String(await bal(g.shopStock)); save() }
  const hold=await send(`hold:${n}`,[g.holdIx(B,20n*D,id,{window:RETURN_WINDOW})],[shop,b,lesson]);
  if(!state.done[`refund:${n}`]){ await must(()=>account(g.wait(B,id)),'the reward is waiting'); await must(async()=>await bal(g.ata(B,SPL,g.usdc))===0n,'the customer paid') }
  const refund=await send(`refund:${n}`,[g.refundIx(B,id,20n*D)],[shop]);
  await once('p5',async()=>{ await must(async()=>await bal(g.ata(B,SPL,g.usdc))===20n*D,'the $20 is back with the customer'); await must(async()=>!await account(g.wait(B,id)),'nothing is left waiting');
    await must(async()=>await bal(g.shopStock)===BigInt(state.stockBefore5),'all the set aside stock is back with the shop') });
  await send('window-off',[terms(0n)],[shop]);

  // ---- proof 6: a holder pays the lower price ----
  log('\n6. The first customer comes back and pays the holder price');
  if(!state.done['holder-checkout']){ state.tillBefore6=String(await till0()); save() }
  const holder=await send('holder-checkout',[g.buyIx(A,100n*D,{perk:true,bonus:false,most:95n*D})],[shop,a],{table});
  await once('p6',()=>must(async()=>await bal(g.till)-BigInt(state.tillBefore6)===95n*D,'a $100 item cost $95'));

  // ---- proof 7: swap back pays at least the stock put in ----
  log('\n7. The first customer swaps everything back');
  if(!state.done['swap-back']){ const coins=await bal(g.ata(A)); state.swap={put:String(await record(A)),pot:String(await bal(g.pot)),coins:String(coins)}; save() }
  const back=await send('swap-back',[T.createAssociatedTokenAccountIdempotentInstruction(shop.publicKey,g.stockAta(A),A,g.stock,SPL),g.backIx(A,BigInt(state.swap.coins))],[shop,a]);
  const put=BigInt(state.swap.put);
  const got=await must(async()=>{const x=await bal(g.stockAta(A)); return x>=put&&x},`the customer got back at least the ${put} raw stock put in`), topUp=BigInt(state.swap.pot)-await bal(g.pot);

  // ---- what to show ----
  const stock=x=>(Number(x)/1e6).toFixed(6);
  const proofs=[
    ['Both programs deploy',[['hook',sigHook],['rewards',sigRewards]]],
    ['A coin launches with our rule and the curve that never fills',[['curve',cfg.sig],['pool and rule',launch.sig]]],
    ["An outsider's buy is refused (8005, shown as a failed transaction)",[['refused buy',buy.sig]]],
    ['Payment, reward and lesson bonus go through together, with a lookup table',[['checkout',checkout.sig]]],
    ['A refund returns the money and the stock together',[['purchase',hold.sig],['refund',refund.sig]]],
    ['A holder pays $95 for a $100 item',[['checkout',holder.sig]]],
    [`Swap back paid ${stock(got)} test stock for ${stock(put)} put in (pot topped up ${stock(topUp)})`,[['swap back',back.sig]]]];
  const addresses={hook:g.hookId,rewards:g.rewId,lessonPublicKey:lesson.publicKey,shop:shop.publicKey,testStock:g.stock,testUsdc:g.usdc,coin:g.mint,pool:g.pool,config:g.cfgK.publicKey,lookupTable:tableKey};
  const lines=['# Gular on '+(local?'the local simulator (rehearsal, not devnet)':'Solana devnet'),'',...proofs.flatMap(([what,links],i)=>[`${i+1}. ${what}`,...links.map(([n,s])=>`   ${n}: ${s?link(s):'deployed earlier, see the program address'}`)]),'','Addresses',...Object.entries(addresses).map(([k,v])=>`   ${k}: ${v.toBase58()}`)];
  const spent=startSol-await sol(); log('\n'+lines.join('\n')+`\n\nThis run spent ${spent.toFixed(4)} SOL from the wallet.`);
  mkdirSync(path.join(DIR,'out'),{recursive:true}); writeFileSync(path.join(DIR,'out',local?'proofs-local.md':'proofs-devnet.md'),lines.join('\n')+'\n');
  return {funded:true,proofs,addresses,spent,topUp,state,g};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const local=process.argv.includes('--local'), newCoin=process.argv.includes('--new-coin');
  const unknown=process.argv.slice(2).filter(x=>!['--local','--new-coin'].includes(x)); if(unknown.length){console.error('unknown option: '+unknown.join(' '));process.exit(2)}
  try{
    let conn,keysDir=process.env.GULAR_KEYS||path.join(homedir(),'.config','gular-devnet'), buildDir;
    if(local){ const {localNet}=await import('./devnet-local.mjs'); ({conn,keysDir}=localNet()); buildDir=path.join(keysDir,'build') }
    else conn=new W.Connection(process.env.RPC_URL||'https://api.devnet.solana.com','confirmed');
    const r=await main({conn,keysDir,newCoin,buildDir}); if(!r.funded)process.exitCode=1;
    else if(!local)console.log(`\nKeep ${path.join(keysDir,'wallet.json')}. It is the only way to upgrade these programs or sign lessons.`);
  }catch(e){ console.error('\nStopped: '+e.message); process.exitCode=1 }
}
