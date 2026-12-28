import {G,route,wallet,shopId,Refuse} from '../../../lib/server.mjs';
export const POST=route(async({body})=>{
  const id=Number(body.id); if(!Number.isInteger(id)||id<1||id>8)throw new Refuse('No such waiting coin');
  return Response.json(await G.claim({shopId:shopId(body.shopId),customer:wallet(body.wallet),id}));
});
