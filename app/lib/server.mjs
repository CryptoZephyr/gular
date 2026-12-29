// Server only. Holds the connection and the server's keys, which come from the environment and never reach the browser.
import {Connection,PublicKey} from '@solana/web3.js';
import {createHmac,timingSafeEqual} from 'crypto';
import {gular} from './chain.mjs';
import deployed from '../config/devnet.json';
import SHOPS from '../config/shops.json';

// local testing points the site at the simulator's addresses
const chain=process.env.GULAR_CONFIG?JSON.parse(process.env.GULAR_CONFIG):deployed;
const cfg={...chain,shops:Object.fromEntries(Object.entries(chain.shops).filter(([id])=>SHOPS[id]))};
const DEVNET_GENESIS='EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
const conn=new Connection(process.env.RPC_URL||'https://api.devnet.solana.com','confirmed');
export const G=gular(conn,cfg,process.env);
export {SHOPS};

let checked;    // devnet only: refuse to do anything on another cluster
const devnetOnly=()=>checked??=conn.getGenesisHash().then(g=>{ if(g!==DEVNET_GENESIS)throw Error('This server only works on Solana devnet') }).catch(e=>{checked=null; throw e});

export class Refuse extends Error{ constructor(message,status=400){super(message); this.status=status} }
export const wallet=x=>{ try{ const k=new PublicKey(x); if(PublicKey.isOnCurve(k.toBytes()))return k.toBase58() }catch{} throw new Refuse('That is not a wallet address') };
export const shopId=x=>{ if(typeof x==='string'&&Object.hasOwn(SHOPS,x))return x; throw new Refuse('No such shop') };

// wraps a route: checks the cluster, reads the body and turns any error into one short sentence
export function route(fn){
  return async request=>{
    try{ await devnetOnly();
      const body=request.method==='POST'?await request.json().catch(()=>{throw new Refuse('Send JSON')}):null;
      return await fn({request,body}) }
    catch(e){ // only our own short sentences reach the screen. A library's complaint about a reply from devnet does not
      const known=e instanceof Refuse||e.name!=='StructError'&&/^[A-Z][^{\n]{3,140}$/.test(e.message||'');
      if(!known)console.error(e.message);
      return Response.json({error:known?e.message:'Devnet did not answer properly. Try again in a moment.'},{status:e.status||(known?400:502)}) } } }

// ---- the lesson pass: proof that this server saw this wallet answer right ----
const mac=s=>createHmac('sha256',process.env.SESSION_SECRET||'').update(s).digest('hex');
export const passFor=owner=>{ if(!process.env.SESSION_SECRET)throw Error('The server is missing SESSION_SECRET'); return mac('lesson2:'+owner) };
export const hasPass=(owner,pass)=>{ if(typeof pass!=='string'||pass.length!==64||!process.env.SESSION_SECRET)return false; return timingSafeEqual(Buffer.from(pass),Buffer.from(passFor(owner))) };
