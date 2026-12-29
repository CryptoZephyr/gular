// gular_rewards_pot: rewards.c plus a safety pot.
// Promise: swap back through this program and you get at least the stock that was put in for you.
//   record  ["cust", coin account]: coin account(32) mint(32) put_in(8) coins(8) one per customer coin account
//   gate    ["gate", mint]: shop(32) mint(32) pool(32) open(8) pot(32) B(8) T(8) floor(8) bump(8)
//   B = all stock put in for coins still held, T = those coins, floor = worst price the curve can pay per coin (Q40, after fee)
//   rule kept after every step:  pot >= B - T*floor
#include "sol.h"
#define SWAP2_HOOK 0x97c2e61828995db7ULL
// Gular's lesson key. Only the public half, fixed when the program is built (build.sh turns LESSON_KEY into these four words)
#if !defined(LESSON0) || !defined(LESSON1) || !defined(LESSON2) || !defined(LESSON3)
#error "build with build.sh and LESSON_KEY set to Gular's lesson public key"
#endif
#define ISLESSON(a) KEYIS(a,LESSON0,LESSON1,LESSON2,LESSON3)
#define ISDBC(a) (KEYIS(a,0xb7b1f724a50c6009ULL,0x33a03a97c3b1ccd6ULL,0xb5c91c60da03190dULL,0x49d1cab462c6e3deULL))
#define GATE_LEN 192   // + waiting(8): stock set aside for unclaimed rewards, limit(8): 90% of the stock that completes the curve, extra(8): most pot a reward can need, per 2^30
#define U(p) (*(u64*)(p))
#define G_OPEN(g) U((g)->data+96)
#define G_POT(g) ((g)->data+104)
#define G_B(g) U((g)->data+136)
#define G_T(g) U((g)->data+144)
#define G_FL(g) U((g)->data+152)
#define G_BUMP(g) U((g)->data+160)
#define G_WAIT(g) U((g)->data+168)
#define G_LIMIT(g) U((g)->data+176)
#define G_EXTRA(g) U((g)->data+184)
#define TERMS_LEN 152
#define PEND_LEN 152
INL u64 now(void){ u64 c[5]; sol_get_clock_sysvar(c); return c[4]; }
#define NOINL static __attribute__((noinline))
INL void mul(u64 a,u64 b,u64*hi,u64*lo){ u64 al=a&0xffffffff,ah=a>>32,bl=b&0xffffffff,bh=b>>32; u64 p0=al*bl,p1=al*bh,p2=ah*bl,p3=ah*bh; u64 mid=(p0>>32)+(p1&0xffffffff)+(p2&0xffffffff); *lo=(p0&0xffffffff)|(mid<<32); *hi=p3+(p1>>32)+(p2>>32)+(mid>>32); }
// floor(a*b/c); *rem tells if it was exact. Needs a*b/c < 2^64.
INL u64 muldiv(u64 a,u64 b,u64 c,u64*rem){ u64 h,l; mul(a,b,&h,&l); if(h==0){ *rem=l%c; return l/c; } u64 q=0,r=h; for(int i=0;i<64;i++){ u64 top=r>>63; r=(r<<1)|(l>>63); l<<=1; q<<=1; if(top||r>=c){r-=c;q|=1;} } *rem=r; return q; }
INL u64 floor_value(u64 coins,u64 fl){ u64 h,l; mul(coins,fl,&h,&l); return (h<<24)|(l>>40); }  // coins*floor/2^40, rounded down
INL u64 need(Acc*g){ u64 v=floor_value(G_T(g),G_FL(g)); return (G_B(g)>v?G_B(g)-v:0)+G_WAIT(g); }
// customer sold some coins straight on Meteora: shrink the record (and the totals) to the coins really left
INL void sync(Acc*g,Acc*r,u64 bal){ u64 b=U(r->data+64),t=U(r->data+72); if(bal>=t) return; u64 rem,nb=bal?muldiv(b,bal,t,&rem):0; if(bal&&rem) nb++; G_B(g)-=b-nb; G_T(g)-=t-bal; U(r->data+64)=nb; U(r->data+72)=bal; }
INL u64 pay(Acc*tok,Acc*from,Acc*mint,Acc*to,Acc*auth,u64 amt,const Seed*ss,u64 ns){ // transfer_checked
  if(!KEYEQ(tok->key,from->owner)) return 7009; u64 dd[3]; u8*d=(u8*)dd+7; d[0]=12; U(d+1)=amt; d[9]=mint->data[44];
  Meta m[4]; m[0].key=(u64)from->key;m[0].writable=1;m[0].signer=0; m[1].key=(u64)mint->key;m[1].writable=0;m[1].signer=0; m[2].key=(u64)to->key;m[2].writable=1;m[2].signer=0; m[3].key=(u64)auth->key;m[3].writable=0;m[3].signer=1;
  Info i[5]; info(&i[0],from);info(&i[1],mint);info(&i[2],to);info(&i[3],auth);info(&i[4],tok); Ix x; x.program=(u64)tok->key;x.metas=(u64)m;x.nmetas=4;x.data=(u64)d;x.len=10; return sol_invoke_signed_c(&x,i,5,ss,ns); }
#define AMT(a) U((a)->data+64)
// holder perk: what this customer pays. Counts the stock put in for them that they still hold, not coins, and not rewards that are still waiting
INL u64 perk(Acc*g,Acc*t,Acc*rec,Acc*coin,Acc*cu,u8*pid,u64*price){ u64 rem;
  if(!U(t->data+136)||!U(t->data+144)) return 7050;
  if(coin->len<165||!KEYEQ(coin->data,g->data+32)||!KEYEQ(coin->data+32,cu->key)) return 7051;
  if(!KEYEQ(rec->owner,pid)||rec->len!=80||!KEYEQ(rec->data,coin->key)||!KEYEQ(rec->data+32,g->data+32)) return 7008;
  sync(g,rec,AMT(coin)); if(U(rec->data+64)<U(t->data+136)) return 7052;
  *price-=muldiv(*price,U(t->data+144),10000,&rem); return 0; }
// empty the record before giving the rent back, so sending SOL to it in the same transaction can't bring it back to life
INL void closepend(Acc*p,Acc*to){ for(int i=0;i<PEND_LEN/8;i++) U(p->data+8*i)=0; *to->lamports+=*p->lamports; *p->lamports=0; }
#ifdef POOL_CHECKOUT
// EXPERIMENT, not deployed. One purchase signed only by the buyer: most of the payment goes to the shop, a slice buys stock
// through the shop's chosen Meteora DAMM v2 pool, and the stock is set aside as a waiting reward that the usual claim delivers.
// terms when a pool is set: unused(32) = the pool, rate = slice per 1,000,000 of the payment, max_bonus = most stock a
// reward may get per 1,000,000 of slice (so a pool pushed off its price can't hand out cheap stock)
#define ISDAMM(a) KEYIS(a,0x9c157a6535212d09ULL,0x8edb706ab6d4872bULL,0x20af6af79f385297ULL,0xed5af9383a06ed6cULL)
#define HASPOOL(t) (U((t)->data+64)|U((t)->data+72)|U((t)->data+80)|U((t)->data+88))
// 0 gate 1 shop 2 terms 3 waiting reward 4 customer(s) 5 customer's payment account 6 shop's payment account 7 payment mint 8 its program
// 9 pot 10 stock mint 11 its program 12 system 13 curve pool, then the stock pool's: 14 program 15 authority 16 pool 17 vault A 18 vault B 19 event authority
// | tag, price, min_stock, window, id, rent, 1 if the payment token is the pool's token A
NOINL u64 open_checkout(Acc*a,u64 n,u8*d,u64 l,u8*pid){
  if(n!=20||l<56) FAIL(7103); Acc*g=&a[0],*t=&a[2],*p=&a[3],*cu=&a[4],*from=&a[5],*to=&a[6],*pot=&a[9];
  u64 price=U(d+8),rem; if(!cu->signer) FAIL(7035);
  if(!KEYEQ(t->owner,pid)||t->len!=TERMS_LEN||!KEYEQ(t->data,g->data+32)) FAIL(7030);
  if(!HASPOOL(t)||!KEYEQ(a[16].key,t->data+64)||!ISDAMM(a[14].key)||!ISDAMM(a[16].owner)) FAIL(7054);   // only the pool the shop chose
  if(U(t->data+128)!=U(d+24)) FAIL(7041);
  if(!KEYEQ(to->key,t->data+32)) FAIL(7034); if(KEYEQ(from->key,to->key)) FAIL(7037); if(!KEYEQ(a[7].key,to->data)) FAIL(7015);
  if(!KEYEQ(pot->key,G_POT(g))) FAIL(7007); if(!KEYEQ(a[13].key,g->data+64)) FAIL(7004); if(!KEYEQ(a[10].key,pot->data)) FAIL(7015);
  u64 slice=muldiv(price,U(t->data+96),1000000ULL,&rem); if(!slice||slice>=price) FAIL(7055);
  // buy stock with the slice. It lands straight in the pot, and only what really arrives counts
  u64 q0=AMT(pot); u64 aisp=U(d+48);
  { Meta m[14]; Info inf[14]; Acc*mA=aisp?&a[7]:&a[10],*mB=aisp?&a[10]:&a[7],*pA=aisp?&a[8]:&a[11],*pB=aisp?&a[11]:&a[8];
    Acc*v[14]={&a[15],&a[16],from,pot,&a[17],&a[18],mA,mB,cu,pA,pB,&a[14],&a[19],&a[14]};
    for(int i=0;i<14;i++){ m[i].key=(u64)v[i]->key; m[i].writable=i>=1&&i<=5; m[i].signer=i==8; info(&inf[i],v[i]); }
    u64 w[3]; w[0]=0xc88775e1919ec6f8ULL; w[1]=slice; w[2]=0;
    Ix ix; ix.program=(u64)a[14].key; ix.metas=(u64)m; ix.nmetas=14; ix.data=(u64)w; ix.len=24; u64 r=sol_invoke_signed_c(&ix,inf,14,(Seed*)0,0); if(r) return r; }
  u64 got=AMT(pot)-q0; if(got<=4) FAIL(7017);
  // reward plus the most the pot could need for it, out of the stock that arrived
  u64 amt=muldiv(got-4,1ULL<<30,(1ULL<<30)+G_EXTRA(g),&rem),extra=got-amt;
  u64 cap=muldiv(slice,U(t->data+112),1000000ULL,&rem); if(amt>cap){ amt=cap; extra=muldiv(amt,G_EXTRA(g),1ULL<<30,&rem)+4; }   // the rest stays in the pot as spare
  if(!amt||amt<U(d+16)) FAIL(7017);
  u64 r=create_pda_id(cu,p,&a[12],pid,0x646e6570ULL,4,cu->key,U(d+32),8,PEND_LEN,U(d+40)); if(r) return r;
  u64 p0=AMT(to); r=pay(&a[8],from,&a[7],to,cu,price-slice,(Seed*)0,0); if(r) return r; if(AMT(to)-p0!=price-slice) FAIL(7037);
  G_WAIT(g)+=amt+extra; if(U(a[13].data+240)+G_WAIT(g)>=G_LIMIT(g)) FAIL(7018);
  u8*w=p->data; cpy32(w,cu->key); cpy32(w+32,g->data+32); cpy32(w+64,a[7].key); U(w+96)=price; U(w+104)=amt; U(w+112)=extra; U(w+120)=now()+U(t->data+128); U(w+136)=U(d+32);
  U(w+144)=1; return 0;    // 1: the buyer paid this record's rent and gets it back
}
#endif
u64 entrypoint(u8*in){
  Acc a[33]; u8*d,*pid; u64 l; u64 r=parse(in,a,33,&d,&l,&pid); if(r) FAIL(7100);
  u64 n=U(in); if(l<8) FAIL(7101); u64 tag=U(d); Acc*g=&a[0];
  if(tag==1) FAIL(7104); // no reward without a payment. Only checkout (5) and claim (9) turn into a reward further down
  if(tag==0){ // init: 0 shop(s) 1 mint(s) 2 gate 3 pool 4 system 5 config 6 pot | tag, rent, bump
    if(n!=7||l<17||!a[0].signer||!a[1].signer) FAIL(7102); Acc*c=&a[5],*p=&a[3],*pot=&a[6];
    if(!ISDBC(p->owner)||!ISDBC(c->owner)||p->len!=424||c->len<1048||!KEYEQ(p->data+72,c->key)||!KEYEQ(p->data+136,a[1].key)) FAIL(7010);
    // the floor only holds with a flat fee taken in stock, and with nobody able to mint coins
    if(U(c->data+112)||U(c->data+120)||U(c->data+128)||c->data[136]||c->data[232]) FAIL(7011);
    if(c->data[246]!=1) FAIL(7012);
    if(pot->len<165||!KEYEQ(pot->data,c->data+8)||!KEYEQ(pot->data+32,a[2].key)||*(u32*)(pot->data+72)||*(u32*)(pot->data+129)||KEYIS(pot->owner,0,0,0,0)) FAIL(7013);
    u64 s=(U(c->data+392)>>32)|(U(c->data+400)<<32),h,lo; if(U(c->data+400)>>32) FAIL(7014); mul(s,s,&h,&lo); if(h>>24) FAIL(7014); u64 px=(h<<40)|(lo>>24),rem; // start price, Q40
    u64 fee=U(c->data+104); u64 cut=muldiv(px,fee,1000000000ULL,&rem)+1; if(px<=cut) FAIL(7014);
    r=create_pda(&a[0],&a[2],&a[4],pid,0x65746167ULL,4,a[1].key,d[16],GATE_LEN,U(d+8)); if(r) return r; g=&a[2];
    cpy32(g->data,a[0].key); cpy32(g->data+32,a[1].key); cpy32(g->data+64,p->key); cpy32(G_POT(g),pot->key); G_FL(g)=px-cut; G_BUMP(g)=d[16]; G_LIMIT(g)=U(c->data+264)/10*9;
    // the worst a waiting reward can turn into: bought at the curve's top price. Set that much extra aside at checkout, so a claim never needs the shop
    u64 top=0; for(int i=0;i<20;i++){ u8*q=c->data+408+32*i; if(!(U(q+16)|U(q+24))) break; if(U(q+8)>>32){top=0;break;} u64 z=(U(q)>>32)|(U(q+8)<<32); mul(z,z,&h,&lo); top=h>>24?0:(h<<40)|(lo>>24); }
    G_EXTRA(g)=top?(1ULL<<30)-muldiv(muldiv(G_FL(g),1000000000ULL-fee,1000000000ULL,&rem),1ULL<<30,top+1,&rem):1ULL<<30; return 0;
  }
  if(!KEYEQ(g->owner,pid)||g->len!=GATE_LEN) FAIL(7001);
  if(G_OPEN(g)) FAIL(7006);
#ifdef POOL_CHECKOUT
  if(tag==10) return open_checkout(a,n,d,l,pid);
#endif
  u64 t0=0x65746167ULL; u8 gb=(u8)G_BUMP(g); Seed gs[3],gss; gs[0].addr=(u64)&t0;gs[0].len=4;gs[1].addr=(u64)(g->data+32);gs[1].len=32;gs[2].addr=(u64)&gb;gs[2].len=1;gss.addr=(u64)gs;gss.len=3;
  if(tag==6){ // shop sets its checkout terms: 0 gate 1 shop(s) 2 terms 3 shop's payment account 4 system | tag, rate, bonus_rate, max_bonus, bonuses_left, window, level, discount, rent
    // terms ["shop",mint]: mint(32) pay(32) unused(32) rate(8) bonus_rate(8) max_bonus(8) left(8) window(8, seconds) level(8) discount(8, 1/10000). Rates are raw stock per 1,000,000 raw payment
#ifdef POOL_CHECKOUT
    if((n!=5&&n!=6)||(n==6&&!ISDAMM(a[5].owner))||l<72||U(d+40)>90*86400ULL||U(d+56)>=10000||!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); Acc*t=&a[2];
#else
    if(n!=5||l<72||U(d+40)>90*86400ULL||U(d+56)>=10000||!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); Acc*t=&a[2];
#endif
    if(t->len==0){ r=create_pda(&a[1],t,&a[4],pid,0x706f6873ULL,4,g->data+32,0,TERMS_LEN,U(d+64)); if(r) return r; t->len=TERMS_LEN; cpy32(t->data,g->data+32); }
    else if(!KEYEQ(t->owner,pid)||t->len!=TERMS_LEN||!KEYEQ(t->data,g->data+32)) FAIL(7030);
    if(a[3].len<165||!KEYEQ(a[3].data+32,a[1].key)) FAIL(7034);
#ifdef POOL_CHECKOUT
    if(n==6) cpy32(t->data+64,a[5].key); else for(int i=0;i<4;i++) U(t->data+64+8*i)=0;
#endif
    cpy32(t->data+32,a[3].key); for(int i=0;i<7;i++) U(t->data+96+8*i)=U(d+8+8*i); return 0; }
  u64 spend=l>=16?U(d+8):0,claim=0;
  if(tag==5){ // checkout: the 25 reward accounts, then 25 terms 26 customer(s) 27 customer's payment account 28 shop's payment account 29 payment mint 30 its token program, and with a bonus 31 lesson key(s) 32 bonus marker
              // | tag, price, min_out, mode, max_lock, rent, bump and padding, marker rent, perk 0 or 1, most to pay
    if((n!=31&&n!=33)||l<80) FAIL(7103); Acc*t=&a[25],*cu=&a[26],*from=&a[27],*to=&a[28]; u64 price=spend,rem;
    if(!KEYEQ(t->owner,pid)||t->len!=TERMS_LEN||!KEYEQ(t->data,g->data+32)) FAIL(7030);          // another shop's terms
#ifdef POOL_CHECKOUT
    if(HASPOOL(t)) FAIL(7054);
#endif
    if(!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); if(!cu->signer) FAIL(7035); if(a[7].len<165||!KEYEQ(a[7].data+32,cu->key)) FAIL(7036);  // coins go to the one who pays
    if(!KEYEQ(to->key,t->data+32)) FAIL(7034); if(KEYEQ(from->key,to->key)) FAIL(7037);     // paid to the shop, by someone else
    if(U(d+64)){ r=perk(g,t,&a[23],&a[7],cu,pid,&price); if(r) return r; } if(price>U(d+72)) FAIL(7053); // the customer signed for this much at most
    if(U(t->data+128)) FAIL(7040);  // this shop takes returns: the reward has to wait
    spend=muldiv(price,U(t->data+96),1000000ULL,&rem);
    if(n==33){ if(!a[31].signer||!ISLESSON(a[31].key)) FAIL(7031);                  // no lesson, or forged
      if(a[23].len) FAIL(7038);                                                            // not a first purchase here
      if(KEYEQ(a[32].owner,pid)) FAIL(7032);                                               // this wallet already used its bonus
      if(!U(t->data+120)) FAIL(7033); U(t->data+120)--;                                    // shop's cap used up
      u64 bonus=muldiv(price,U(t->data+104),1000000ULL,&rem); if(bonus>U(t->data+112)) bonus=U(t->data+112); spend+=bonus;
      r=create_pda(&a[1],&a[32],&a[24],pid,0x64657375ULL,4,cu->key,0,8,U(d+56)); if(r) return r; }
    u64 p0=AMT(to); r=pay(&a[30],from,&a[29],to,cu,price,(Seed*)0,0); if(r) return r; if(AMT(to)-p0!=price) FAIL(7037);
    tag=1; n=25; }
  // waiting reward ["pend",customer,id]: customer(32) mint(32) pay mint(32) price(8) stock(8) extra(8) ready_at(8) bonus(8) id(8) spare(8)
  if(tag==7){ // checkout at a shop that takes returns: 0 gate 1 shop(s) 2 terms 3 waiting reward 4 customer(s) 5 customer's payment account 6 shop's payment account 7 payment mint 8 its program
              // 9 shop's stock account 10 pot 11 stock mint 12 its program 13 system 14 pool, and either 15 lesson key(s) 16 bonus marker, or for the perk 15 customer's record 16 their coin account | tag, price, min_stock, window, id, rent, marker rent, perk 0 or 1, most to pay
    if((n!=15&&n!=17)||l<72) FAIL(7103); Acc*t=&a[2],*p=&a[3],*cu=&a[4],*to=&a[6],*pot=&a[10]; u64 price=U(d+8),rem,amt,bonus=0;
    if(!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); if(!cu->signer) FAIL(7035);
    if(!KEYEQ(t->owner,pid)||t->len!=TERMS_LEN||!KEYEQ(t->data,g->data+32)) FAIL(7030);
    if(!U(t->data+128)||U(t->data+128)!=U(d+24)) FAIL(7041);                              // the wait the customer signed for
#ifdef POOL_CHECKOUT
    if(HASPOOL(t)) FAIL(7054);
#endif
    if(!KEYEQ(to->key,t->data+32)) FAIL(7034); if(KEYEQ(a[5].key,to->key)) FAIL(7037); if(!KEYEQ(pot->key,G_POT(g))) FAIL(7007); if(!KEYEQ(a[14].key,g->data+64)) FAIL(7004);
    if(!KEYEQ(a[11].key,pot->data)||!KEYEQ(a[9].data+32,a[1].key)) FAIL(7015);
    u64 hold=U(d+56); if(hold){ if(n!=17) FAIL(7103); r=perk(g,t,&a[15],&a[16],cu,pid,&price); if(r) return r; } if(price>U(d+64)) FAIL(7053);
    amt=muldiv(price,U(t->data+96),1000000ULL,&rem);
    if(n==17&&!hold){ if(!a[15].signer||!ISLESSON(a[15].key)) FAIL(7031); if(KEYEQ(a[16].owner,pid)) FAIL(7032); if(!U(t->data+120)) FAIL(7033); U(t->data+120)--;
      bonus=muldiv(price,U(t->data+104),1000000ULL,&rem); if(bonus>U(t->data+112)) bonus=U(t->data+112); amt+=bonus;
      r=create_pda(&a[1],&a[16],&a[13],pid,0x64657375ULL,4,cu->key,0,8,U(d+48)); if(r) return r; }
    if(!amt||amt<U(d+16)) FAIL(7017); u64 extra=muldiv(amt,G_EXTRA(g),1ULL<<30,&rem)+4;
    r=create_pda_id(&a[1],p,&a[13],pid,0x646e6570ULL,4,cu->key,U(d+32),8,PEND_LEN,U(d+40)); if(r) return r;
    u64 p0=AMT(to),q0=AMT(pot); r=pay(&a[8],&a[5],&a[7],to,cu,price,(Seed*)0,0); if(r) return r; if(AMT(to)-p0!=price) FAIL(7037);
    r=pay(&a[12],&a[9],&a[11],pot,&a[1],amt+extra,(Seed*)0,0); if(r) return r; if(AMT(pot)-q0!=amt+extra) FAIL(7020);
    G_WAIT(g)+=amt+extra; if(U(a[14].data+240)+G_WAIT(g)>=G_LIMIT(g)) FAIL(7018);         // every waiting reward must still fit in the curve
    u8*w=p->data; cpy32(w,cu->key); cpy32(w+32,g->data+32); cpy32(w+64,a[7].key); U(w+96)=price; U(w+104)=amt; U(w+112)=extra; U(w+120)=now()+U(t->data+128); U(w+128)=bonus; U(w+136)=U(d+32); return 0; }
  if(tag==8){ // refund, all or part: 0 gate 1 shop(s) 2 waiting reward 3 pot 4 shop's stock account 5 stock mint 6 its program 7 shop's payment account 8 customer's payment account 9 payment mint 10 its program 11 terms | tag, usdc
#ifdef POOL_CHECKOUT
    if((n!=12&&n!=13)||l<16) FAIL(7103); Acc*p=&a[2],*pot=&a[3],*to=&a[8]; u8*w=p->data; u64 x=U(d+8),rem;
#else
    if(n!=12||l<16) FAIL(7103); Acc*p=&a[2],*pot=&a[3],*to=&a[8]; u8*w=p->data; u64 x=U(d+8),rem;
#endif
    if(!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); if(!KEYEQ(p->owner,pid)||p->len!=PEND_LEN||!KEYEQ(w+32,g->data+32)) FAIL(7042); if(!KEYEQ(pot->key,G_POT(g))) FAIL(7007);
    if(now()>=U(w+120)) FAIL(7043);                                                       // window over: the reward is the customer's
    if(!x||x>U(w+96)) FAIL(7044);
    // the same coin the customer paid with, held by the real token program, back to that customer
    if(!KEYEQ(a[9].key,w+64)||!KEYEQ(a[9].owner,a[10].key)||!KEYEQ(to->owner,a[9].owner)||to->len<165||!KEYEQ(to->data,w+64)||!KEYEQ(to->data+32,w)) FAIL(7045);
    if(!KEYEQ(a[11].owner,pid)||a[11].len!=TERMS_LEN||!KEYEQ(a[11].data,g->data+32)) FAIL(7030); if(!KEYEQ(a[5].key,pot->data)) FAIL(7015);
    u64 p0=AMT(to),all=x==U(w+96),b1=all?U(w+104):muldiv(U(w+104),x,U(w+96),&rem),b2=all?U(w+112):muldiv(U(w+112),x,U(w+96),&rem);
    r=pay(&a[10],&a[7],&a[9],to,&a[1],x,(Seed*)0,0); if(r) return r; if(AMT(to)-p0!=x) FAIL(7037);
    U(w+96)-=x; U(w+104)-=b1; U(w+112)-=b2; G_WAIT(g)-=b1+b2; if(b1+b2){ r=pay(&a[6],pot,&a[5],&a[4],g,b1+b2,&gss,1); if(r) return r; }
#ifdef POOL_CHECKOUT
    if(all){ Acc*back=&a[1]; if(U(w+144)){ if(n!=13||!KEYEQ(a[12].key,w)) FAIL(7045); back=&a[12]; } if(U(w+128)) U(a[11].data+120)++; closepend(p,back); } return 0; }
#else
    if(all){ if(U(w+128)) U(a[11].data+120)++; closepend(p,&a[1]); } return 0; }
#endif
  if(tag==9){ // claim, sent by anyone, coins go to the customer: the 25 reward accounts with the sender at 1, the pot as the stock account and the gate as the payer, then 25 waiting reward 26 shop | tag, -, -, mode 0, -, record rent
    if(n!=27||l<49) FAIL(7103); Acc*p=&a[25]; u8*w=p->data; if(!KEYEQ(p->owner,pid)||p->len!=PEND_LEN||!KEYEQ(w+32,g->data+32)||!U(w+104)) FAIL(7042);
#ifdef POOL_CHECKOUT
    if(now()<U(w+120)) FAIL(7046); if(!KEYEQ(a[26].key,U(w+144)?w:g->data)) FAIL(7002);
#else
    if(now()<U(w+120)) FAIL(7046); if(!KEYEQ(a[26].key,g->data)) FAIL(7002);
#endif
    if(a[7].len<165||!KEYEQ(a[7].data+32,w)) FAIL(7036);
    { volatile u64 at[4]; at[0]=0xf189244e8f25978cULL; at[1]=0x830d8e1429103dbbULL; at[2]=0x8410ffda99135a0bULL; at[3]=0x59f8e9dbd87b8e04ULL; u64 f[4]; u8 b; Seed s[3]; s[0].addr=(u64)w;s[0].len=32;s[1].addr=(u64)a[13].key;s[1].len=32;s[2].addr=(u64)a[10].key;s[2].len=32; if(sol_try_find_program_address(s,3,(u8*)at,(u8*)f,&b)||!KEYEQ(f,a[7].key)) FAIL(7036); } // the customer's normal coin account, not one the sender made up
    spend=U(w+104); G_WAIT(g)-=spend+U(w+112); tag=1; n=25; claim=1; }
  if(tag==1||tag==2){ // 1 reward, from checkout or claim only: 0 gate 1 shop 2 dbc | 15 DBC | 4 hook | 22 pot 23 record 24 system | tag, amount, min_out, mode, max_lock, rent, bump
                      // 2 swap back: same accounts with the customer at 1, no 24 | tag, coins, min_total, mode
    if(n!=(tag==1?25:24)||l<(tag==1?49:32)) FAIL(7103); Acc*who=&a[1],*pot=&a[22],*rec=&a[23],*src=&a[6],*dst=&a[7];
    if(!who->signer||(tag==1&&!claim&&!KEYEQ(who->key,g->data))) FAIL(7002);
    if(!ISDBC(a[2].key)) FAIL(7003);
    if(!KEYEQ(a[5].key,g->data+64)) FAIL(7004);
    if(!KEYEQ(a[12].key,claim?g->key:who->key)) FAIL(7005);
    if(!KEYEQ(pot->key,G_POT(g))) FAIL(7007);
    Acc*coin=tag==1?dst:src,*stk=tag==1?src:dst;
    if(coin->len<165||stk->len<165||!KEYEQ(coin->data,g->data+32)||!KEYEQ(stk->data,a[11].key)||!KEYEQ(pot->data,a[11].key)||(KEYEQ(stk->key,pot->key)?!claim:claim)) FAIL(7015); // wrong way round, or wrong stock
    if((!claim&&!KEYEQ(stk->data+32,who->key))||(tag==2&&!KEYEQ(coin->data+32,who->key))) FAIL(7016); // someone else's account
    if(tag==1&&rec->len==0){ r=create_pda(who,rec,&a[24],pid,0x74737563ULL,4,coin->key,d[48],80,U(d+40)); if(r) return r; rec->len=80; cpy32(rec->data,coin->key); cpy32(rec->data+32,g->data+32); }
    else if(!KEYEQ(rec->owner,pid)||rec->len!=80) FAIL(7008);
    if(!KEYEQ(rec->data,coin->key)||!KEYEQ(rec->data+32,g->data+32)) FAIL(7008);                  // fake or borrowed record
    sync(g,rec,AMT(coin));
    u64 c0=AMT(coin),s0=AMT(stk); G_OPEN(g)=tag==1;
    { Meta m[19]; Info inf[20];
      for(int i=0;i<19;i++){ m[i].key=(u64)a[3+i].key; m[i].writable=a[3+i].writable&&i<15; m[i].signer=a[3+i].signer; }
      if(claim){ m[9].signer=1; m[9].writable=0; }
      for(int i=0;i<20;i++) info(&inf[i],&a[2+i]);
      u64 w[5]; w[0]=SWAP2_HOOK; w[1]=spend; w[2]=0; u8*t=(u8*)(w+3); t[0]=d[24]; t[1]=1;t[2]=0;t[3]=0;t[4]=0; t[5]=0; t[6]=4;
      Ix ix; ix.program=(u64)a[2].key; ix.metas=(u64)m; ix.nmetas=19; ix.data=(u64)w; ix.len=31; r=claim?sol_invoke_signed_c(&ix,inf,20,&gss,1):sol_invoke_signed_c(&ix,inf,20,(Seed*)0,0); if(r) return r; }
    G_OPEN(g)=0; u64 rem;
    if(tag==1){ u64 in_=s0-AMT(stk),got=AMT(coin)-c0; if(!claim&&got<U(d+16)) FAIL(7017);
      U(rec->data+64)+=in_; U(rec->data+72)+=got; G_B(g)+=in_; G_T(g)+=got;
      if(U(a[5].data+240)+G_WAIT(g)>=G_LIMIT(g)) FAIL(7018);  // never let the curve get near completing
      u64 nd=need(g),have=AMT(pot); if(claim) return nd>have?7020:(closepend(&a[25],&a[26]),0);
      if(nd>have){ if(nd-have>U(d+32)) FAIL(7019); r=pay(&a[14],stk,&a[11],pot,who,nd-have,(Seed*)0,0); if(r) return r; }
      if(AMT(pot)<nd) FAIL(7020); return 0; }
    u64 sold=c0-AMT(coin),got=AMT(stk)-s0,t=U(rec->data+72),b=U(rec->data+64); if(!sold||sold>t) FAIL(7021);
    u64 share=sold==t?b:muldiv(b,sold,t,&rem);
    U(rec->data+64)=b-share; U(rec->data+72)=t-sold; G_B(g)-=share; G_T(g)-=sold;
    u64 top=share>got?share-got:0, nd=need(g),spare=AMT(pot)>nd?AMT(pot)-nd:0; if(top>spare) top=spare; // short by rounding dust only, unless the issuer seized the pot: then pay the curve price, never freeze the exit
    if(got+top<U(d+16)) FAIL(7017);
    if(top) return pay(&a[14],pot,&a[11],stk,g,top,&gss,1); return 0;
  }
  if(tag==3){ // sync, anyone: 0 gate 1 record 2 coin account
    if(n!=3||!KEYEQ(a[1].owner,pid)||a[1].len!=80||!KEYEQ(a[1].data,a[2].key)||!KEYEQ(a[1].data+32,g->data+32)) FAIL(7008);
    u64 bal=0; if(a[2].len){ if(!KEYEQ(a[2].data,g->data+32)) FAIL(7022); bal=AMT(&a[2]); } sync(g,&a[1],bal); return 0; }
  if(tag==4){ // launcher takes spare stock: 0 gate 1 shop(s) 2 pot 3 to 4 stock mint 5 token program | tag, amount
    if(n!=6||l<16||!a[1].signer||!KEYEQ(a[1].key,g->data)) FAIL(7002); if(!KEYEQ(a[2].key,G_POT(g))) FAIL(7007);
    u64 x=U(d+8),have=AMT(&a[2]); if(x>have||have-x<need(g)) FAIL(7023);
    return pay(&a[5],&a[2],&a[4],&a[3],g,x,&gss,1); }
  FAIL(7104);
}
