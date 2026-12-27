// Minimal Solana C runtime glue (no SDK needed). Constants are little-endian u64 words.
typedef unsigned char u8; typedef unsigned int u32; typedef unsigned long long u64;
#define INL static inline __attribute__((always_inline))
typedef struct { u8 *key,*owner; u64 *lamports; u64 len; u8 *data; u64 rent_epoch; u8 signer,writable,exec; } Acc;
typedef struct { u64 key; u8 writable, signer; } Meta;
typedef struct { u64 program, metas, nmetas, data, len; } Ix;
typedef struct { u64 key,lamports,data_len,data,owner,rent_epoch; u8 signer,writable,exec; } Info;
typedef struct { u64 addr,len; } Seed;
extern u64 sol_try_find_program_address(const Seed*,u64,const u8*,u8*,u8*);
extern u64 sol_get_clock_sysvar(u64*);
extern u64 sol_invoke_signed_c(const Ix*,const Info*,u64,const Seed*,u64);
#define KEYEQ(a,b) (((u64*)(a))[0]==((u64*)(b))[0]&&((u64*)(a))[1]==((u64*)(b))[1]&&((u64*)(a))[2]==((u64*)(b))[2]&&((u64*)(a))[3]==((u64*)(b))[3])
#define KEYIS(a,w0,w1,w2,w3) (((u64*)(a))[0]==w0&&((u64*)(a))[1]==w1&&((u64*)(a))[2]==w2&&((u64*)(a))[3]==w3)
// data areas are 8-aligned at every offset we use for keys
INL void cpy32(u8*d,const u8*s){ for(int i=0;i<4;i++) ((u64*)d)[i]=((const u64*)s)[i]; }
INL void cpyb(u8*d,const u8*s,u64 n){ for(u64 i=0;i<n;i++) ((volatile u8*)d)[i]=s[i]; }
#define FAIL(c) return (u64)(c)   // custom program error c
INL u64 parse(u8*in,Acc*a,u64 max,u8**ixd,u64*ixl,u8**pid){
  u64 n=*(u64*)in; in+=8; if(n>max) return 99;
  for(u64 i=0;i<n;i++){
    if(in[0]!=0xff){ a[i]=a[in[0]]; in+=8; continue; }
    a[i].signer=in[1]; a[i].writable=in[2]; a[i].exec=in[3]; in+=8;
    a[i].key=in; in+=32; a[i].owner=in; in+=32; a[i].lamports=(u64*)in; in+=8;
    u64 l=*(u64*)in; in+=8; a[i].len=l; a[i].data=in; in+=(l+10240+7)&~7ULL; a[i].rent_epoch=*(u64*)in; in+=8;
  }
  *ixl=*(u64*)in; in+=8; *ixd=in; *pid=in+*ixl; return 0;
}
INL void info(Info*o,Acc*a){ o->key=(u64)a->key;o->lamports=(u64)a->lamports;o->data_len=a->len;o->data=(u64)a->data;o->owner=(u64)a->owner;o->rent_epoch=a->rent_epoch;o->signer=a->signer;o->writable=a->writable;o->exec=a->exec; }
// system create_account for a PDA [tag, mint, bump]
#define create_pda(p,a,s,i,t,tl,m,b,sp,r) create_pda_id(p,a,s,i,t,tl,m,0,0,sp,r)
// seeds [tag, key, id]: an empty id adds nothing to the address
INL u64 create_pda_id(Acc*payer,Acc*pda,Acc*sys,u8*pid,u64 tag,u64 taglen,u8*mint,u64 id,u64 idlen,u64 space,u64 rent){
  if(!KEYIS(sys->key,0,0,0,0)) return 90;
  u64 t=tag; u64 found[4]; u8 b=0; u64 idv=id; Seed s[4]; s[0].addr=(u64)&t;s[0].len=taglen;s[1].addr=(u64)mint;s[1].len=32;s[2].addr=(u64)&idv;s[2].len=idlen;s[3].addr=(u64)&b;s[3].len=1;
  if(sol_try_find_program_address(s,3,pid,(u8*)found,&b)||!KEYEQ(found,pda->key)) return 91; // only the one true address, a second valid bump would mean a second record
  Seed ss; ss.addr=(u64)s; ss.len=4; Meta m[2]; Info inf[3]; info(&inf[0],payer); info(&inf[1],pda); info(&inf[2],sys); Ix ix; ix.program=(u64)sys->key; ix.metas=(u64)m;
  if(*pda->lamports){ // someone sent dust to this address to block create_account: top up, allocate, assign instead
    u64 e[6]; u8*q=(u8*)e+4; u64 r; if(*pda->lamports<rent){ m[0].key=(u64)payer->key;m[0].writable=1;m[0].signer=1;m[1].key=(u64)pda->key;m[1].writable=1;m[1].signer=0; *(u32*)q=2;*(u64*)(q+4)=rent-*pda->lamports; ix.nmetas=2;ix.data=(u64)q;ix.len=12; r=sol_invoke_signed_c(&ix,inf,3,&ss,1); if(r) return r; }
    m[0].key=(u64)pda->key;m[0].writable=1;m[0].signer=1; ix.nmetas=1; *(u32*)q=8;*(u64*)(q+4)=space; ix.data=(u64)q; ix.len=12; r=sol_invoke_signed_c(&ix,inf,3,&ss,1); if(r) return r;
    *(u32*)q=1; cpy32(q+4,pid); ix.len=36; return sol_invoke_signed_c(&ix,inf,3,&ss,1); }
  u64 d64[7]; u8*d=(u8*)d64+4; // u32 tag 0 + lamports + space + owner; d is 4 mod 8 so the u64s land aligned
  *(u32*)d=0; *(u64*)(d+4)=rent; *(u64*)(d+12)=space; cpy32(d+20,pid);
  m[0].key=(u64)payer->key;m[0].writable=1;m[0].signer=1; m[1].key=(u64)pda->key;m[1].writable=1;m[1].signer=1; ix.nmetas=2; ix.data=(u64)d; ix.len=52;
  return sol_invoke_signed_c(&ix,inf,3,&ss,1);
}
