// the shape of a Gular coin's curve, the same numbers the shop's config uses: the price climbs from 1 to 1.25 stock
// per coin while the first `full` stock goes in, then the curve turns nearly flat so it can never fill up
export const START=1, TOP=1.25;
export function priceAt(stockIn,full){
  const up=Math.sqrt(TOP)-1, x=Math.max(0,stockIn)/full;
  return x<=1?(1+x*up)**2:(Math.sqrt(TOP)*(1+(x-1)/1000/2000))**2;
}
