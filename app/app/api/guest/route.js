import {G,route,wallet,Refuse} from '../../../lib/server.mjs';
// limits per visitor: a cookie, a count per network address, one funding per wallet (read from the chain),
// and the hard stop, which is what the faucet wallet holds. The counts live in memory and reset with the server
const PER_ADDRESS=5, seen=new Map();
export const POST=route(async({request,body})=>{
  const owner=wallet(body.wallet);
  const ip=(request.headers.get('x-forwarded-for')||'local').split(',')[0].trim(), day=new Date().toISOString().slice(0,10), key=day+ip;
  const cookie=+(request.headers.get('cookie')?.match(/(?:^|; )gular_guests=(\d+)/)?.[1]||0);
  if(cookie>=3||(seen.get(key)||0)>=PER_ADDRESS)throw new Refuse('This visitor has had enough test money for today',429);
  if(seen.size>5000)seen.clear(); seen.set(key,(seen.get(key)||0)+1);
  const r=await G.fundGuest(owner); if(r.error)throw new Refuse(r.error.message);
  return Response.json(r,{headers:{'set-cookie':`gular_guests=${cookie+1}; Max-Age=86400; Path=/; HttpOnly; SameSite=Strict`}});
});
