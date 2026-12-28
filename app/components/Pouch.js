// The signature object. The fill is a reading: the test stock put in for you, against the amount that earns the holder price.
const BAG='M44 18h72c2 20 34 34 34 68 0 30-30 50-70 50S10 116 10 86c0-34 32-48 34-68z';
import {useId} from 'react';
export function Pouch({amount=0,level=0.01,label,size=148}){
  const full=level*3, part=Math.min(1,full?amount/full:0), top=134-part*112, mark=134-(1/3)*112;
  const id='pouch'+useId().replace(/\W/g,'');
  return (
    <svg className="pouch" viewBox="0 0 160 146" width={size} height={size*146/160} role="img" aria-label={label}>
      <clipPath id={id}><path d={BAG}/></clipPath>
      <path d={BAG} className="pouch-bag"/>
      <g clipPath={`url(#${id})`}>
        <rect className="pouch-fill" x="0" width="160" height="150" style={{transform:`translateY(${amount>0?top:146}px)`}}/>
        {level>0&&<path d={`M0 ${mark}H160`} className="pouch-mark"/>}
      </g>
      <path d={BAG} className="pouch-rim"/>
      <path d="M38 18h84" className="pouch-lip"/>
    </svg>
  );
}
