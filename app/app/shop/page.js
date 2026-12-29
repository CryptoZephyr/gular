'use client';
import Link from 'next/link';
import {useState} from 'react';
import SHOPS from '../../config/shops.json';
import {useGular} from '../../components/Shell.js';
import {Path,Start} from '../../components/States.js';
import {Pouch} from '../../components/Pouch.js';
import {api,addReceipt,signBase64,explorer,dollars,stock} from '../../lib/client.js';

export default function Shop(){
  const {state,status,pass}=useGular();
  const lessonOpen=!pass&&!state?.me?.bonusUsed;
  return (<>
    <section className="hero">
      <h1>Buy something, earn the coin.</h1>
      <p>Pick a demo shop and pay with test money. Test stock goes into that shop's coin for you, and you can take it out later on My coins.</p>
    </section>
    <Path/>
    <Start/>
    {status==='ready'&&lessonOpen&&<Link href="/lesson" className="card nudge"><b>Optional: get a first purchase bonus</b><span>Answer two questions first. It adds 5% in stock to your first purchase.</span></Link>}
    {Object.entries(SHOPS).filter(([id])=>!state||state.shops.some(s=>s.id===id)).map(([id,shop])=><ShopCard key={id} id={id} shop={shop}/>)}
  </>);
}

function ShopCard({id,shop}){
  const {state,status,guest,address,refresh,pass}=useGular();
  const [busy,setBusy]=useState(''), [done,setDone]=useState(null), [refused,setRefused]=useState(null), [error,setError]=useState('');
  const view=state?.shops.find(s=>s.id===id), price=shop.item.price, t=view?.terms, funded=status==='ready';
  const bought=view?.mine?.bought||state?.waiting.some(w=>w.shop===id);
  const bonus=funded&&!!pass&&!bought&&!state?.me?.bonusUsed&&t?.bonusesLeft>0;
  const perk=funded&&!bonus&&!!view?.mine?.perk;
  const pays=perk?Math.round(price*(1-t.off)*100)/100:price;
  const reward=t?pays*t.rate:0, extra=bonus?Math.min(pays*t.bonusRate,t.maxBonus):0;
  const short=funded&&state.me.usdc<pays;

  async function buy(){
    setError(''); setDone(null);
    let sending=false;
    try{ setBusy('Preparing your checkout');
      const c=await api('checkout',{shopId:id,wallet:address,pass});
      setBusy('Paying on devnet, a few seconds'); sending=true;
      const sent=await api('send',{tx:signBase64(guest,c.tx),lastValidBlockHeight:c.lastValidBlockHeight});
      if(sent.error){ sending=false; throw Error(sent.error.message) }
      addReceipt(address,`Paid ${c.pays} test USDC at ${shop.name}`,sent.signature);
      const s=await refresh(true);
      setDone({...c,signature:sent.signature,after:s?.shops.find(x=>x.id===id)}) }
    // before anything is sent, or when the chain refuses it, nothing moved. Otherwise we can't know, so say where to look
    catch(e){ setError(`${e.message} ${sending?'Check My coins before you try again.':'Nothing was taken from your wallet.'}`) }
    setBusy('') }

  async function justBuy(){
    setError(''); setRefused(null);
    try{ setBusy('Trying to buy the coin with no purchase');
      const c=await api('outsider',{shopId:id,wallet:address});
      const sent=await api('send',{tx:signBase64(guest,c.tx),lastValidBlockHeight:c.lastValidBlockHeight,record:true});
      setRefused(sent) }
    catch(e){ setError(`${e.message} Nothing was taken from your wallet.`) }
    setBusy('') }

  const label=busy||(status==='loading'?'Reading your wallet':status==='failed'?'Wallet not loaded':status==='new'?'Press Try it first':short?'Not enough test USDC':`Buy for ${pays} test USDC`);
  const putIn=done?.after?.mine?.putIn;
  return (
    <article className="card shop" id={id}>
      <header><h2>{shop.name}</h2><span className="tag">{shop.returnSeconds?'2 minute returns':'No returns'}</span></header>
      <p className="muted">{shop.blurb}</p>
      <p className="why">{shop.why}</p>
      <div className="item">
        <div><b>{shop.item.name}</b><small>{perk?<><s>{price}</s> {pays} test USDC, holder price</>:<>{price} test USDC</>}</small></div>
      </div>
      <dl className="gets">
        <div><dt>Stock put in for you</dt><dd>{t?dollars(reward):<span className="skel" style={{width:64}}/>}</dd></div>
        {bonus&&<div><dt>First purchase bonus</dt><dd>+ {dollars(extra)}</dd></div>}
      </dl>
      <p className="fine">Test prices. 1 test stock counts as $100.</p>
      <button className="btn" onClick={buy} disabled={!funded||!!busy||short}>{label}</button>
      {error&&<p className="note bad" role="alert">{error}</p>}
      {done&&<div className="done" role="status">
        <Pouch amount={done.window?0:putIn||0} level={t.level} label={`${shop.name} pouch`} size={88}/>
        <div>
          <b>{done.window?'Paid. Your coin is waiting':'Paid. Your coin is in'}</b>
          <p>{done.window?`The shop has ${done.window/60} minutes to refund you. After that, open My coins and it's delivered with nothing to sign.`
            :putIn===undefined?'We couldn\'t read the new amount yet. It will be on My coins.':`${stock(putIn)} test stock is now put in for you here.`}</p>
          <p className="next"><Link className="btn small ghost" href="/coins">{done.window?'Watch it on My coins':'Next: take it out on My coins'}</Link> <a href={explorer(done.signature)} target="_blank" rel="noreferrer">See it on devnet</a></p>
        </div>
      </div>}
      <button className="linkish" onClick={justBuy} disabled={!funded||!!busy}>Can I just buy the coin?</button>
      {refused&&<div className="refused" role="status">
        <b>{refused.error?'Refused':'It went through'}</b>
        <p>{refused.error?`${refused.error.message} That's the rule working, and nothing was taken.`:'This should not happen.'}</p>
        <a href={explorer(refused.signature)} target="_blank" rel="noreferrer">See the refused transaction</a>
      </div>}
    </article>
  );
}
