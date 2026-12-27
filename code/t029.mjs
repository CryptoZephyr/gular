import {World,Gular as Plain,PotGular,rec as rec0,W,T,T22,DBC,SPL,SYS,m,disc,u64,pda,LOADER} from './lib.mjs';
const {TransactionInstruction,Keypair,SystemProgram}=W; const POT=!!process.env.POT, Gular=POT?PotGular:Plain, rec=(s,...a)=>rec0(POT?'029 again, with the pot':s,...a);
const w=new World(); const g=await new Gular(w).setup(); const c1=w.user(),c2=w.user(),out=w.user();
g.reward(c1.publicKey,1000_000000n); g.reward(c2.publicKey,500_000000n);
w.mintTo(g.stock,g.stockAuth,out.publicKey,5000_000000n);
const oStock=g.stockAta(out.publicKey), oCoin=g.ata(out.publicKey); w.must([g.mkAta(out.publicKey,out.publicKey)],[out]);
// refuse(): the attack must fail for the RIGHT reason, and move nothing
const refuse=(what,ixs,s,re,table)=>{const v0=w.bal(g.bv),q0=w.bal(g.qv);const r=table?w.sendRaw(w.v0(ixs,s,table).serialize()):w.send(ixs,s);const same=w.bal(g.bv)===v0&&w.bal(g.qv)===q0; rec('029',what,!r.ok&&same&&re.test(r.err+r.logs.join('\n')),r.ok?'WENT THROUGH':'refused: '+r.err)};
// with the pot a reward is a checkout, so the customer signs too
const cust=(...cs)=>POT?cs:[];
const buy=(hm)=>g.swapIx(out.publicKey,oStock,oCoin,100_000000n,0n,0,hm);
refuse('outsider buys straight from the curve',[buy()],[out],/BuyOutside/);
refuse('outsider buys with the hook accounts left out',[buy([])],[out],/MissingRemainingAccount/);
const noHook=new TransactionInstruction({programId:DBC,keys:g.dbcMetas(out.publicKey,oStock,oCoin),data:Buffer.concat([disc('global:swap2'),u64(100_000000n),u64(0),Buffer.from([0])])});
refuse('outsider uses the ordinary swap2 door',[noHook],[out],/PoolTypeMismatch/);
refuse('outsider buys straight into an existing customer account',[g.swapIx(out.publicKey,oStock,g.ata(c1.publicKey),100_000000n)],[out],/BuyOutside/);
refuse('outsider tucks a buy right behind a real reward',[g.rewardIx(c1.publicKey,1_000000n),buy()],[g.shop,out,...cust(c1)],/BuyOutside/,POT?(g.ensureCheckout(),g.makeTable()):undefined); // a checkout plus a buy needs a lookup table to fit
refuse('outsider calls the rewards program as if they were the shop',[g.rewardIx(out.publicKey,100_000000n,{shop:out.publicKey,shopStock:oStock})],[out],/NotTheRegisteredShop/);
refuse('fake signer: the shop is named but never signed',[g.rewardIx(out.publicKey,100_000000n,{edit:k=>{k[1].isSigner=false;k[12].isSigner=false}})],[out],/NotTheRegisteredShop/);
refuse('reward program pointed at a fake curve program',[g.rewardIx(c1.publicKey,100_000000n,{dbcId:g.hookId})],[g.shop,...cust(c1)],/FakeCurveProgram/);
// attacker's own copy of the rewards program, with its own gate
const g2=await new Gular(w,{stock:g.stock,stockAuth:g.stockAuth}).setup();
const sw=(a,b)=>g.hookMetas().map(x=>x.pubkey.equals(a)?m(b):x);
refuse('fake gate from another rewards program',[g.swapIx(out.publicKey,oStock,oCoin,100_000000n,0n,0,sw(g.gate,g2.gate))],[out],/IncorrectAccount/);
refuse('fake rule account',[g.swapIx(out.publicKey,oStock,oCoin,100_000000n,0n,0,sw(g.rule,g2.rule))],[out],/IncorrectAccount/);
refuse('fake extra-account list',[g.swapIx(out.publicKey,oStock,oCoin,100_000000n,0n,0,sw(g.metas,g2.metas))],[out],/./);
refuse('rules rewritten: hook set up a second time',[g.initIxs()[0]],[g.shop,g.mintK],/already in use/);
refuse('shop replaced: rewards program set up a second time',[g.initIxs()[1]],[g.shop,g.mintK],/already in use/);
// customer to customer
const a1=g.ata(c1.publicKey), a2=g.ata(c2.publicKey);
const xfer=(auth,src,dst,hm)=>{const ix=T.createTransferCheckedInstruction(src,g.mint,dst,auth,10_000000n,6,[],T22); ix.keys.push(...hm);return ix};
const full=[m(g.rule),m(g.gate),m(g.hookId),m(g.metas)];
refuse('customer sends coin to another customer',[xfer(c1.publicKey,a1,a2,full)],[c1],/WalletToWallet/);
refuse('same, hook accounts left out',[xfer(c1.publicKey,a1,a2,[])],[c1],/./);
refuse('same, only the hook program passed',[xfer(c1.publicKey,a1,a2,[m(g.hookId)])],[c1],/HookAccountsMissing/);
refuse('same, old unchecked Transfer',[T.createTransferInstruction(a1,a2,c1.publicKey,10_000000n,[],T22)],[c1],/./);
w.must([T.createApproveInstruction(a1,out.publicKey,c1.publicKey,50_000000n,[],T22)],[c1]);
refuse('same, through an approved spender',[xfer(out.publicKey,a1,oCoin,full)],[out],/WalletToWallet/);
// reward with nothing paid in
refuse('reward of 0 stock',[g.rewardIx(c1.publicKey,0n)],[g.shop,...cust(c1)],/AmountIsZero/);
refuse('reward bigger than the stock the shop owns',[g.rewardIx(c1.publicKey,(g.quote/2n),{shopStock:(()=>{const k=Keypair.generate();w.must([SystemProgram.createAccount({fromPubkey:g.shop.publicKey,newAccountPubkey:k.publicKey,space:165,lamports:2039280,programId:SPL}),T.createInitializeAccount3Instruction(k.publicKey,g.stock,g.shop.publicKey)],[g.shop,k]);return k.publicKey})()})],[g.shop,...cust(c1)],/insufficient|0x1\b/);
refuse("reward paid from someone else's stock",[g.rewardIx(c1.publicKey,100_000000n,{shopStock:oStock})],[g.shop,...cust(c1)],/owner|0x4|NotYourAccount/);
// token ACCOUNT handed over instead of the token
const mk=async(G,owner)=>{const k=Keypair.generate();const len=165+1+4+1;w.must([SystemProgram.createAccount({fromPubkey:owner.publicKey,newAccountPubkey:k.publicKey,space:len,lamports:Number(w.svm.minimumBalanceForRentExemption(BigInt(len))),programId:T22}),T.createInitializeAccount3Instruction(k.publicKey,G.mint,owner.publicKey,T22)],[owner,k]);return k.publicKey};
const loose=await mk(g,c1); const toAcc=(G,acc)=>{if(POT)return G.rewardIx(c1.publicKey,100_000000n,{coin:acc});const ix=G.rewardIx(c1.publicKey,100_000000n);ix.keys[7].pubkey=acc;return ix};
refuse('reward into an account whose owner can be changed',[toAcc(g,loose)],[g.shop,...cust(c1)],/AccountOwnerCanChange/);
const gn=await new Gular(w,{hookFile:'gular_hook_nocheck.so'}).setup(); const loose2=await mk(gn,c1); w.must([toAcc(gn,loose2)],[gn.shop,...cust(c1)]);
const h=w.send([T.createSetAuthorityInstruction(loose2,c1.publicKey,T.AuthorityType.AccountOwner,out.publicKey,[],T22)],[c1]);
const s=h.ok&&w.send([T.createAssociatedTokenAccountIdempotentInstruction(out.publicKey,gn.stockAta(out.publicKey),out.publicKey,gn.stock),gn.swapIx(out.publicKey,loose2,gn.stockAta(out.publicKey),w.bal(loose2))],[out]);
rec('029','(control) without that check, the whole account can be sold on',h.ok&&s.ok?null:false,h.ok&&s.ok?'yes, new owner cashed out. The hook must check this, ours does':'no: '+(h.err||s.err));
// powers over the coin
const mint=T.unpackMint(g.mint,{data:Buffer.from(w.acc(g.mint).data),owner:T22},T22); const ha=T.getTransferHook(mint);
rec('029','nobody can mint more, freeze, or swap the hook',mint.mintAuthority===null&&mint.freezeAuthority===null&&!T.getPermanentDelegate(mint),`mint authority ${mint.mintAuthority}, freeze ${mint.freezeAuthority}, hook authority = Meteora's pool authority ${ha.authority.equals(pda(['pool_authority'],DBC)[0])}`);
for(const [n,c] of [['customer 1',c1],['customer 2',c2]]){const r=g.sell(c);rec('029',n+' can still sell everything after all attacks',r.ok&&w.bal(g.ata(c.publicKey))===0n,r.ok?'sold':r.err)}
const st=g.state(); rec('029','no stock went missing from the curve',w.bal(g.qv)===BigInt(st.quoteReserve.toString())+BigInt(st.protocolQuoteFee.toString())+BigInt(st.partnerQuoteFee.toString())+BigInt(st.creatorQuoteFee.toString()),`vault ${w.bal(g.qv)} raw = reserve + fees`);
