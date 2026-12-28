import {G,route,wallet} from '../../../lib/server.mjs';
export const dynamic='force-dynamic';
const recent=new Map();   // a public node is rate limited, so the same question within 3 seconds gets the same answer
export const GET=route(async({request})=>{
  const q=new URL(request.url).searchParams, owner=q.get('wallet')?wallet(q.get('wallet')):null, key=owner||'', now=Date.now();
  const hit=recent.get(key); if(hit&&now-hit.at<3000&&!q.get('fresh'))return Response.json(hit.value);
  const value=await G.state(owner); value.serverTime=Math.floor(now/1000);
  if(recent.size>500)recent.clear(); recent.set(key,{at:now,value});
  return Response.json(value);
});
