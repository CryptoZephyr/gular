import {G,route,Refuse} from '../../../lib/server.mjs';
export const POST=route(async({body})=>{
  if(typeof body.tx!=='string'||body.tx.length>2000)throw new Refuse('Not a transaction');
  return Response.json(await G.relay(body.tx,{lastValidBlockHeight:Number(body.lastValidBlockHeight)||0,record:!!body.record}));
});
