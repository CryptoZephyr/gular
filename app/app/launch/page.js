'use client';
import Link from 'next/link';
import {useState} from 'react';
import {useGular} from '../../components/Shell.js';
import {Start} from '../../components/States.js';
import {api,addReceipt,signBase64,explorer} from '../../lib/client.js';
import {PRESETS,LABELS} from '../../lib/presets.mjs';

const STEPS=['Making the curve','Launching the coin with its rule','Setting what a purchase earns'];
const keys=k=>Object.keys(PRESETS[k]).sort((a,b)=>PRESETS[k][a]-PRESETS[k][b]);

export default function Launch(){
  const {guest,address,funded,status,state,refresh}=useGular();
  const [form,setForm]=useState({name:'',symbol:'',reward:'2',window:'none',off:'5',level:'1'});
  const [busy,setBusy]=useState(''), [done,setDone]=useState(null), [error,setError]=useState(''), [step,setStep]=useState(-1);
  const set=k=>e=>setForm(f=>({...f,[k]:k==='symbol'?e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''):e.target.value}));

  async function submit(e){
    e.preventDefault(); setError(''); setDone(null); setStep(-1);
    let landed=0;
    try{ setBusy('Preparing your launch');
      const l=await api('launch',{wallet:address,...form});
      const links=[];
      for(let i=0;i<l.txs.length;i++){ setBusy(`Step ${i+1} of ${l.txs.length} on devnet`); setStep(i);
        const sent=await api('send',{tx:signBase64(guest,l.txs[i]),lastValidBlockHeight:l.lastValidBlockHeight});
        if(sent.error)throw Error(sent.error.message);
        landed++; links.push(sent.signature) }
      setStep(3); addReceipt(address,`Launched ${form.name.trim()}`,links[1]);
      await api('board?fresh=1').catch(()=>{}); await refresh(true);
      setDone({name:form.name.trim(),links}) }
    catch(e){ setError(landed?`${e.message} The launch stopped after step ${landed} of 3, so that coin is not finished. Launch again to make a fresh one.`:`${e.message} Your form is still filled in, so you can try again.`) }
    setBusy('') }

  return (<>
    <section className="hero">
      <h1>Launch your coin</h1>
      <p>This is the shop's side. Name a coin and set what your customers get. It launches on Meteora with one extra rule, nobody can buy it, and then it's on the launch board.</p>
    </section>
    <Start title="You need a wallet to launch" text="Try it makes one in this browser with test money. It becomes the shop."/>
    <form className="card form" onSubmit={submit}>
      <label>Stock behind the coin
        <select defaultValue="test"><option value="test">Test stock</option></select>
        <small>A stand in for a real stock token. It's the only one on devnet.</small>
      </label>
      <label>Coin name<input value={form.name} onChange={set('name')} required minLength="2" maxLength="32" placeholder="Corner Cafe Coin" autoComplete="off"/></label>
      <label>Symbol<input value={form.symbol} onChange={set('symbol')} required minLength="2" maxLength="10" placeholder="CAFE" autoComplete="off"/></label>
      <Choice name="reward" title="A purchase earns, in stock" value={form.reward} onChange={set('reward')}/>
      <label>Return window
        <select value={form.window} onChange={set('window')}>{keys('window').map(k=><option key={k} value={k}>{LABELS.window[k]}</option>)}</select>
        <small>With returns, the coin arrives after the window ends.</small>
      </label>
      <Choice name="off" title="Price for holders" value={form.off} onChange={set('off')}/>
      {form.off!=='none'&&<Choice name="level" title="A holder has at least" value={form.level} onChange={set('level')}/>}
      <p className="fine">Launching takes three transactions and about 0.01 devnet SOL. Gular's test launch fund covers it.</p>
      <button className="btn" disabled={!funded||!!busy}>{busy||(funded?'Launch on devnet':status==='loading'?'Reading your wallet':status==='failed'?'Wallet not loaded':'Press Try it first')}</button>
      {step>=0&&<ol className="progress" role="status">{STEPS.map((s,i)=><li key={s} className={i<step?'is-done':i===step?'is-now':''}><span>{s}</span><small>{i<step?'Done':i===step?(busy?'Working':'Stopped'):'Next'}</small></li>)}</ol>}
      {error&&<p className="note bad" role="alert">{error}</p>}
    </form>
    {done&&<div className="card" role="status">
      <h2>{done.name} is on devnet</h2>
      <p>The wallet in this browser is its shop. Nobody can buy the coin, and it has no stock behind it until the shop makes a sale.</p>
      <p>Gular doesn't run a checkout for new shops yet. A shop signs each sale from its own server and holds the stock that pays the rewards.</p>
      <p className="links"><Link href="/">See it on the launch board</Link>{done.links.map((s,i)=><a key={s} href={explorer(s)} target="_blank" rel="noreferrer">Step {i+1} on devnet</a>)}</p>
    </div>}
    {state?.me&&<p className="fine">Shop wallet {state.me.address.slice(0,4)}…{state.me.address.slice(-4)}, {state.me.sol.toFixed(3)} devnet SOL.</p>}
  </>);
}

function Choice({name,title,value,onChange}){
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className="chips">{keys(name).map(k=><label key={k} className="option"><input type="radio" name={name} value={k} checked={value===k} onChange={onChange}/>{LABELS[name][k]}</label>)}</div>
    </fieldset>
  );
}
