'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {createContext,useCallback,useContext,useEffect,useState} from 'react';
import {api,loadGuest,makeGuest,passKey,stock} from '../lib/client.js';

const Ctx=createContext(null);
export const useGular=()=>useContext(Ctx);

export function Shell({children}){
  const [guest,setGuest]=useState(null), [ready,setReady]=useState(false), [state,setState]=useState(null), [error,setError]=useState(''), [joining,setJoining]=useState(''), [pass,setPass]=useState('');
  const path=usePathname(), address=guest?.publicKey.toBase58()||'';

  const refresh=useCallback(async(fresh=false,who=address)=>{
    try{ const s=await api(`state?wallet=${who}${fresh?'&fresh=1':''}`); setState(s); setError(''); return s }
    catch(e){ setError(e.message); return null } },[address]);

  useEffect(()=>{ const g=loadGuest(); setGuest(g); if(g)setPass(localStorage.getItem(passKey(g.publicKey.toBase58()))||''); setReady(true) },[]);
  useEffect(()=>{ if(ready)refresh() },[ready,refresh]);

  // the "Try it" button: a wallet made here, then a little test money from the site's faucet
  const join=useCallback(async()=>{
    setError(''); setJoining('Making your wallet');
    const k=loadGuest()||makeGuest(), who=k.publicKey.toBase58(); setGuest(k);
    try{ setJoining('Sending test money, a few seconds'); await api('guest',{wallet:who}) }
    catch(e){ if(!/already has/.test(e.message))setError(e.message) }
    await refresh(true,who); setJoining('') },[refresh]);

  const savePass=useCallback(p=>{ localStorage.setItem(passKey(address),p); setPass(p) },[address]);
  const me=state?.me, funded=!!me?.hasUsdcAccount;
  const tabs=[['/','Home'],['/launch','Launch'],['/shop','Shop'],['/coins','My coins'],['/lesson','Lesson']];
  return (
    <Ctx.Provider value={{guest,address,ready,state,refresh,join,joining,funded,pass,savePass,error}}>
      <header className="top">
        <div className="wrap top-row">
          <Link href="/" className="brand"><img src="/icon.svg" alt="" width="32" height="32"/>Gular</Link>
          {funded
            ? <div className="money" aria-label="Your test money"><span><b>{stock(me.usdc)}</b> test USDC</span></div>
            : <button className="btn small coral" onClick={join} disabled={!ready||!!joining}>{joining?'Setting up':'Try it'}</button>}
        </div>
        <nav className="wrap tabs">
          {tabs.map(([href,name])=><Link key={href} href={href} className={path===href?'on':''} aria-current={path===href?'page':undefined}>{name}</Link>)}
        </nav>
      </header>
      <main className="wrap">
        {joining&&<p className="note" role="status">{joining}</p>}
        {error&&<p className="note bad" role="alert">{error} <button className="linkish" onClick={()=>refresh(true)}>Try again</button></p>}
        {children}
      </main>
      <Footer path={path} tabs={tabs}/>
    </Ctx.Provider>
  );
}

// the closing panel on every page: what Gular is, where to go next, and what is test
function Footer({path,tabs}){
  return (
    <footer className="foot">
      <div className="wrap">
        <svg className="foot-mark" viewBox="0 0 48 46" width="56" height="54" aria-hidden="true"><path d="M12 6h24c1 8 10 13 10 24 0 9-9 16-22 16S2 39 2 30C2 19 11 14 12 6z"/><path d="M11 6h26"/></svg>
        <h2><span>Earn it. </span><span>You can't buy it.</span></h2>
        <p>Every Gular coin has stock behind it, put there when a customer buys something.</p>
        <div className="foot-go">
          {path!=='/launch'&&<Link className="btn coral" href="/launch">Launch a coin</Link>}
          {path!=='/shop'&&<Link className="btn line" href="/shop">Try a demo shop</Link>}
        </div>
        <nav aria-label="Footer">
          {tabs.map(([href,name])=><Link key={href} href={href} aria-current={path===href?'page':undefined}>{name}</Link>)}
        </nav>
        <p className="foot-test">Runs on Solana devnet with test money only. The stock is a test stock, not a real one. The contracts have not been audited.</p>
        <div className="foot-name" aria-hidden="true">Gular</div>
      </div>
    </footer>
  );
}
