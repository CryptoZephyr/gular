'use client';
import {useRef} from 'react';
import {priceAt} from '../lib/curve.mjs';

// one line: what a coin costs (test dollars) against how much stock is in its curve. Dots are the real shops, read from devnet
const W=340, H=220, L=44, R=12, T=14, B=34;
export function Curve({full,at,onAt,shops=[]}){
  const max=full*1.4, ref=useRef(null);
  const x=q=>L+q/max*(W-L-R), y=p=>T+(1.3-p)/0.3*(H-T-B);
  const line=Array.from({length:101},(_,i)=>{ const q=max*i/100; return `${i?'L':'M'}${x(q).toFixed(1)} ${y(priceAt(q,full)).toFixed(1)}` }).join('');
  const point=e=>{ const box=ref.current.getBoundingClientRect(), q=((e.clientX-box.left)/box.width*W-L)/(W-L-R)*max; onAt(Math.min(max,Math.max(0,q))) };
  // one label when the shops sit on top of each other, otherwise one each, kept inside the chart
  // under and to the right of the dot, where the rising line isn't
  const spot=(q,text,dy)=>{ const px=x(Math.min(max,q)), flip=px>W-110; return {text,x:flip?px-8:px+26,end:flip,y:Math.min(H-B-3,y(priceAt(q,full))+dy)} };
  const near=shops.length>2||(shops.length===2&&Math.abs(x(shops[0].held)-x(shops[1].held))<40);
  const labels=near?[spot(Math.max(...shops.map(s=>s.held)),shops.length>2?'the shops now':'both shops now',4)]:shops.map((s,i)=>spot(s.held,s.name,i?14:-4));
  return (
    <svg ref={ref} className="curve" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The price of a coin rises as stock goes into its curve, from 100 to 125 test dollars, then stays nearly flat"
      onPointerDown={point} onPointerMove={e=>(e.buttons||e.pointerType==='mouse')&&point(e)}>
      {[1,1.1,1.2].map(p=><g key={p}><path className="grid" d={`M${L} ${y(p)}H${W-R}`}/><text x={L-6} y={y(p)+4} textAnchor="end">${Math.round(p*100)}</text></g>)}
      {[0,full/2,full].map(q=><text key={q} x={x(q)} y={H-16} textAnchor={q?'middle':'start'}>{q}</text>)}
      <text x={(L+W-R)/2} y={H-2} textAnchor="middle">test stock in the curve</text>
      <path className="flat" d={`M${x(full)} ${T}V${H-B}`}/><text x={x(full)+5} y={H-B-6}>turns flat</text>
      <path className="line" d={line}/>
      <path className="cross" d={`M${x(at)} ${T}V${H-B}`}/>
      <circle className="you" cx={x(at)} cy={y(priceAt(at,full))} r="6"/>
      {shops.map((s,i)=><circle key={s.name} className="live" cx={x(Math.min(max,s.held))} cy={y(priceAt(s.held,full))} r="5"/>)}
      {labels.map(l=><text key={l.text} x={l.x} y={l.y} textAnchor={l.end?'end':'start'}>{l.text}</text>)}
    </svg>
  );
}
