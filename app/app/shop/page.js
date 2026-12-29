'use client';
import Link from 'next/link';
import {useState} from 'react';
import SHOPS from '../../config/shops.json';
import {useGular} from '../../components/Shell.js';
import {Pouch} from '../../components/Pouch.js';
import {api,signBase64,explorer,dollars,stock} from '../../lib/client.js';

export default function Shop(){
  const {state,funded,join,joining,pass}=useGular();
  const lessonOpen=!pass&&!state?.me?.bonusUsed;
  return (<>
    <section className="hero">
      <h1>Buy something, earn the coin.</h1>
      <p>Demo shops that launched on Gular, each selling in its own way. Every purchase puts test stock into that shop's coin for you. You can't buy the coin, you earn it.</p>
    </section>
    {!funded&&<div className="card start">
      <h2>Try it, no wallet needed</h2>
      <p>We make a wallet in this browser and give it a little test money.</p>
      <button className="btn" onClick={join} disabled={!!joining}>{joining||'Try it'}</button>
    </div>}
    {lessonOpen&&<Link href="/lesson" className="card nudge"><b>Get a first purchase bonus</b><span>Take the one minute lesson. It adds 5% in stock to your first purchase.</span></Link>}
    {Object.entries(SHOPS).filter(([id])=>!state||state.shops.some(s=>s.id===id)).map(([id,shop])=><ShopCard key={id} id={id} shop={shop}/>)}
  </>);
}

function ShopCard({id,shop}){
  const {state,guest,address,funded,refresh,pass}=useGular();
  const [busy,setBusy]=useState(''), [done,setDone]=useState(null), [refused,setRefused]=useState(null), [error,setError]=useState('');
  const view=state?.shops.find(s=>s.id===id), price=shop.item.price, t=view?.terms;
  const bought=view?.mine?.bought||state?.waiting.some(w=>w.shop===id);
  const bonus=!!pass&&!bought&&!state?.me?.bonusUsed&&t?.bonusesLeft>0;
  const perk=!bonus&&!!view?.mine?.perk;
  const pays=perk?Math.round(price*(1-t.off)*100)/100:price;
  const reward=t?pays*t.rate:0, extra=bonus?Math.min(pays*t.bonusRate,t.maxBonus):0;
  const short=funded&&state.me.usdc<pays;

  async function buy(){
    setError(''); setDone(null);
    try{ setBusy('Preparing your checkout');
      const c=await api('checkout',{shopId:id,wallet:address,pass});
      setBusy('Sending to devnet');
      const sent=await api('send',{tx:signBase64(guest,c.tx),lastValidBlockHeight:c.lastValidBlockHeight});
      if(sent.error)throw Error(sent.error.message);
      const s=await refresh(true);
      setDone({...c,signature:sent.signature,after:s?.shops.find(x=>x.id===id)}) }
    catch(e){ setError(e.message) }
    setBusy('') }

  async function justBuy(){
    setError(''); setRefused(null);
    try{ setBusy('Trying to buy the coin without buying anything');
      const c=await api('outsider',{shopId:id,wallet:address});
      const sent=await api('send',{tx:signBase64(guest,c.tx),lastValidBlockHeight:c.lastValidBlockHeight,record:true});
      setRefused(sent) }
    catch(e){ setError(e.message) }
    setBusy('') }

  return (
    <article className="card shop" id={id}>
      <header><h2>{shop.name}</h2><span className="tag">{shop.returnSeconds?'2 minute returns':'No returns'}</span></header>
      <p className="muted">{shop.blurb}</p>
      <p className="why">{shop.why}</p>
      <div className="item">
        <div><b>{shop.item.name}</b><small>{perk?<><s>{price}</s> {pays} test USDC, holder price</>:<>{price} test USDC</>}</small></div>
      </div>
      <dl className="gets">
        <div><dt>Stock put in for you</dt><dd>{t?`${dollars(reward)}`:'...'}</dd></div>
        {bonus&&<div><dt>First purchase bonus</dt><dd>+ {dollars(extra)}</dd></div>}
      </dl>
      <p className="fine">Test prices. 1 test stock counts as $100.</p>
      <button className="btn" onClick={buy} disabled={!funded||!!busy||short}>{busy||(funded?(short?'Not enough test USDC':`Buy for ${pays} test USDC`):'Press Try it first')}</button>
      {error&&<p className="note bad" role="alert">{error}</p>}
      {done&&<div className="done" role="status">
        <Pouch amount={done.window?0:done.after?.mine?.putIn||0} level={t.level} label={`${shop.name} pouch`} size={88}/>
        <div>
          <b>{done.window?'Paid. Your coin is waiting':'Paid. Your coin is in'}</b>
          <p>{done.window?`The shop has ${done.window/60} minutes to refund you. After that the coin arrives by itself.`:`${stock(done.after?.mine?.putIn||0)} test stock is now put in for you here.`}</p>
          <p><Link href="/coins">See my coins</Link> <a href={explorer(done.signature)} target="_blank" rel="noreferrer">See it on devnet</a></p>
        </div>
      </div>}
      <button className="linkish" onClick={justBuy} disabled={!funded||!!busy}>Can I just buy the coin?</button>
      {refused&&<div className="refused" role="status">
        <b>{refused.error?'Refused':'It went through'}</b>
        <p>{refused.error?.message||'This should not happen.'}</p>
        <a href={explorer(refused.signature)} target="_blank" rel="noreferrer">See the refused transaction</a>
      </div>}
    </article>
  );
}
