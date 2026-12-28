import {G,route} from '../../../lib/server.mjs';
export const dynamic='force-dynamic';
let hit=null;   // reading every coin is a few calls to a public node, so one answer serves everyone for 10 seconds
export const GET=route(async({request})=>{
  if(!hit||Date.now()-hit.at>10000||new URL(request.url).searchParams.get('fresh')&&Date.now()-hit.at>2000) hit={at:Date.now(),coins:await G.board()};
  return Response.json({coins:hit.coins});
});
