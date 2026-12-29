'use client';
import Link from 'next/link';
import {useState} from 'react';
import SHOPS from '../../config/shops.json';
import CHAIN from '../../config/devnet.json';
import {useGular} from '../../components/Shell.js';
import {Start} from '../../components/States.js';
import {Curve} from '../../components/Curve.js';
import {priceAt} from '../../lib/curve.mjs';
import {api,dollars,stock} from '../../lib/client.js';
import {QUESTIONS} from '../../lib/lesson.mjs';

const full=CHAIN.curveStock/1e6;

export default function Lesson(){
  const {state,address,pass,savePass,funded,status}=useGular();
  const [at,setAt]=useState(full*0.5), [answers,setAnswers]=useState([]), [wrong,setWrong]=useState([]), [error,setError]=useState(''), [busy,setBusy]=useState(false);
  const shops=(state?.shops||[]).map(s=>({name:SHOPS[s.id].name,held:s.stockInCurve,price:s.price}));
  async function check(e){
    e.preventDefault(); setError(''); setBusy(true);
    try{ const r=await api('lesson',{wallet:address,answers:QUESTIONS.map((_,i)=>answers[i]??-1)});
      if(r.passed){ savePass(r.pass); setWrong([]) } else setWrong(r.wrong) }
    catch(err){ setError(`${err.message} Your answers are still here, so press the button again.`) }
    setBusy(false) }
  return (<>
    <section className="hero"><h1>Why the price moved</h1><p>A one minute read on what a Gular coin is worth and why. It's optional. Answer the two questions at the end and your first purchase gets 5% more stock.</p></section>

    <div className="card">
      <h2>The line sets the price</h2>
      <p>A Gular coin lives on a Meteora curve that holds stock. Nobody types in a price and nobody bids. The price is read off the line, from how much stock is in the curve.</p>
      <p>A shop sale puts stock in, so the price moves up a step. Someone swapping back takes stock out, so it moves down.</p>
      <Curve full={full} at={at} onAt={setAt} shops={shops}/>
      <label className="slide">Slide to put stock in
        <input type="range" min="0" max={full*1.4} step={full/200} value={at} onChange={e=>setAt(+e.target.value)}/></label>
      <p className="reading" role="status"><b>{stock(+at.toFixed(2))}</b> test stock in, one coin costs <b>{dollars(priceAt(at,full))}</b></p>
      <p className="fine">Test prices. The small dots are the demo shops right now, read from devnet. Near $125 the line turns almost flat, so the curve never fills and the coin keeps its rule.</p>
      <details><summary>See it as a table</summary>
        <table><thead><tr><th>Stock in the curve</th><th>Price of a coin</th></tr></thead>
          <tbody>{[0,0.25,0.5,0.75,1,1.4].map(f=><tr key={f}><td>{stock(f*full)}</td><td>{dollars(priceAt(f*full,full))}</td></tr>)}</tbody></table>
        {shops.length>0&&<table><thead><tr><th>Shop now</th><th>In its curve</th><th>Price</th></tr></thead>
          <tbody>{shops.map(s=><tr key={s.name}><td>{s.name}</td><td>{stock(s.held)}</td><td>{dollars(s.price)}</td></tr>)}</tbody></table>}
      </details>
    </div>

    <div className="card">
      <h2>If it moves down, what about you?</h2>
      <p>Each shop keeps a safety pot of extra stock. When you swap back through Gular, the pot tops you up to at least the stock that was put in for you.</p>
      <p>That promise is counted in stock. If the stock itself is worth less, so is what you hold.</p>
    </div>

    <Start title="Make a wallet to answer" text="The bonus needs somewhere to go. We make a wallet in this browser and give it test money."/>
    <div className="card">
      <h2>Two questions</h2>
      {!funded&&<p className="muted">The questions open once you have a wallet.</p>}
      {funded&&pass&&<><p className="note good" role="status">{state.me.bonusUsed?'You passed, and you have used your bonus.':'You passed. Your first purchase gets a 5% bonus in stock.'}</p><Link className="btn" href="/shop">Go to the shops</Link></>}
      {funded&&!pass&&<form onSubmit={check}>
        {QUESTIONS.map((q,i)=><fieldset key={q.q}><legend>{q.q}</legend>
          {q.options.map((o,j)=><label key={o} className="option"><input type="radio" name={`q${i}`} checked={answers[i]===j} onChange={()=>{const a=[...answers];a[i]=j;setAnswers(a);setWrong(wrong.filter(w=>w!==i))}}/>{o}</label>)}
          {wrong.includes(i)&&<p className="note bad" role="alert">Not that one. Look at the line again.</p>}
        </fieldset>)}
        <button className="btn" disabled={busy||answers.filter(a=>a!=null).length<QUESTIONS.length}>{busy?'Checking':'Check my answers'}</button>
        {error&&<p className="note bad" role="alert">{error}</p>}
      </form>}
    </div>
  </>);
}
