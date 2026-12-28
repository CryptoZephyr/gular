import {route,wallet,passFor,Refuse} from '../../../lib/server.mjs';
const RIGHT=[1,0];
export const POST=route(async({body})=>{
  const owner=wallet(body.wallet), a=body.answers;
  if(!Array.isArray(a)||a.length!==RIGHT.length)throw new Refuse('Answer both questions');
  const wrong=RIGHT.flatMap((r,i)=>a[i]===r?[]:[i]);
  return Response.json(wrong.length?{passed:false,wrong}:{passed:true,pass:passFor(owner)});
});
