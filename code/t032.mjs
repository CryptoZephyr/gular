import {World,Gular,rec,W,m,LOADER,DIR,T22} from './lib.mjs'; import {readFileSync} from 'fs';
const {TransactionInstruction,Keypair,PublicKey,SYSVAR_RENT_PUBKEY,SYSVAR_CLOCK_PUBKEY}=W;
const w=new World(); const tag=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b};
const slot=()=>{w.svm.warpToSlot(w.svm.getClock().slot+5n)};
const buffer=(auth)=>{const code=readFileSync(DIR+'/build/evil_hook.so');const h=Buffer.alloc(37);h.writeUInt32LE(1,0);h[4]=1;auth.toBuffer().copy(h,5);const d=Buffer.concat([h,code]);const k=Keypair.generate().publicKey;
  w.svm.setAccount({address:k.toBase58(),data:d,executable:false,lamports:w.svm.minimumBalanceForRentExemption(BigInt(d.length)+5000n),programAddress:LOADER.toBase58(),space:BigInt(d.length)});return k};
const upgrade=(id,pd,a)=>new TransactionInstruction({programId:LOADER,keys:[m(pd,1),m(id,1),m(buffer(a),1),m(a,1),m(SYSVAR_RENT_PUBKEY),m(SYSVAR_CLOCK_PUBKEY),m(a,0,1)],data:tag(3)});
const close=(id,pd,a)=>new TransactionInstruction({programId:LOADER,keys:[m(pd,1),m(a,1),m(a,0,1),m(id,1)],data:tag(5)});
const final=(pd,a)=>new TransactionInstruction({programId:LOADER,keys:[m(pd,1),m(a,0,1)],data:tag(4)});
const mkShop=async()=>{const g=await new Gular(w).setup();const cs=[w.user(),w.user()];for(const c of cs)g.reward(c.publicKey,500_000000n);return [g,...cs]};
slot();
{ // controls: this is what an open upgrade key can do
  const [g,c]=await mkShop(); slot(); const r=w.send([upgrade(g.hookId,g.hookPd,g.deployer.publicKey)],[g.deployer]); slot(); const s=g.sell(c);
  rec('032','(control) hook NOT final: owner swaps in a bad hook',r.ok&&!s.ok?null:false,`upgrade ${r.ok?'accepted':r.err}; customer sale then ${s.ok?'still works':'BLOCKED: '+s.err}`);
  const [g2,c2]=await mkShop(); slot(); const r2=w.send([close(g2.hookId,g2.hookPd,g2.deployer.publicKey)],[g2.deployer]); slot(); w.svm.setAccount({...w.svm.getAccount(g2.hookId.toBase58())}); /* the simulator can keep running its cached copy of a closed program, so make it load the program again */ const s2=g2.sell(c2);
  rec('032','(control) hook NOT final: owner closes the hook',r2.ok&&!s2.ok?null:false,`close ${r2.ok?'accepted':r2.err}; customer sale then ${s2.ok?'still works':'BLOCKED: '+s2.err}`); }
const [g,c1,c2]=await mkShop(); slot();
for(const [n,id,pd] of [['hook',g.hookId,g.hookPd],['rewards program',g.rewId,g.rewPd]]){
  const r=w.send([final(pd,g.deployer.publicKey)],[g.deployer]); const d=Buffer.from(w.acc(pd).data); rec('032',`${n}: upgrade key thrown away`,r.ok&&d[12]===0,r.ok?'done, on-chain authority is now empty':r.err); slot();
  const u=w.send([upgrade(id,pd,g.deployer.publicKey)],[g.deployer]); rec('032',`${n}: upgrade after that`,!u.ok,u.ok?'WENT THROUGH':'refused: '+(u.logs.find(l=>/Program log|not upgradeable|immutable|authority/i.test(l)&&!/invoke/.test(l))||'')+' '+u.err);
  const x=w.send([close(id,pd,g.deployer.publicKey)],[g.deployer]); rec('032',`${n}: close after that`,!x.ok,x.ok?'WENT THROUGH':'refused: '+(x.logs.find(l=>/immutable|authority|not/i.test(l))||'')+' '+x.err);
  const back=w.send([new TransactionInstruction({programId:LOADER,keys:[m(pd,1),m(g.deployer.publicKey,0,1),m(g.deployer.publicKey)],data:tag(4)})],[g.deployer]); rec('032',`${n}: taking the key back`,!back.ok,back.ok?'WENT THROUGH':'refused: '+back.err); }
slot(); const s=g.sell(c1); rec('032','customer sale after both are final',s.ok,s.ok?`works, ${s.cu} CU`:s.err);
g.reward(c2.publicKey,100_000000n); rec('032','shop reward after both are final',true,'works');
