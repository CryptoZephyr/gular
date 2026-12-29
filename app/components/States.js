'use client';
import Link from 'next/link';
import {useGular} from './Shell.js';

// a block in the shape of what is coming, with words for anyone who can't see it
export function Loading({label,lines=3,card=true}){
  return (
    <div className={card?'card loading':'loading'} role="status" aria-busy="true">
      <span className="muted">{label}</span>
      {Array.from({length:lines},(_,i)=><span key={i} className="skel" style={{width:`${[60,90,45,75][i%4]}%`}} aria-hidden="true"/>)}
    </div>
  );
}

// stands where a wallet is needed: loading, couldn't load, or not made yet
export function Start({title='Try it, no wallet needed',text='We make a wallet in this browser and give it test money. It takes a few seconds.'}){
  const {status,join,joining,joinError,refresh}=useGular();
  if(status==='ready')return null;
  if(status==='loading')return <Loading label="Reading your wallet from devnet" lines={2}/>;
  if(status==='failed')return (<div className="card" role="alert"><h2>We couldn't load your wallet</h2>
    <p>Your wallet and coins are safe on devnet. We just couldn't read them.</p>
    <button className="btn" onClick={()=>refresh(true)}>Try again</button></div>);
  return (<div className="card start">
    <h2>{title}</h2><p>{text}</p>
    <button className="btn" onClick={join} disabled={!!joining}>{joining||'Try it'}</button>
    {joining&&<p className="fine" role="status">Waiting for devnet. This takes a few seconds.</p>}
    {joinError&&<p className="note bad" role="alert">{joinError} Press Try it again.</p>}
  </div>);
}

// the whole loop in three steps, with where this visitor is, read from the chain
export function Path({full=false}){
  const {status,state}=useGular();
  const ready=status==='ready';
  const bought=ready&&(state.waiting.length>0||state.shops.some(s=>s.mine?.bought));
  const out=ready&&state.shops.some(s=>s.mine?.bought&&s.mine.coins===0&&!state.waiting.some(w=>w.shop===s.id));
  const at=status==='loading'||status==='failed'?-1:!ready?0:!bought?1:!out?2:3;
  const steps=[['/shop','Get test money','One tap. No wallet or real money needed.'],['/shop','Buy something','Test stock goes into that shop\'s coin for you.'],['/coins','Take the stock out','Swap the coin back and get at least what was put in.']];
  return (
    <section className={full?'card path':'path slim'} id={full?'how':undefined} aria-label="Your progress">
      {full&&<h2>{at===3?'You\'ve done the whole loop':'Try the whole loop in about a minute'}</h2>}
      <ol>{steps.map(([href,name,text],i)=><li key={name} className={i<at?'is-done':i===at?'is-now':''} aria-current={i===at?'step':undefined}>
        <span className="n" aria-hidden="true">{i+1}</span>
        <div><Link href={href}>{name}</Link>{i<at&&<small>Done</small>}{i===at&&<small>You're here</small>}{full&&<p>{text}</p>}</div>
      </li>)}</ol>
      {full&&<p className="fine">Every step leaves a record on Solana devnet that you can open.</p>}
    </section>
  );
}
