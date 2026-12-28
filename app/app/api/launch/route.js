import {G,route,wallet,Refuse} from '../../../lib/server.mjs';
import {PRESETS} from '../../../lib/presets.mjs';
// a launch can take a little SOL from the launch fund, so it is limited like the guest money
const PER_ADDRESS=4, seen=new Map();
const text=(x,min,max,pattern,message)=>{ const s=typeof x==='string'?x.trim():''; if(s.length<min||Buffer.byteLength(s)>max||!pattern.test(s))throw new Refuse(message); return s };
export const POST=route(async({request,body})=>{
  const owner=wallet(body.wallet);
  const name=text(body.name,2,32,/^[\p{L}\p{N} .,'&!-]+$/u,'Give the coin a name of 2 to 32 letters or numbers');
  const symbol=text(body.symbol,2,10,/^[A-Z0-9]+$/,'The symbol is 2 to 10 capital letters or numbers');
  for(const k of ['reward','window','off','level']) if(typeof body[k]!=='string'||!Object.hasOwn(PRESETS[k],body[k]))throw new Refuse('Pick one of the choices on the form');
  const ip=(request.headers.get('x-forwarded-for')||'local').split(',')[0].trim(), key=new Date().toISOString().slice(0,10)+ip;
  const cookie=+(request.headers.get('cookie')?.match(/(?:^|; )gular_launches=(\d+)/)?.[1]||0);
  if(cookie>=2||(seen.get(key)||0)>=PER_ADDRESS)throw new Refuse('This visitor has launched enough coins for today',429);
  const out=await G.launch({owner,name,symbol,reward:body.reward,window:body.window,off:body.off,level:body.level});
  if(seen.size>5000)seen.clear(); seen.set(key,(seen.get(key)||0)+1);
  return Response.json(out,{headers:{'set-cookie':`gular_launches=${cookie+1}; Max-Age=86400; Path=/; HttpOnly; SameSite=Strict`}});
});
