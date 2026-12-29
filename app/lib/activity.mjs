// What happened on Gular, read from devnet transactions. One transaction becomes at most one line.
const UNIT=1e6, SYSTEM='11111111111111111111111111111111';

export function read(signature,t,cfg){
  if(!t||t.meta.err)return null;
  const message=t.transaction.message, loaded=t.meta.loadedAddresses;
  const keys=[...message.staticAccountKeys,...(loaded?.writable||[]),...(loaded?.readonly||[])].map(String);
  // how much each owner's balance of one token changed
  const moved=mint=>{ const by=new Map();
    for(const [list,sign] of [[t.meta.preTokenBalances,-1],[t.meta.postTokenBalances,1]])
      for(const b of list||[]) if(!mint||b.mint===mint) if(b.owner) by.set(b.owner,(by.get(b.owner)||0)+sign*Number(b.uiTokenAmount.amount)/UNIT);
    return by };
  const gained=mint=>[...moved(mint)].filter(([,n])=>n>0).map(([owner])=>owner);
  const line=(kind,x)=>({signature,at:t.blockTime,kind,...x});

  const ix=message.compiledInstructions.find(i=>keys[i.programIdIndex]===cfg.rewards);
  if(ix){
    const d=Buffer.from(ix.data), u=n=>Number(d.readBigUInt64LE(n*8)), a=[...ix.accountKeyIndexes].map(i=>keys[i]), gate=a[0];
    const stockOf=owner=>moved(cfg.testStock).get(owner)||0;
    switch(u(0)){    // the program's instruction numbers, code/programs/rewards_pot.c
      case 5: return line('buy',{gate,wallet:a[26],usdc:u(9)/UNIT,stock:-stockOf(a[1])});
      case 7: return line('buy',{gate,wallet:a[4],usdc:u(8)/UNIT,stock:-stockOf(a[1]),waits:true});
      case 8: return line('refund',{gate,wallet:gained(a[9])[0],    // a[9] is the payment token this shop takes
        usdc:u(1)/UNIT,stock:stockOf(a[1])});
      case 2: return line('swap',{gate,wallet:a[1],stock:stockOf(a[1])});
      case 9: { const coins=(t.meta.postTokenBalances||[]).find(b=>b.mint!==cfg.testStock&&b.owner!==gate&&(moved(b.mint).get(b.owner)||0)>0);
        return line('deliver',{gate,wallet:coins?.owner}) }
      case 0: return line('launch',{gate:a[2],wallet:a[0]});
      default: return null;    // setup steps nobody needs to see
    }
  }
  // the guest fund giving a new wallet its test money
  const fundSigned=keys[0]===cfg.faucet&&message.compiledInstructions.some(i=>keys[i.programIdIndex]===SYSTEM);
  const guest=fundSigned&&gained(cfg.testUsdc).find(o=>o!==cfg.faucet);
  return guest?line('visit',{wallet:guest}):null;
}

export function totals(records,now){
  const sum=list=>{ const buys=list.filter(r=>r.kind==='buy'), back=list.filter(r=>r.kind==='refund'), add=(l,k)=>l.reduce((n,r)=>n+(r[k]||0),0);
    return {volume:add(buys,'usdc')-add(back,'usdc'),stock:add(buys,'stock')-add(back,'stock'),purchases:buys.length,
      buyers:new Set(buys.map(r=>r.wallet)).size,visitors:new Set(list.filter(r=>r.kind==='visit').map(r=>r.wallet)).size} };
  return {...sum(records),day:sum(records.filter(r=>now-r.at<86400))};
}
