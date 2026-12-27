import {World,Gular,rec,pct} from './lib.mjs';
// Cheating shop: rewards itself first with x% of the curve, customers fill the rest, shop sells before anyone else.
const MODEL={'1.25':{10:2.4,25:5.7,50:10.6},'2':{10:9.0,25:19.7,50:32.7}}; const N=30;
for(const k of [1.25,2]) for(const x of [10,25,50]){ const w=new World(); const g=await new Gular(w,{k}).setup();
  const cap=g.quote*10000n/9975n*999n/1000n; // stock that fills 99.9% of the curve, so it stays open
  const self=w.user(), spent=cap*BigInt(x)/100n; g.reward(self.publicKey,spent);
  const cs=[]; let paid=0n; for(let i=0;i<N;i++){const c=w.user(); const amt=(cap-spent)/BigInt(N); g.reward(c.publicKey,amt); cs.push([c,amt]); paid+=amt}
  const r=g.sell(self); if(!r.ok)throw Error(r.err); const back=w.bal(g.stockAta(self.publicKey)); const st=g.state(); const fees=BigInt(st.partnerQuoteFee.toString());
  // then every customer runs for the door, first rewarded first out
  let got=0n,last,stuck=0; for(const [c,amt] of cs){const r=g.sell(c); if(!r.ok)stuck++; const b=w.bal(g.stockAta(c.publicKey)); got+=b; last=Number(b)/Number(amt)*100}
  const profit=Number(back-spent)/Number(paid)*100, withFees=Number(back-spent+fees)/Number(paid)*100, mdl=MODEL[k][x];
  const pass=k==2?null:profit<=mdl+0.3; rec('030',`${k}x, shop self-rewards ${x}%`,pass===false?false:stuck?false:pass,`profit ${profit.toFixed(1)}% of customer rewards (model ${mdl}%), ${withFees.toFixed(1)}% with its fee share; shop got ${pct(back,spent)} of its own stock back; customers then got ${pct(got,paid)}, last one out ${last.toFixed(1)}%, stuck sales ${stuck}`); }
