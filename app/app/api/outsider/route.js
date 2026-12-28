import {G,route,wallet,shopId} from '../../../lib/server.mjs';
export const POST=route(async({body})=>Response.json(await G.outsider({shopId:shopId(body.shopId),customer:wallet(body.wallet)})));
