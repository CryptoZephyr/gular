'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {createContext,useCallback,useContext,useEffect,useState} from 'react';
import {api,loadGuest,makeGuest,passKey,stock} from '../lib/client.js';
import {Footer} from './Footer.js';

const Ctx=createContext(null);
export const useGular=()=>useContext(Ctx);

export function Shell({children}){
  const [guest,setGuest]=useState(null), [ready,setReady]=useState(false), [state,setState]=useState(null), [error,setError]=useState(''), [joining,setJoining]=useState(''), [joinError,setJoinError]=useState(''), [joinFrom,setJoinFrom]=useState(''), [pass,setPass]=useState('');
  const path=usePathname(), address=guest?.publicKey.toBase58()||'';

  const refresh=useCallback(async(fresh=false,who=address)=>{
    try{ const s=await api(`state?wallet=${who}${fresh?'&fresh=1':''}`); setState(s); setError(''); return s }
    catch(e){ setError(e.message); return null } },[address]);

  useEffect(()=>{ const g=loadGuest(); setGuest(g); if(g)setPass(localStorage.getItem(passKey(g.publicKey.toBase58()))||''); setReady(true) },[]);
  useEffect(()=>{ if(ready)refresh() },[ready,refresh]);

  // the "Try it" button: a wallet made here, then a little test money from the site's faucet.
  // Its error is kept apart from the reading error, so a later good read can't wipe it off the screen
  const join=useCallback(async(from)=>{
    setError(''); setJoinError(''); setJoining('Making your wallet');
    const k=loadGuest()||makeGuest(), who=k.publicKey.toBase58(); setGuest(k);
    let failed='';
    try{ setJoining('Sending test money'); await api('guest',{wallet:who}) }
    catch(e){ if(!/already has/.test(e.message))failed=e.message }
    const s=await refresh(true,who), ok=!!s?.me?.hasUsdcAccount;
    if(failed&&!ok){ setJoinError(failed); setJoinFrom(from==='header'?'header':'page') }
    setJoining(''); return ok },[refresh]);

  const savePass=useCallback(p=>{ localStorage.setItem(passKey(address),p); setPass(p) },[address]);
  const me=state?.me, funded=!!me?.hasUsdcAccount;
  // what we really know about this visitor. "Couldn't load" is never shown as "you have nothing"
  const status=!ready?'loading':guest&&me?.address!==address?(error?'failed':'loading'):funded?'ready':'new';
  const tabs=[['/','Home'],['/launch','Launch'],['/shop','Shop'],['/coins','My coins'],['/lesson','Lesson']];
  return (
    <Ctx.Provider value={{guest,address,ready,state,status,refresh,join,joining,joinError:joinFrom==='page'?joinError:'',funded,pass,savePass,error}}>
      <header className="top">
        <div className="wrap top-row">
          <Link href="/" className="brand"><img src="/icon.svg" alt="" width="32" height="32"/>Gular</Link>
          {status==='ready'?<div className="money" aria-label="Your test money"><span><b>{stock(me.usdc)}</b> test USDC</span></div>
            :status==='new'?<button className="btn small coral" onClick={()=>join('header')} disabled={!!joining}>{joining?'Setting up':'Try it'}</button>
            :<div className="money">{status==='loading'?'Reading your wallet':'Wallet not loaded'}</div>}
        </div>
        <nav className="wrap tabs">
          {tabs.map(([href,name])=><Link key={href} href={href} className={path===href?'on':''} aria-current={path===href?'page':undefined}>{name}</Link>)}
        </nav>
      </header>
      <main className="wrap">
        {joinError&&joinFrom==='header'&&<div className="note bad" role="alert">We couldn't set up your test money. {joinError} <button className="linkish" onClick={()=>join('header')} disabled={!!joining}>Try again</button></div>}
        {error&&status!=='failed'&&<div className="note bad" role="alert">We couldn't reach devnet just now, so this page may be out of date. {error} <button className="linkish" onClick={()=>refresh(true)}>Try again</button></div>}
        {children}
      </main>
      <Footer path={path}/>
    </Ctx.Provider>
  );
}
