'use client';
import {useCallback,useEffect,useState} from 'react';
import {Loading} from './States.js';
import {api,explorer,stock} from '../lib/client.js';

// what has happened on Gular, asked again every 30 seconds while the page is open
export function useActivity(){
  const [data,setData]=useState(null), [error,setError]=useState('');
  const load=useCallback(()=>api('activity').then(x=>{ setData(x); setError('') }).catch(e=>setError(e.message)),[]);
  useEffect(()=>{ load(); const t=setInterval(()=>{ if(!document.hidden)load() },30000); return ()=>clearInterval(t) },[load]);
  return {data,error,load};
}

const money=n=>Math.round(n).toLocaleString('en-US');

export function Stats({data,error,load}){
  const s=data?.stats;
  const tiles=s&&[['Test volume',money(s.volume),'test USDC paid',money(s.day.volume)],['Purchases',money(s.purchases),'at test shops',money(s.day.purchases)],
    ['Wallets',money(s.visitors),'given test money',money(s.day.visitors)],['Stock put in',stock(s.stock),'test stock, by shops',stock(s.day.stock)]];
  return (
    <section className="stats" aria-labelledby="stats-title">
      <h2 id="stats-title">So far on devnet</h2>
      {!data&&!error&&<Loading label="Adding up the transactions" lines={3}/>}
      {!data&&error&&<div className="card" role="alert"><p>We couldn't read the activity just now. It's all still on devnet. {error}</p><button className="btn ghost" onClick={load}>Try again</button></div>}
      {tiles&&<dl>{tiles.map(([name,value,unit,day])=><div key={name}><dt>{name}</dt><dd>{value}</dd><span>{unit}</span><small>{day} in the last 24 hours</small></div>)}</dl>}
      {data&&<p className="fine">Read from devnet. It's all test money, and our own testing is counted too.
        {data.stale&&' Devnet didn\'t answer just now, so the newest actions may be missing.'}
        {!data.stale&&data.unread>0&&` ${data.unread} newer transactions are still being read.`}</p>}
    </section>
  );
}

const ago=s=>s<60?'just now':s<3600?`${Math.floor(s/60)} min ago`:s<86400?`${Math.floor(s/3600)} h ago`:`${Math.floor(s/86400)} d ago`;
function words(r){
  const who=r.who||'A wallet', shop=r.shop||r.coin||'a shop', coin=r.coin||'A coin';
  switch(r.kind){
    case 'buy': return [`${who} paid ${money(r.usdc)} test USDC at ${shop}`,`The shop put in ${stock(r.stock)} test stock${r.waits?'. The coin waits out the return window':''}`];
    case 'swap': return [`${who} swapped ${coin} back`,`Took out ${stock(r.stock)} test stock`];
    case 'deliver': return [`${coin} reached ${who}`,'The return window ended'];
    case 'launch': return [`New coin launched: ${r.coin||'unnamed'}`,`Launched by ${who}`];
    case 'refund': return [`${who} was refunded ${money(r.usdc)} test USDC at ${shop}`,'The stock went back with it'];
    default: return [`${who} got test money`,'A new guest wallet'];
  }
}

export function Feed({data}){
  const [all,setAll]=useState(false);
  if(!data)return null;
  const list=all?data.recent:data.recent.slice(0,5);
  return (
    <section className="card receipts feed" aria-labelledby="feed-title">
      <h2 id="feed-title">What's happening</h2>
      {!list.length&&<p>Nothing yet. The first purchase will show up here.</p>}
      <ul>{list.map(r=>{ const [title,sub]=words(r); return <li key={r.signature}>
        <span>{title}<small>{ago(data.serverTime-r.at)}. {sub}.</small></span>
        <a href={explorer(r.signature)} target="_blank" rel="noreferrer">See it<span className="sr"> on devnet: {title}</span></a>
      </li> })}</ul>
      {data.recent.length>5&&<button className="btn ghost" onClick={()=>setAll(!all)} aria-expanded={all}>{all?'Show fewer':'Show more'}</button>}
    </section>
  );
}
