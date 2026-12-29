// The site's whole main path on the local simulator, with the same server code the pages call.
//   node test/flow.mjs      (run `npm ci` in ../code and here first)
import assert from 'assert/strict';
import {VersionedTransaction,Keypair} from '@solana/web3.js';
import {gular} from '../lib/chain.mjs';
import {LAUNCH_SOL} from '../lib/launchpad.mjs';
const {main}=await import('../../code/devnet.mjs'), {localNet}=await import('../../code/devnet-local.mjs'), {setup,SHOPS}=await import('../../code/demo.mjs');
const {ShopGular,dbc,W,shelf}=await import('../../code/lib.mjs');
const {PublicKey}=await import('@solana/web3.js'), solanaKey=x=>new PublicKey(x.toString());
const quiet=()=>{};
let passed=0; const ok=(what)=>{passed++; console.log('ok  ',what)};

const {conn,keysDir}=localNet({sol:4});
await main({conn,keysDir,buildDir:keysDir+'/build',log:quiet});
const {config,env}=await setup({conn,keysDir,log:quiet,write:false,outDir:keysDir});
const G=gular(conn,config,env);
ok('every demo shop set up on the local copy');

const solana=Keypair.generate();                       // the visitor's guest wallet
const me=solana.publicKey.toBase58();
const sign=b64=>{const tx=VersionedTransaction.deserialize(Buffer.from(b64,'base64')); tx.sign([solana]); return Buffer.from(tx.serialize()).toString('base64')};
const shopView=async id=>(await G.state(me)).shops.find(s=>s.id===id);

// the app's instructions are byte for byte the ones the tests proved
{ const s=G.shopOf('charts'), c=solana.publicKey, b=G.shopOf('brim');
  const like=(shopCfg,id)=>{const g=Object.create(ShopGular.prototype); const k=x=>new W.PublicKey(x.toString());
    Object.assign(g,{w:{svm:{minimumBalanceForRentExemption:n=>({8:8,80:80,82:82,152:152,165:165})[Number(n)]}},hookId:k(config.hook),rewId:k(config.rewards),shop:{publicKey:k(shopCfg.shop)},stock:k(config.testStock),stockProg:W.PublicKey.default,usdc:k(config.testUsdc),lesson:{publicKey:k(config.lesson)}});
    g.stockProg=k('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'); g.cfgK={publicKey:k(shopCfg.config)}; g.mint=k(shopCfg.mint); g.pool=shopCfg.pool; g.bv=shopCfg.baseVault; g.qv=shopCfg.quoteVault;
    for(const n of ['rule','metas','gate','pot','shopStock','till','terms'])g[n]=k(shopCfg[n]); g.pool=k(shopCfg.pool); g.bv=k(shopCfg.baseVault); g.qv=k(shopCfg.quoteVault); g.window=BigInt(shopCfg.window); return g};
  const same=(a,b,what)=>{ assert.equal(a.programId.toBase58(),b.programId.toString(),what+' program');
    assert.deepEqual(a.keys.map(k=>[k.pubkey.toBase58(),!!k.isSigner,!!k.isWritable]),b.keys.map(k=>[k.pubkey.toString(),!!k.isSigner,!!k.isWritable]),what+' accounts'); assert.equal(a.data.toString('hex'),b.data.toString('hex'),what+' data') };
  const rent={8:8,80:80,82:82,152:152,165:165}, lesson=new solana.publicKey.constructor(config.lesson), wc=new W.PublicKey(me);
  for(const [perk,bonus] of [[false,false],[false,true],[true,false]]){
    same(G.ix.buyIx(s,c,20_000000n,{perk,bonus,rent,lesson}),like(s).buyIx(wc,20_000000n,{perk,bonus}),`checkout perk=${perk} bonus=${bonus}`);
    same(G.ix.holdIx(b,c,40_000000n,1,{perk,bonus,rent,lesson}),like(b).holdIx(wc,40_000000n,1n,{perk,bonus}),`held checkout perk=${perk} bonus=${bonus}`) }
  same(G.ix.claimIx(b,c,1,{sender:b.shop,rent}),like(b).claimIx(wc,1n,{sender:new W.PublicKey(b.shop.toBase58())}),'claim');
  same(G.ix.backIx(s,c,123n),like(s).backIx(wc,123n),'swap back');
  ok('10 instructions match the tested builders exactly') }

await G.fundGuest(me);
let st=await G.state(me); assert.equal(st.me.usdc,200); assert.equal(st.me.sol,0.012); assert.equal(st.me.stock,0.001);
await assert.rejects(G.fundGuest(me),/already has/); ok('guest wallet funded once');

const charts0=await shopView('charts');
assert.ok(Math.abs(charts0.price-1)<1e-9);
{ const a=conn.svm.getAccount(config.shops.charts.pool); const p=dbc.coder.accounts.decode('transferHookPool',Buffer.from(a.data)).poolState;
  assert.ok(Math.abs((Number(p.sqrtPrice.toString())/2**64)**2-charts0.price)<1e-12,'price offset'); }

const price=SHOPS.charts.item.price;
let co=await G.checkout({shopId:'charts',customer:me,price,lessonDone:true}); assert.equal(co.bonus,true); assert.equal(co.perk,false);
let r=await G.relay(sign(co.tx)); assert.equal(r.error,null);
let charts=await shopView('charts');
assert.ok(Math.abs(charts.mine.putIn-0.0105)<1e-9,'0.003 reward and 0.0075 bonus: '+charts.mine.putIn); assert.ok(charts.mine.coins>0.0104); assert.ok(charts.price>charts0.price);
assert.equal((await G.state(me)).me.usdc,185); ok(`bought with the lesson bonus: ${charts.mine.coins} coins, price ${charts0.price.toFixed(6)} to ${charts.price.toFixed(6)}`);

co=await G.checkout({shopId:'charts',customer:me,price,lessonDone:true}); assert.equal(co.bonus,false); assert.equal(co.perk,true); assert.equal(co.pays,14.25);
r=await G.relay(sign(co.tx)); assert.equal(r.error,null); assert.equal((await G.state(me)).me.usdc,170.75); ok('second purchase pays the holder price, $14.25');

co=await G.checkout({shopId:'brim',customer:me,price:SHOPS.brim.item.price,lessonDone:true}); assert.equal(co.bonus,false,'one bonus per wallet'); assert.equal(co.window,120); assert.equal(co.waitId,1);
r=await G.relay(sign(co.tx)); assert.equal(r.error,null);
st=await G.state(me); assert.equal(st.waiting.length,1); assert.equal(st.waiting[0].shop,'brim'); assert.equal((await shopView('brim')).mine.coins,0);
await assert.rejects(G.claim({shopId:'brim',customer:me,id:1}),/return window/); ok('the returns shop holds the coin, and it can\'t be collected early');
{ const clock=conn.svm.getClock(); clock.unixTimestamp+=121n; conn.svm.setClock(clock) }
r=await G.claim({shopId:'brim',customer:me,id:1}); assert.equal(r.error,null);
const brim=await shopView('brim'); assert.ok(brim.mine.coins>0); assert.ok(Math.abs(brim.mine.putIn-0.009)<1e-9); assert.equal((await G.state(me)).waiting.length,0); ok('after the window the server delivers the coin');

const before=(await G.state(me)).me.stock; charts=await shopView('charts');
const back=await G.swapBack({shopId:'charts',customer:me});
assert.ok(back.receive>=back.putIn-1e-9,`quote ${back.receive} below put in ${back.putIn}`);
r=await G.relay(sign(back.tx)); assert.equal(r.error,null);
st=await G.state(me); assert.ok(Math.abs(st.me.stock-before-back.receive)<2e-6,'got what was quoted'); assert.equal((await shopView('charts')).mine.coins,0); ok(`swapped back: ${back.receive} test stock for ${back.putIn} put in`);

const out=await G.outsider({shopId:'charts',customer:me});
r=await G.relay(sign(out.tx),{record:true}); assert.equal(r.error.code,8005); ok('a buy without a purchase is refused (8005)');

// ---- the launchpad ----
let coins=await G.board();
assert.deepEqual(coins.filter(c=>c.demo).map(c=>c.symbol).sort(),Object.values(SHOPS).map(s=>s.coinSymbol).sort()); assert.ok(coins.slice(0,Object.keys(SHOPS).length).every(c=>c.demo),'demo shops first');
for(const c of coins){ const a=c.demo&&await shopView(c.demo); if(a){ assert.equal(c.price,a.price); assert.equal(c.inCurve,a.stockInCurve); assert.equal(c.inPot,a.potStock); assert.equal(c.terms.rate,a.terms.rate) } }
ok(`the board reads ${coins.length} coins from the chain`);

const owner=Keypair.generate(), who=owner.publicKey.toBase58();
await assert.rejects(G.launch({owner:who,name:'Corner Cafe',symbol:'CAFE',reward:'3',window:'7d',off:'10',level:'5'}),/Press Try it/);
await G.fundGuest(who);
const made=await G.launch({owner:who,name:'Corner Cafe',symbol:'CAFE',reward:'3',window:'7d',off:'10',level:'5'});
assert.equal(made.txs.length,3);
{ // the launch is byte for byte what the tested builders make
  const txs=made.txs.map(t=>VersionedTransaction.deserialize(Buffer.from(t,'base64')));
  const cfgKey=txs[0].message.staticAccountKeys[1+txs[0].message.staticAccountKeys.slice(1,txs[0].message.header.numRequiredSignatures).findIndex(k=>k.toBase58()!==config.faucet)];
  const k=x=>new W.PublicKey(x.toString()), g=Object.create(ShopGular.prototype), R=n=>Number(conn.svm.minimumBalanceForRentExemption(BigInt(n)));
  Object.assign(g,{w:{svm:{minimumBalanceForRentExemption:n=>R(n)}},hookId:k(config.hook),rewId:k(config.rewards),shop:{publicKey:k(who)},stock:k(config.testStock),stockProg:k('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),usdc:k(config.testUsdc),lesson:{publicKey:k(config.lesson)}});
  g.layout({quote:BigInt(config.curveStock),cfgK:{publicKey:k(cfgKey)},mintK:{publicKey:k(made.mint)}}); shelf(g);
  g.terms=W.PublicKey.findProgramAddressSync([Buffer.from('shop'),g.mint.toBuffer()],g.rewId)[0]; g.till=g.ata(g.shop.publicKey,k('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'),g.usdc);
  const mine=(await G.launchSteps({shop:solanaKey(who),config:solanaKey(cfgKey),mint:solanaKey(made.mint),name:'Corner Cafe',symbol:'CAFE',terms:{rate:300,window:604800,off:1000,level:50000},rents:{86:R(86),96:R(96),152:R(152),192:R(192)}})).steps.flat();
  const [hookIx,gateIx]=g.initIxs(), theirs=[await g.cfgIx(),g.potIx(),hookIx,gateIx,g.termsIx(300n,0n,0n,0n,604800n,50000n,1000n)];
  const picked=[mine[0],mine[1],mine[3],mine[4],mine[6]];
  picked.forEach((a,i)=>{ const b=theirs[i]; assert.equal(a.programId.toBase58(),b.programId.toString());
    assert.deepEqual(a.keys.map(x=>[x.pubkey.toBase58(),!!x.isSigner,!!x.isWritable]),b.keys.map(x=>[x.pubkey.toString(),!!x.isSigner,!!x.isWritable]),`launch instruction ${i}`); assert.equal(a.data.toString('hex'),b.data.toString('hex'),`launch data ${i}`) });
  ok('the curve, safety pot, rule and terms match the tested builders exactly') }

const solBefore=(await G.state(who)).me.sol;
for(const t of made.txs){ const tx=VersionedTransaction.deserialize(Buffer.from(t,'base64')); tx.sign([owner]); const sent=await G.relay(Buffer.from(tx.serialize()).toString('base64')); assert.equal(sent.error,null) }
const after=(await G.state(who)).me.sol;
coins=await G.board(); const cafe=coins.find(c=>c.mint===made.mint);
assert.ok(cafe,'on the board'); assert.equal(cafe.name,'Corner Cafe'); assert.equal(cafe.symbol,'CAFE'); assert.equal(cafe.shop,who); assert.equal(cafe.demo,null); assert.equal(cafe.behind,0);
assert.deepEqual(cafe.terms,{rate:0.0003,window:604800,level:0.05,off:0.1}); ok(`launched and on the board. The wallet had ${solBefore} SOL, was topped up to ${LAUNCH_SOL/1e9} and kept ${after.toFixed(4)}`);
assert.ok(after>0.002,'the top up covers the launch with room to spare');

// a gate opened without our rule on the coin must not be listed
{ const fake=Keypair.generate(), rule=W.PublicKey.findProgramAddressSync([Buffer.from('rule'),new W.PublicKey(made.mint).toBuffer()],new W.PublicKey(config.hook))[0].toBase58();
  const real=conn.svm.getAccount(rule), data=Uint8Array.from(real.data); data.set(fake.publicKey.toBytes(),32);       // the rule points somewhere else
  conn.svm.setAccount({...real,data}); assert.ok(!(await G.board()).some(c=>c.mint===made.mint)); conn.svm.setAccount(real); ok('a coin whose rule does not match its curve is left off') }

// every shop on the page sells: a fresh visitor buys once at each
{ const v=Keypair.generate(), who=v.publicKey.toBase58(); await G.fundGuest(who);
  for(const [id,shop] of Object.entries(SHOPS)){
    const c=await G.checkout({shopId:id,customer:who,price:shop.item.price,lessonDone:false});
    const tx=VersionedTransaction.deserialize(Buffer.from(c.tx,'base64')); tx.sign([v]);
    const r=await G.relay(Buffer.from(tx.serialize()).toString('base64')); assert.equal(r.error,null,id+' sale');
    assert.equal(c.window,shop.returnSeconds,id+' return window') }
  ok(`a sale goes through at all ${Object.keys(SHOPS).length} shops`) }

console.log(`\n${passed} checks passed`);
