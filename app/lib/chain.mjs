// Everything the site's server does on Solana: read a shop and a customer, and build the transactions.
// The server builds every transaction itself and signs only its own part. The customer signs the rest in their browser.
import {Keypair,PublicKey,SystemProgram,TransactionInstruction,TransactionMessage,VersionedTransaction,ComputeBudgetProgram,AddressLookupTableAccount} from '@solana/web3.js';
import * as T from '@solana/spl-token';
import {createHash} from 'crypto';
import BN from 'bn.js';
import bs58 from 'bs58';

const DBC=new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');
const SPL=T.TOKEN_PROGRAM_ID, T22=T.TOKEN_2022_PROGRAM_ID, SYS=SystemProgram.programId;
const enc=s=>Buffer.from(s);
const pda=(seeds,program)=>PublicKey.findProgramAddressSync(seeds.map(s=>typeof s==='string'?enc(s):s instanceof PublicKey?s.toBuffer():s),program)[0];
const poolAuth=pda(['pool_authority'],DBC), evAuth=pda(['__event_authority'],DBC);
const m=(pubkey,w=0,s=0)=>({pubkey,isWritable:!!w,isSigner:!!s});
const u64=n=>{const b=Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b};
const data=(...ns)=>Buffer.concat(ns.map(u64));
const SWAP2=createHash('sha256').update('global:swap2_with_transfer_hook').digest().subarray(0,8);
const WAIT_SLOTS=8;           // rewards one customer can have waiting at once
export const UNIT=1_000000;   // test stock, test USDC and the coins all have 6 decimals

export const PROGRAM_ERRORS={8005:'Nobody can buy this coin. It only comes with a purchase.',8003:"This coin can't be sent to another wallet.",
  7032:'This wallet has already had its first purchase bonus.',7033:'The shop has no bonuses left.',7038:"The bonus is for a first purchase only.",
  7040:'This shop takes returns, so the coin has to wait.',7046:'The return window is still open.',7052:"You don't hold enough stock for the lower price.",
  7020:"The safety pot can't cover this, so nothing happened.",7018:'This shop has given out as much as its curve can take.',7023:'That stock is owed to customers.'};

// cfg is config/devnet.json, keys holds the server's secrets (base58). Either can be empty for read only use
export function gular(conn,cfg,keys={}){
  const key=name=>{ if(!keys[name])throw Error(`The server is missing ${name}`); return Keypair.fromSecretKey(bs58.decode(keys[name])) };
  const rewards=new PublicKey(cfg.rewards), hook=new PublicKey(cfg.hook), stock=new PublicKey(cfg.testStock), usdc=new PublicKey(cfg.testUsdc);
  const ata=(mint,owner,program=SPL)=>T.getAssociatedTokenAddressSync(mint,owner,true,program);

  const shopOf=id=>{ const s=cfg.shops[id]; if(!s)throw Error('No such shop'); const shop=new PublicKey(s.shop), mint=new PublicKey(s.mint), pool=new PublicKey(s.pool);
    const gate=pda(['gate',mint],rewards);
    return {id,shop,mint,pool,gate,window:BigInt(s.returnSeconds),table:new PublicKey(s.table),config:new PublicKey(s.config),
      terms:pda(['shop',mint],rewards), rule:pda(['rule',mint],hook), metas:pda(['extra-account-metas',mint],hook),
      baseVault:pda(['token_vault',mint,pool],DBC), quoteVault:pda(['token_vault',stock,pool],DBC),
      pot:ata(stock,gate), shopStock:ata(stock,shop), till:ata(usdc,shop)} };
  const coinAta=(s,owner)=>ata(s.mint,owner,T22);
  const record=(s,owner)=>pda(['cust',coinAta(s,owner)],rewards);
  const marker=owner=>pda(['used',owner],rewards);
  const waiting=(owner,id)=>pda(['pend',owner,u64(id)],rewards);

  // ---- instructions. The account order is the program's (code/programs/rewards_pot.c) ----
  const mkCoinAta=(s,payer,owner)=>T.createAssociatedTokenAccountIdempotentInstruction(payer,coinAta(s,owner),owner,s.mint,T22);
  const mkStockAta=(payer,owner)=>T.createAssociatedTokenAccountIdempotentInstruction(payer,ata(stock,owner),owner,stock,SPL);
  const hookMetas=s=>[m(s.rule),m(s.gate),m(hook),m(s.metas)];
  const dbcMetas=(s,user,from,to)=>[m(poolAuth),m(s.config),m(s.pool,1),m(from,1),m(to,1),m(s.baseVault,1),m(s.quoteVault,1),m(s.mint,1),m(stock),m(user,0,1),m(T22),m(SPL),m(DBC),m(evAuth),m(DBC)];
  const ix=(keys,d,programId=rewards)=>new TransactionInstruction({programId,keys,data:d});

  // checkout at a shop with no returns: payment, coin and (first time) lesson bonus in one instruction
  const buyIx=(s,c,price,{perk=false,bonus=false,most=price,rent,lesson})=>{
    const rec=record(s,c);
    const k=[m(s.gate,1),m(s.shop,1,1),m(DBC),...dbcMetas(s,s.shop,s.shopStock,coinAta(s,c)),...hookMetas(s),m(s.pot,1),m(rec,1),m(SYS),
      m(s.terms,1),m(c,0,1),m(ata(usdc,c),1),m(s.till,1),m(usdc),m(SPL)];
    if(bonus)k.push(m(lesson,0,1),m(marker(c),1));
    return ix(k,data(5,price,0,0,1n<<62n,rent[80],0,rent[8],perk?1:0,most)) };

  // checkout at a shop that takes returns: the customer pays, the reward stock is set aside until the window ends
  const holdIx=(s,c,price,id,{perk=false,bonus=false,most=price,rent,lesson})=>{
    const k=[m(s.gate,1),m(s.shop,1,1),m(s.terms,1),m(waiting(c,id),1),m(c,0,1),m(ata(usdc,c),1),m(s.till,1),m(usdc),m(SPL),m(s.shopStock,1),m(s.pot,1),m(stock),m(SPL),m(SYS),m(s.pool)];
    if(bonus)k.push(m(lesson,0,1),m(marker(c),1));
    if(perk)k.push(m(record(s,c),1),m(coinAta(s,c)));
    return ix(k,data(7,price,0,s.window,id,rent[152],rent[8],perk?1:0,most)) };

  // after the window: anyone can deliver the coin. Here the shop's server does, so the customer has nothing to sign
  const claimIx=(s,c,id,{sender,rent})=>{
    const k=[m(s.gate,1),m(sender,1,1),m(DBC),...dbcMetas(s,s.gate,s.pot,coinAta(s,c)),...hookMetas(s),m(s.pot,1),m(record(s,c),1),m(SYS),m(waiting(c,id),1),m(s.shop,1)];
    k[12].isSigner=false;     // the program signs for itself here
    return ix(k,data(9,0,0,0,0,rent[80],0)) };

  // swap coins back for stock through Gular, so the safety pot tops up to at least the stock put in
  const backIx=(s,user,coins)=>ix([m(s.gate,1),m(user,1,1),m(DBC),...dbcMetas(s,user,coinAta(s,user),ata(stock,user)),...hookMetas(s),m(s.pot,1),m(record(s,user),1)],data(2,coins,0,0));

  // a plain buy straight on Meteora, the thing our rule refuses
  const outsiderIx=(s,user,stockIn)=>ix([...dbcMetas(s,user,ata(stock,user),coinAta(s,user)),...hookMetas(s)],
    Buffer.concat([SWAP2,u64(stockIn),u64(0),Buffer.from([0,1,0,0,0,0,4])]),DBC);

  // ---- reading ----
  let rents; const rent=async()=>rents??=Object.fromEntries(await Promise.all([8,80,82,152,165].map(async n=>[n,await conn.getMinimumBalanceForRentExemption(n)])));
  const tokens=a=>a?Buffer.from(a.data).readBigUInt64LE(64):0n;
  const read=(a,off)=>Buffer.from(a.data).readBigUInt64LE(off);
  // the pool account: sqrt price (stock per coin, Q64) and the stock the curve holds
  const poolState=a=>{ const d=Buffer.from(a.data); const sqrt=(d.readBigUInt64LE(288)<<64n)|d.readBigUInt64LE(280); return {price:(Number(sqrt)/2**64)**2,held:read(a,240)} };

  async function state(owner,{stockDollars=100}={}){
    const ids=Object.keys(cfg.shops), shops=ids.map(shopOf), c=owner?new PublicKey(owner):null;
    const list=[]; const want=k=>list.push(k)-1;
    const idx=shops.map(s=>({pool:want(s.pool),terms:want(s.terms),gate:want(s.gate),pot:want(s.pot),
      ...(c?{coin:want(coinAta(s,c)),rec:want(record(s,c))}:{})}));
    const me=c?{sol:want(c),usdc:want(ata(usdc,c)),stock:want(ata(stock,c)),marker:want(marker(c)),wait:Array.from({length:WAIT_SLOTS},(_,i)=>want(waiting(c,i+1)))}:null;
    const got=await conn.getMultipleAccountsInfo(list,'confirmed');
    const at=i=>got[i];
    const pending=me?me.wait.map((i,n)=>({id:n+1,a:at(i)})).filter(x=>x.a).map(({id,a})=>({id,shop:ids.find((_,j)=>shops[j].mint.toBuffer().equals(Buffer.from(a.data).subarray(32,64))),
      paid:Number(read(a,96))/UNIT,stock:Number(read(a,104))/UNIT,readyAt:Number(read(a,120))})):[];
    return {
      me:c?{address:c.toBase58(),sol:(at(me.sol)?.lamports||0)/1e9,usdc:Number(tokens(at(me.usdc)))/UNIT,stock:Number(tokens(at(me.stock)))/UNIT,bonusUsed:!!at(me.marker),hasUsdcAccount:!!at(me.usdc)}:null,
      waiting:pending,
      shops:shops.map((s,n)=>{ const i=idx[n], p=poolState(at(i.pool)), t=at(i.terms);
        const terms={rate:Number(read(t,96))/UNIT,bonusRate:Number(read(t,104))/UNIT,maxBonus:Number(read(t,112))/UNIT,bonusesLeft:Number(read(t,120)),window:Number(read(t,128)),level:Number(read(t,136))/UNIT,off:Number(read(t,144))/10000};
        const out={id:s.id,mint:s.mint.toBase58(),pool:s.pool.toBase58(),price:p.price,stockInCurve:Number(p.held)/UNIT,potStock:Number(tokens(at(i.pot)))/UNIT,terms,stockDollars};
        if(c){ const coins=tokens(at(i.coin)), rec=at(i.rec); let putIn=0n;
          if(rec){ const b=read(rec,64), tc=read(rec,72); putIn=coins>=tc?b:tc?(b*coins+tc-1n)/tc:0n }   // the program shrinks the record the same way if coins left elsewhere
          out.mine={coins:Number(coins)/UNIT,coinsRaw:String(coins),putIn:Number(putIn)/UNIT,bought:!!rec,
            perk:terms.off>0&&terms.level>0&&!!rec&&Number(putIn)/UNIT>=terms.level} }
        return out }) };
  }

  // ---- building transactions ----
  async function tableOf(s){ const a=await conn.getAccountInfo(s.table,'confirmed'); if(!a)throw Error('The shop is not set up');
    return new AddressLookupTableAccount({key:s.table,state:AddressLookupTableAccount.deserialize(Buffer.from(a.data))}) }
  async function build(instructions,payer,signers,table,units=400000){
    const {blockhash,lastValidBlockHeight}=await conn.getLatestBlockhash('confirmed');
    const tx=new VersionedTransaction(new TransactionMessage({payerKey:payer,recentBlockhash:blockhash,instructions:[ComputeBudgetProgram.setComputeUnitLimit({units}),...instructions]}).compileToV0Message(table?[table]:[]));
    if(signers.length)tx.sign(signers);
    return {tx,lastValidBlockHeight};
  }
  const b64=tx=>Buffer.from(tx.serialize()).toString('base64');

  // lessonDone says the server saw this wallet pass the lesson. Whether that earns a bonus or a lower price is read from the chain
  async function checkout({shopId,customer,price,lessonDone=false}){
    const s=shopOf(shopId), c=new PublicKey(customer), cents=BigInt(Math.round(price*100))*BigInt(UNIT/100);
    const now=await state(customer), view=now.shops.find(x=>x.id===shopId), shop=key(`SHOP_${shopId.toUpperCase()}_SECRET`);
    if(now.me.usdc<price*(view.mine.perk?1-view.terms.off:1))throw Error('Not enough test USDC in this wallet');
    const firstHere=!view.mine.bought&&!now.waiting.some(w=>w.shop===shopId);
    const bonus=lessonDone&&firstHere&&!now.me.bonusUsed&&view.terms.bonusesLeft>0;
    const perk=!bonus&&view.mine.perk;
    const most=perk?cents-cents*BigInt(Math.round(view.terms.off*10000))/10000n:cents;
    const lesson=bonus?key('LESSON_KEY_SECRET'):null, o={perk,bonus,most,rent:await rent(),lesson:lesson?.publicKey};
    let instructions, waitId=null;
    if(view.terms.window){ const used=new Set(now.waiting.map(w=>w.id)); waitId=Array.from({length:WAIT_SLOTS},(_,i)=>i+1).find(i=>!used.has(i));
      if(!waitId)throw Error('You have 8 coins still waiting. Collect one first.');
      instructions=[holdIx(s,c,cents,waitId,o)] }
    else instructions=[mkCoinAta(s,shop.publicKey,c),buyIx(s,c,cents,o)];
    const built=await build(instructions,shop.publicKey,lesson?[shop,lesson]:[shop],await tableOf(s));
    return {tx:b64(built.tx),lastValidBlockHeight:built.lastValidBlockHeight,pays:Number(most)/UNIT,bonus,perk,waitId,window:view.terms.window};
  }

  async function claim({shopId,customer,id}){
    const s=shopOf(shopId), c=new PublicKey(customer), shop=key(`SHOP_${shopId.toUpperCase()}_SECRET`);
    const built=await build([mkCoinAta(s,shop.publicKey,c),claimIx(s,c,id,{sender:shop.publicKey,rent:await rent()})],shop.publicKey,[shop],await tableOf(s));
    return submit(built.tx,built.lastValidBlockHeight);
  }

  // the whole balance of one coin goes back. The server also asks the chain what the customer would receive right now
  async function swapBack({shopId,customer}){
    const s=shopOf(shopId), c=new PublicKey(customer), view=(await state(customer)).shops.find(x=>x.id===shopId);
    if(view.mine.coinsRaw==='0')throw Error('There is nothing to swap back here');
    const built=await build([mkStockAta(c,c),backIx(s,c,BigInt(view.mine.coinsRaw))],c,[],await tableOf(s));
    const mine=ata(stock,c), before=tokens(await conn.getAccountInfo(mine,'confirmed'));
    const sim=await conn.simulateTransaction(built.tx,{sigVerify:false,commitment:'confirmed',accounts:{encoding:'base64',addresses:[mine.toBase58()]}});
    if(sim.value.err)throw Error(explain(sim.value.logs)||'This swap would fail right now');
    const after=Buffer.from(sim.value.accounts[0].data[0],'base64').readBigUInt64LE(64);
    return {tx:b64(built.tx),lastValidBlockHeight:built.lastValidBlockHeight,receive:Number(after-before)/UNIT,putIn:view.mine.putIn,coins:view.mine.coins};
  }

  // try to buy the coin without buying anything. It is meant to fail on chain, so people can see the refusal
  async function outsider({shopId,customer}){
    const s=shopOf(shopId), c=new PublicKey(customer);
    if(!tokens(await conn.getAccountInfo(ata(stock,c),'confirmed')))throw Error('This wallet has no test stock to try with');
    const built=await build([mkCoinAta(s,c,c),outsiderIx(s,c,1000n)],c,[],await tableOf(s));
    return {tx:b64(built.tx),lastValidBlockHeight:built.lastValidBlockHeight};
  }

  // a new guest gets a little devnet SOL, test USDC and a pinch of test stock for trying to buy the coin
  const GUEST={sol:12_000_000,usdc:200n*BigInt(UNIT),stock:1000n};
  async function fundGuest(customer){
    const faucet=key('FAUCET_KEY_SECRET'), c=new PublicKey(customer);
    const [u,have]=await conn.getMultipleAccountsInfo([ata(usdc,c),faucet.publicKey],'confirmed');
    if(u)throw Error('This wallet already has its test money');
    if((have?.lamports||0)<GUEST.sol+10_000_000)throw Error('The guest fund is empty for now. It is test money, so tell us and we will refill it.');
    const built=await build([SystemProgram.transfer({fromPubkey:faucet.publicKey,toPubkey:c,lamports:GUEST.sol}),
      T.createAssociatedTokenAccountIdempotentInstruction(faucet.publicKey,ata(usdc,c),c,usdc,SPL),T.createMintToInstruction(usdc,ata(usdc,c),faucet.publicKey,GUEST.usdc,[],SPL),
      mkStockAta(faucet.publicKey,c),T.createTransferCheckedInstruction(ata(stock,faucet.publicKey),stock,ata(stock,c),faucet.publicKey,GUEST.stock,6,[],SPL)],faucet.publicKey,[faucet]);
    return submit(built.tx,built.lastValidBlockHeight);
  }

  // ---- sending ----
  function explain(logs=[]){ const hit=logs.join('\n').match(/custom program error: 0x([0-9a-f]+)/); const n=hit&&parseInt(hit[1],16); return PROGRAM_ERRORS[n]||(n?`The program refused this (${n})`:null) }
  // sends a signed transaction and waits for the answer. record: put it on chain even if it will fail, so there is a link to show
  async function submit(tx,lastValidBlockHeight,{record:keep=false}={}){
    const raw=tx.serialize(), sig=bs58.encode(tx.signatures[0]);
    try{ await conn.sendRawTransaction(raw,{skipPreflight:keep}) }catch(e){ throw Error(explain(e.logs)||(/Blockhash/i.test(e.message)?'That took too long. Try again.':'The network did not take it. Try again.')) }
    for(let i=0;i<40;i++){ const s=(await conn.getSignatureStatus(sig)).value;
      if(s&&(s.confirmationStatus==='confirmed'||s.confirmationStatus==='finalized')) return {signature:sig,error:s.err?{code:s.err.InstructionError?.[1]?.Custom??null,message:PROGRAM_ERRORS[s.err.InstructionError?.[1]?.Custom]||'The program refused it'}:null};
      if(!s&&lastValidBlockHeight&&await conn.getBlockHeight('confirmed')>lastValidBlockHeight)break;
      if(i%4===3)await conn.sendRawTransaction(raw,{skipPreflight:true}).catch(()=>{});
      await new Promise(r=>setTimeout(r,conn.local?0:1000)) }
    throw Error('No answer from the network yet. Check My coins before trying again.');
  }
  // only transactions that touch Meteora's curve or our program are passed on
  async function relay(base64,opts){ const tx=VersionedTransaction.deserialize(Buffer.from(base64,'base64'));
    const statics=tx.message.staticAccountKeys, used=tx.message.compiledInstructions.map(i=>statics[i.programIdIndex]);
    if(!used.some(k=>k.equals(rewards)||k.equals(DBC)))throw Error('Not a Gular transaction');
    return submit(tx,opts?.lastValidBlockHeight,opts) }

  return {state,checkout,claim,swapBack,outsider,fundGuest,relay,submit,shopOf,ix:{buyIx,holdIx,claimIx,backIx,outsiderIx},rent};
}
