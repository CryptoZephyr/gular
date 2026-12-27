import {World,Gular,rec,pct} from './lib.mjs';
// Honest shop, curve 99.9% full, then everyone sells. Worst order: the person who joined last (top price) leaves last.
const N=100;
for(const k of [1.25,2]){ const w=new World(); const g=await new Gular(w,{k}).setup(); const cap=g.quote*10000n/9975n*999n/1000n, amt=cap/BigInt(N); const cs=[];
  for(let i=0;i<N;i++){const c=w.user(); g.reward(c.publicKey,amt); cs.push(c)}
  let got=0n,last,min=1e9,stuck=0,err; for(const c of cs){const r=g.sell(c); if(!r.ok){stuck++;err=r.err} const b=w.bal(g.stockAta(c.publicKey)); got+=b; last=Number(b)/Number(amt)*100; min=Math.min(min,last)}
  const need=k==1.25?75:0; rec('031',`${k}x, ${N} customers all leave, worst order`,k==1.25?last>=need&&!stuck:null,`last one out gets ${last.toFixed(1)}% (model ${k==1.25?80:50}%), group gets ${pct(got,amt*BigInt(N))}, stuck sales ${stuck}${err?' '+err:''}`);
  const st=g.state(); rec('031',`${k}x, curve empties cleanly`,w.bal(g.qv)<2n*BigInt(N)+BigInt(st.protocolQuoteFee.toString())+BigInt(st.partnerQuoteFee.toString())+BigInt(st.creatorQuoteFee.toString()),`price back at start: ${BigInt(st.sqrtPrice.toString())-g.s0<g.s0/1000000n}, unfilled reserve ${st.quoteReserve} raw`); }
// random orders, uneven sizes, tiny holders, partial sales
let stuck=0,sales=0,low=1e9; let seed=7; const rnd=()=>(seed=(seed*1103515245+12345)%2147483648)/2147483648;
for(let t=0;t<8;t++){ const w=new World(); const g=await new Gular(w).setup(); const cs=[]; let left=g.quote*998n/1000n; for(let i=0;i<40&&left>0n;i++){let a=i%5==0?BigInt(1+Math.floor(rnd()*50)):BigInt(Math.floor(rnd()*Number(g.quote)/20)); if(a>left)a=left; if(a<1n)break; const c=w.user(); const r=w.send([g.mkAta(g.shop.publicKey,c.publicKey),g.rewardIx(c.publicKey,a)],[g.shop]); if(!r.ok)continue; left-=a; cs.push([c,a])}
  cs.sort(()=>rnd()-.5); for(const [c,a] of cs){const h=w.bal(g.ata(c.publicKey)); if(h===0n)continue; const parts=rnd()<.3&&h>10n?[h/2n,h-h/2n]:[h]; for(const p of parts){sales++; const r=g.sell(c,p); if(!r.ok){stuck++; if(h>100n)console.log('STUCK',h,r.err); else globalThis.dust=r.err}} const b=w.bal(g.stockAta(c.publicKey)); if(a>1000000n)low=Math.min(low,Number(b)/Number(a)*100)} }
rec('031','1.25x, 8 runs in random order with dust-size holders',low>=75,`${sales} sales, ${stuck} refused${stuck?' (dust: '+globalThis.dust+')':''}, worst payout ${low.toFixed(1)}%`);
