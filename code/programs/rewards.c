// gular_rewards: the only door into the curve. The registered shop signs, its stock goes into the
// curve, and the coin goes straight from the curve to the customer.
#include "sol.h"
// gate PDA ["gate",mint]: shop(32) mint(32) pool(32) open(8)
#define SWAP2_HOOK 0x97c2e61828995db7ULL
u64 entrypoint(u8*in){
  Acc a[26]; u8*d,*pid; u64 l; u64 r=parse(in,a,26,&d,&l,&pid); if(r) FAIL(7100);
  u64 n=*(u64*)in; if(l<1) FAIL(7101);
  if(*(u64*)d==0){ // init: 0 shop(signer) 1 mint(signer) 2 gate 3 pool 4 system | tag, rent, bump
    if(n!=5||l<17||!a[0].signer||!a[1].signer) FAIL(7102);
    r=create_pda(&a[0],&a[2],&a[4],pid,0x65746167ULL,4,a[1].key,d[16],104,*(u64*)(d+8)); if(r) return r;
    cpy32(a[2].data,a[0].key); cpy32(a[2].data+32,a[1].key); cpy32(a[2].data+64,a[3].key); return 0;
  }
  if(*(u64*)d==1){ // reward: 0 gate 1 shop 2 dbc | then the 15 DBC accounts, then 4 hook accounts | tag, amount, min_out, mode
    if(n!=22||l<32) FAIL(7103);
    if(!KEYEQ(a[0].owner,pid)||a[0].len!=104) FAIL(7001);           // fake gate
    if(!a[1].signer||!KEYEQ(a[1].key,a[0].data)) FAIL(7002);        // not the registered shop
    if(!KEYIS(a[2].key,0xb7b1f724a50c6009ULL,0x33a03a97c3b1ccd6ULL,0xb5c91c60da03190dULL,0x49d1cab462c6e3deULL)) FAIL(7003);                     // fake curve program
    if(!KEYEQ(a[5].key,a[0].data+64)) FAIL(7004);                   // wrong pool
    if(!KEYEQ(a[12].key,a[1].key)) FAIL(7005);                      // the payer of the stock must be the shop
    u64*open=(u64*)(a[0].data+96); if(*open) FAIL(7006);
    *open=1;
    Meta m[19]; Info inf[20];
    for(int i=0;i<19;i++){ m[i].key=(u64)a[3+i].key; m[i].writable=a[3+i].writable; m[i].signer=a[3+i].signer; }
    // the gate is read-only for everything below us
    for(int i=15;i<19;i++) m[i].writable=0;
    for(int i=0;i<20;i++) info(&inf[i],&a[2+i]);
    u64 w[5]; w[0]=SWAP2_HOOK; w[1]=*(u64*)(d+8); w[2]=*(u64*)(d+16);
    u8*t=(u8*)(w+3); t[0]=d[24]; t[1]=1;t[2]=0;t[3]=0;t[4]=0; t[5]=0; t[6]=4; // mode, 1 slice {TransferHookBase, 4}
    Ix ix; ix.program=(u64)a[2].key; ix.metas=(u64)m; ix.nmetas=19; ix.data=(u64)w; ix.len=31;
    r=sol_invoke_signed_c(&ix,inf,20,(Seed*)0,0); if(r) return r;
    *open=0; return 0;
  }
  FAIL(7104);
}
