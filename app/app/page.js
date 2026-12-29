'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useCallback,useEffect,useState} from 'react';
import {useGular} from '../components/Shell.js';
import {Loading,Path} from '../components/States.js';
import {useActivity,Stats,Feed} from '../components/Activity.js';
import {api,address,dollars,stock} from '../lib/client.js';
import {PRESETS,LABELS} from '../lib/presets.mjs';

export default function Home(){
  const [coins,setCoins]=useState(null), [error,setError]=useState('');
  const {status,join,joining,joinError}=useGular(), router=useRouter(), activity=useActivity();
  const load=useCallback(()=>{ setError(''); setCoins(null); api('board').then(x=>setCoins(x.coins)).catch(e=>setError(e.message)) },[]);
  useEffect(load,[load]);
  async function start(){ if(await join())router.push('/shop') }
  return (<>
    <section className="hero">
      <h1>The launchpad for coins you can't buy.</h1>
      <p className="tagline">Shop. Earn the coin. Swap it for stock.</p>
      <p className="fine">A shop launches its own coin on Meteora with a stock behind it. Customers earn it when they buy something.</p>
      <div className="two">
        {status==='new'?<button className="btn" onClick={start} disabled={!!joining}>{joining||'Earn your first coin'}</button>
          :<Link className="btn" href="/shop">{status==='ready'?'Go to the shops':'See the demo shops'}</Link>}
        <Link className="btn ghost" href="/launch">Launch a coin</Link>
      </div>
      {joinError&&<p className="note bad" role="alert">{joinError} Press the button to try again.</p>}
    </section>
    <Stats {...activity}/>
    <Path full/>
    <Feed data={activity.data}/>
    <section className="board" id="board" aria-labelledby="board-title">
      <h2 id="board-title">Launch board</h2>
      <p className="muted">Every coin launched on Gular and the stock behind it right now. Sales make that number grow.</p>
      {error&&<div className="card" role="alert"><p>We couldn't read the coins just now. They're safe on devnet. {error}</p><button className="btn ghost" onClick={load}>Try again</button></div>}
      {!coins&&!error&&<><Loading label="Reading the coins from devnet" lines={4}/><Loading label="" lines={4}/></>}
      {coins&&!coins.length&&<div className="card"><p>No coins yet.</p><Link className="btn ghost" href="/launch">Launch the first one</Link></div>}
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
        {c.demo?<Link href={`/shop#${c.demo}`}>Earn it at the demo shop</Link>:<span className="muted">Test launch. No shop on this site sells it.</span>}
        <a href={address(c.mint)} target="_blank" rel="noreferrer">See it on devnet</a>
      </p>
    </article>
  );
}
