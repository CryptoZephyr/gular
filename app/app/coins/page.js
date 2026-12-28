'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import SHOPS from '../../config/shops.json';
import {useGular} from '../../components/Shell.js';
import {Pouch} from '../../components/Pouch.js';
import {api,signBase64,explorer,dollars,stock} from '../../lib/client.js';

export default function Coins(){
  const {state,funded,join,joining}=useGular();
  if(!funded)return (<div className="card start">
    <h1>My coins</h1><p>You don't have a wallet here yet.</p>
    <button className="btn" onClick={join} disabled={!!joining}>{joining||'Try it'}</button></div>);
  const have=state.shops.filter(s=>s.mine&&(s.mine.coins>0||s.mine.bought));
  return (<>
    <section className="hero"><h1>My coins</h1>
      <p>Each coin has test stock put in for you. Swap it back and you get at least that much stock, even if the price fell.</p></section>
    <div className="card balance">
      <div><small>Test stock in your wallet</small><b>{stock(state.me.stock)}</b></div>
      <div><small>Test USDC</small><b>{stock(state.me.usdc)}</b></div>
    </div>
    {state.waiting.map(w=><Waiting key={w.id} w={w}/>)}
    {have.map(s=><Coin key={s.id} view={s}/>)}
    {!have.length&&!state.waiting.length&&<div className="card"><p>No coins yet.</p><p><Link href="/shop">Buy something</Link> and one arrives.</p></div>}
    <p className="fine">Swap back here. Selling straight on Meteora skips the safety pot. The test stock's issuer could pause it or take it back, as real stock token issuers can. The promise is in stock, not in dollars.</p>
  </>);
}

// a coin held back until the return window ends. Then the shop's server delivers it, with nothing to sign
function Waiting({w}){
  const {address,refresh,state}=useGular();
  const [left,setLeft]=useState(Math.max(0,w.readyAt-state.serverTime)), [error,setError]=useState(''), [busy,setBusy]=useState(false), [link,setLink]=useState(''), tried=useRef(false);
  useEffect(()=>{ const end=Date.now()+Math.max(0,w.readyAt-state.serverTime)*1000; const t=setInterval(()=>setLeft(Math.max(0,Math.ceil((end-Date.now())/1000))),500); return ()=>clearInterval(t) },[w.readyAt]);
  async function collect(){
    if(tried.current)return true;
    tried.current=true; setBusy(true); setError('');
    try{ const r=await api('claim',{shopId:w.shop,wallet:address,id:w.id}); if(r.error)throw Error(r.error.message); setLink(r.signature); await refresh(true); return true }
    catch(e){ tried.current=false; setError(e.message); setBusy(false); return false } }
  // devnet's clock can run a few seconds behind ours, so a first try can be early. Try again a few times, then leave the button
  useEffect(()=>{ if(left!==0)return; let timer, stopped=false;
    const attempt=async n=>{ if(stopped||tried.current)return; const ok=await collect(); if(!ok&&n<6&&!stopped)timer=setTimeout(()=>attempt(n+1),5000) };
    timer=setTimeout(()=>attempt(1),3000); return ()=>{ stopped=true; clearTimeout(timer) } },[left===0]);
  return (<div className="card waiting">
    <header><h2>{SHOPS[w.shop]?.name}</h2><span className="tag amber">Waiting</span></header>
    <p><b className="count">{left?`${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`:'Ready'}</b></p>
    <p>{stock(w.stock)} test stock ({dollars(w.stock)}) is set aside for you. {left?`The shop can still refund your ${w.paid} test USDC, and the stock goes back with it.`:'The return window is over, so it is yours.'}</p>
    {left===0&&<button className="btn" onClick={collect} disabled={busy}>{busy?'Delivering your coin':'Collect my coin'}</button>}
    {link&&<p><a href={explorer(link)} target="_blank" rel="noreferrer">See it on devnet</a></p>}
    {error&&<p className="note bad" role="alert">{error}</p>}
  </div>);
}

function Coin({view}){
  const {guest,address,refresh}=useGular();
  const [busy,setBusy]=useState(''), [offer,setOffer]=useState(null), [done,setDone]=useState(null), [error,setError]=useState('');
  const shop=SHOPS[view.id], mine=view.mine, t=view.terms;
  async function ask(){
    setError(''); setDone(null); setBusy('Asking devnet what you would get');
    try{ setOffer(await api('swap',{shopId:view.id,wallet:address})) }catch(e){ setError(e.message) }
    setBusy('') }
  async function confirm(){
    setError(''); setBusy('Swapping back');
    try{ const sent=await api('send',{tx:signBase64(guest,offer.tx),lastValidBlockHeight:offer.lastValidBlockHeight});
      if(sent.error)throw Error(sent.error.message);
      setDone({...offer,signature:sent.signature}); setOffer(null); await refresh(true) }
    catch(e){ setError(e.message); setOffer(null) }
    setBusy('') }
  return (<article className="card coin">
    <header><h2>{shop.name}</h2><span className="tag">{shop.coinSymbol}</span></header>
    <div className="coin-body">
      <Pouch amount={mine.putIn} level={t.level} label={`${shop.name}: ${stock(mine.putIn)} test stock`}/>
      <div>
        <small>Put in for you</small>
        <b className="big">{stock(mine.putIn)}</b>
        <span>test stock, {dollars(mine.putIn)}</span>
        <small>{stock(mine.coins)} coins at {dollars(view.price)} each</small>
      </div>
    </div>
    {t.off>0&&mine.coins>0&&<p className={mine.perk?'perk on':'perk'}>{mine.perk?`Holder price is on: ${t.off*100}% off at ${shop.name}.`:`Hold ${stock(t.level)} test stock here (the line on the pouch) and you pay ${t.off*100}% less.`}</p>}
    {mine.coins>0&&!offer&&<button className="btn" onClick={ask} disabled={!!busy}>{busy||'Swap back for stock'}</button>}
    {offer&&<div className="offer">
      <p>You get <b>{stock(offer.receive)}</b> test stock ({dollars(offer.receive)}). {stock(offer.putIn)} was put in for you.{mine.perk?' The holder price ends.':''}</p>
      <div className="two"><button className="btn" onClick={confirm} disabled={!!busy}>{busy||'Yes, swap back'}</button><button className="btn ghost" onClick={()=>setOffer(null)} disabled={!!busy}>Keep my coin</button></div>
    </div>}
    {done&&<p className="note good" role="status">Done. {stock(done.receive)} test stock is in your wallet. <a href={explorer(done.signature)} target="_blank" rel="noreferrer">See it on devnet</a></p>}
    {error&&<p className="note bad" role="alert">{error}</p>}
  </article>);
}
