'use client';
import Link from 'next/link';
import {useCallback,useEffect,useState} from 'react';
import {api,address,dollars,stock} from '../lib/client.js';
import {PRESETS,LABELS} from '../lib/presets.mjs';

export default function Home(){
  const [coins,setCoins]=useState(null), [error,setError]=useState('');
  const load=useCallback(()=>{ setError(''); api('board').then(x=>setCoins(x.coins)).catch(e=>setError(e.message)) },[]);
  useEffect(load,[load]);
  return (<>
    <section className="hero">
      <h1>A launchpad for coins backed by stock.</h1>
      <p>A shop launches its own coin on Meteora with a stock behind it. Customers earn it when they buy something. Nobody can buy it.</p>
      <div className="two">
        <Link className="btn" href="/launch">Launch a coin</Link>
        <Link className="btn ghost" href="/shop">Try a demo shop</Link>
      </div>
    </section>
    <ol className="card steps">
      <li><b>Launch</b><span>A shop names its coin and sets what a purchase earns.</span></li>
      <li><b>Earn</b><span>A customer pays the shop. Stock goes into the coin for them.</span></li>
      <li><b>Take it out</b><span>They swap the coin back whenever they like, for at least the stock put in.</span></li>
    </ol>
    <section className="board" aria-labelledby="board">
      <h2 id="board">Launch board</h2>
      <p className="muted">Every coin on Gular and the stock behind it, read from Solana devnet.</p>
      {error&&<p className="note bad" role="alert">{error} <button className="linkish" onClick={load}>Try again</button></p>}
      {!coins&&!error&&<p className="note" role="status">Reading the coins from devnet</p>}
      {coins&&!coins.length&&<p className="note">No coins yet. <Link href="/launch">Launch the first one</Link>.</p>}
      {coins?.map(c=><Coin key={c.mint} coin={c}/>)}
    </section>
  </>);
}

const windowName=s=>{ const k=Object.keys(PRESETS.window).find(k=>PRESETS.window[k]===s); return k?LABELS.window[k]:s>=86400?`${Math.round(s/86400)} days`:`${Math.round(s/60)} minutes` };

function Coin({coin:c}){
  const t=c.terms;
  return (
    <article className="card coin">
      <header><h3>{c.name}</h3><span className="tag">{c.symbol}</span></header>
      <div className="behind">
        <small>Stock behind it</small>
        <b>{stock(c.behind)} test stock</b>
        <span>{dollars(c.behind)}, {stock(c.inCurve)} in the curve and {stock(c.inPot)} in the safety pot</span>
      </div>
      {t?<ul className="facts">
        <li>A purchase earns {+(t.rate*10000).toFixed(2)}% in stock</li>
        <li>{t.window?`Returns within ${windowName(t.window).toLowerCase()}`:'No returns'}</li>
        <li>{t.off?`Holders get ${+(t.off*100).toFixed(1)}% off`:'No holder price'}</li>
      </ul>:<p className="muted">The shop hasn't set what a purchase earns yet.</p>}
      <p className="fine">One coin is priced at {dollars(c.price)}. Test prices.</p>
      <p className="links">
        {c.demo?<Link href={`/shop#${c.demo}`}>Earn it at the demo shop</Link>:<span className="muted">This shop signs its own sales, so you can't earn it here.</span>}
        <a href={address(c.mint)} target="_blank" rel="noreferrer">See it on devnet</a>
      </p>
    </article>
  );
}
