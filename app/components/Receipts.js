'use client';
import {useEffect,useState} from 'react';
import {explorer,receipts} from '../lib/client.js';

// what happened, kept after the page is left. The list lives in this browser, the records it opens live on devnet
export function Receipts({owner,tick}){
  const [list,setList]=useState([]);
  useEffect(()=>setList(owner?receipts(owner):[]),[owner,tick]);
  if(!list.length)return null;
  return (<section className="card receipts" aria-labelledby="receipts">
    <h2 id="receipts">Your receipts</h2>
    <p className="fine">This list is saved in this browser. Each line opens its record on devnet.</p>
    <ul>{list.map(r=><li key={r.signature}>
      <span>{r.text}<small>{new Date(r.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}</small></span>
      <a href={explorer(r.signature)} target="_blank" rel="noreferrer">See it</a>
    </li>)}</ul>
  </section>);
}
