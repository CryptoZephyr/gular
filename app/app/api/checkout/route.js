import {G,SHOPS,route,wallet,shopId,hasPass} from '../../../lib/server.mjs';
export const POST=route(async({body})=>{
  const id=shopId(body.shopId), owner=wallet(body.wallet);
  // the price comes from the shop's list here, never from the browser
  return Response.json(await G.checkout({shopId:id,customer:owner,price:SHOPS[id].item.price,lessonDone:hasPass(owner,body.pass)}));
});
