// Browser only. The guest wallet is a real devnet keypair kept in this browser. It only ever holds test money.
import {Keypair,VersionedTransaction} from '@solana/web3.js';
const KEY='gular.guest';
export const loadGuest=()=>{ try{ const s=localStorage.getItem(KEY); return s?Keypair.fromSecretKey(Uint8Array.from(JSON.parse(s))):null }catch{ return null } };
export const makeGuest=()=>{ const k=Keypair.generate(); localStorage.setItem(KEY,JSON.stringify([...k.secretKey])); return k };
export const passKey=owner=>'gular.lesson2.'+owner;
export async function api(path,body){
  const r=await fetch('/api/'+path,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'})
    .catch(()=>{ throw Error('The server could not be reached. Check your connection.') });
  const j=await r.json().catch(()=>({error:'The server did not answer'}));
  if(!r.ok||(j.error&&!j.signature))throw Error(j.error||'Something went wrong');
  return j;
}
export function signBase64(keypair,b64){
  const tx=VersionedTransaction.deserialize(Uint8Array.from(atob(b64),c=>c.charCodeAt(0)));
  tx.sign([keypair]);
  return btoa(String.fromCharCode(...tx.serialize()));
}
export const explorer=s=>`https://explorer.solana.com/tx/${s}?cluster=devnet`;
export const address=a=>`https://explorer.solana.com/address/${a}?cluster=devnet`;
export const dollars=stock=>'$'+(stock*100).toFixed(2);     // test price: 1 test stock is $100
export const stock=x=>(Math.abs(x)<0.00005?0:x).toLocaleString('en-US',{maximumFractionDigits:4,minimumFractionDigits:x>=0.00005&&x<1?4:0});

// receipts: a short list per wallet, newest first
const receiptKey=owner=>'gular.receipts.'+owner;
export const receipts=owner=>{ try{ return JSON.parse(localStorage.getItem(receiptKey(owner)))||[] }catch{ return [] } };
export const addReceipt=(owner,text,signature)=>{ try{ localStorage.setItem(receiptKey(owner),JSON.stringify([{text,signature,at:Date.now()},...receipts(owner).filter(r=>r.signature!==signature)].slice(0,20))) }catch{} };
