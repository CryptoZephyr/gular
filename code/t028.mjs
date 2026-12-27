import {World,Gular,depth,rec,pct} from './lib.mjs';
const w=new World(); const g=await new Gular(w).setup();
const c=w.user(); const r=g.reward(c.publicKey,1000_000000n); const coin=w.bal(g.ata(c.publicKey));
rec('028','reward: stock in, coin straight to the customer',coin>0n,`${Number(coin)/1e6} coin for 1000 stock, depth ${depth(r.logs)}, ${r.cu} CU, ${r.size} bytes`);
const s=g.sell(c); const got=w.bal(g.stockAta(c.publicKey)); rec('028','customer sells it all back',s.ok&&got>0n,`${Number(got)/1e6} stock back (${pct(got,1000_000000n)}), depth ${depth(s.logs)}, ${s.cu} CU ${s.err||''}`);
if(process.argv[2])console.log(r.logs.join('\n'));
