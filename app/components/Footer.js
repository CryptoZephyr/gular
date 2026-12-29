'use client';
import Link from 'next/link';
import {Mark} from './Mark.js';

const GROUPS=[
  ['Product',[['/shop','Demo shops'],['/launch','Launch a coin'],['/#board','Launch board'],['/coins','My coins']]],
  ['Learn',[['/#how','How it works'],['/lesson','Why the price moved']]],
];

// the closing panel. Home gets the big opening and the name across the screen. Every page gets the same grouped links
export function Footer({path}){
  const big=path==='/';
  return (
    <footer className={big?'foot':'foot small'}>
      <div className="wrap">
        {big&&<>
          <Mark size={56}/>
          <h2><span>Earn it. </span><span>You can't buy it.</span></h2>
          <p>Every Gular coin has stock behind it, put there when a customer buys something.</p>
          <div className="foot-go">
            <Link className="btn coral" href="/shop">Try a demo shop</Link>
            <Link className="btn line" href="/launch">Launch a coin</Link>
          </div>
        </>}
        <div className="foot-grid">
          <div>
            <div className="foot-brand"><Mark size={28}/>Gular</div>
            <p>The launchpad for coins you can't buy, only earn.</p>
          </div>
          {GROUPS.map(([title,links])=><nav key={title} aria-label={title}>
            <b>{title}</b>
            <ul>{links.map(([href,name])=><li key={href}><Link href={href} aria-current={path===href?'page':undefined}>{name}</Link></li>)}</ul>
          </nav>)}
          <div>
            <b>Legal</b>
            <ul className="facts-list"><li>Test money only</li><li>The stock is a test stock, not real</li><li>Contracts not audited</li></ul>
          </div>
        </div>
        <p className="foot-end">Runs on Solana devnet. Nothing on this site has real value.</p>
        {big&&<div className="foot-name" aria-hidden="true">Gular</div>}
      </div>
    </footer>
  );
}
