// gular_hook: Token-2022 transfer hook that makes the curve one-way.
//   coin going INTO the curve vault (a sale): always allowed, for anyone
//   coin coming OUT of the curve vault: only while the rewards program holds its gate open
//   anything else (wallet to wallet): refused
#include "sol.h"
#define EXECUTE 0x1a66fb4bc5652569ULL  // sha256("spl-transfer-hook-interface:execute")[..8]
// rule PDA ["rule",mint]: mint(32) vault(32) gate(32)
INL int immutable_owner(Acc*t){ // Token-2022 TLV: does this token account have ImmutableOwner (type 7)?
  u64 o=166; for(int i=0;i<8;i++){ if(o+4>t->len) return 0; u32 ty=t->data[o]|(t->data[o+1]<<8), l=t->data[o+2]|(t->data[o+3]<<8);
    if(ty==7) return 1; if(ty==0) return 0; o+=4+l; } return 0; }
u64 entrypoint(u8*in){
  Acc a[10]; u8*d,*pid; u64 l; u64 r=parse(in,a,10,&d,&l,&pid); if(r) FAIL(8100);
  u64 n=*(u64*)in; if(l<8) FAIL(8101);
  if(*(u64*)d==EXECUTE){
    // 0 source 1 mint 2 dest 3 authority 4 extra-metas 5 rule 6 gate
    if(n<7) FAIL(8001);                                    // hook accounts left out
    Acc*rule=&a[5],*gate=&a[6];
    if(!KEYEQ(rule->owner,pid)||rule->len!=96||!KEYEQ(rule->data,a[1].key)) FAIL(8002); // fake rule
    if(KEYEQ(a[2].key,rule->data+32)) return 0;            // sale into the curve
    if(!KEYEQ(a[0].key,rule->data+32)) FAIL(8003);         // wallet to wallet
    if(!KEYEQ(gate->key,rule->data+64)) FAIL(8004);        // fake gate
    if(gate->len<104||*(u64*)(gate->data+96)!=1) FAIL(8005); // buy outside the rewards program
#ifndef ALLOW_SELLABLE_ACCOUNTS
    if(!immutable_owner(&a[2])) FAIL(8006);                // account whose owner could later be changed
#endif
    return 0;
  }
  if(*(u64*)d==1){ // init: 0 payer 1 mint(signer) 2 rule 3 metas 4 vault 5 gate 6 system | tag, rent_rule, rent_metas, bump_rule, bump_metas
    if(n!=7||l<26||!a[1].signer) FAIL(8102);
    u64 rr=*(u64*)(d+8), rm=*(u64*)(d+16);
    r=create_pda(&a[0],&a[2],&a[6],pid,0x656c7572ULL,4,a[1].key,d[24],96,rr); if(r) return r;
    cpy32(a[2].data,a[1].key); cpy32(a[2].data+32,a[4].key); cpy32(a[2].data+64,a[5].key);
    // ["extra-account-metas", mint] is 19 bytes of seed, so do it by hand
    { u64 space=8+4+4+35*2; u64 s1[3]; s1[0]=0x63612d6172747865ULL; s1[1]=0x656d2d746e756f63ULL; s1[2]=0x736174ULL; u8 b=d[25];
      u64 d64[7]; u8*q=(u8*)d64+4; *(u32*)q=0; *(u64*)(q+4)=rm; *(u64*)(q+12)=space; cpy32(q+20,pid);
      Meta m[2]; m[0].key=(u64)a[0].key;m[0].writable=1;m[0].signer=1;m[1].key=(u64)a[3].key;m[1].writable=1;m[1].signer=1;
      Info inf[3]; info(&inf[0],&a[0]);info(&inf[1],&a[3]);info(&inf[2],&a[6]);
      Seed s[3]; s[0].addr=(u64)s1;s[0].len=19;s[1].addr=(u64)a[1].key;s[1].len=32;s[2].addr=(u64)&b;s[2].len=1; Seed ss; ss.addr=(u64)s;ss.len=3;
      Ix ix; ix.program=(u64)a[6].key;ix.metas=(u64)m;ix.nmetas=2;ix.data=(u64)q;ix.len=52;
      r=sol_invoke_signed_c(&ix,inf,3,&ss,1); if(r) return r;
      u8*e=a[3].data; *(u64*)e=EXECUTE; *(u32*)(e+8)=4+35*2; *(u32*)(e+12)=2;
      e+=16; e[0]=0; cpyb(e+1,a[2].key,32); e[33]=0;e[34]=0; e+=35; e[0]=0; cpyb(e+1,a[5].key,32); e[33]=0;e[34]=0;
    }
    return 0;
  }
  FAIL(8103);
}
