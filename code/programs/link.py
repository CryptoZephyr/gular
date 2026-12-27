"""Tiny linker: one clang BPF object -> an SBF v0 shared object the Solana loader accepts.
usage: python3 -I link.py in.o out.so"""
import struct,sys
b=open(sys.argv[1],'rb').read()
shoff,=struct.unpack_from('<Q',b,40); shn,shstr=struct.unpack_from('<HH',b,60)
S=[dict(zip('name type flags addr off size link info align ent'.split(),struct.unpack_from('<IIQQQQIIQQ',b,shoff+64*i))) for i in range(shn)]
def cs(o): return b[o:b.index(b'\0',o)].decode()
for s in S: s['name']=cs(S[shstr]['off']+s['name'])
data=lambda s:b[s['off']:s['off']+s['size']]
ti=next(i for i,s in enumerate(S) if s['name']=='.text'); text=bytearray(data(S[ti]))
for i,s in enumerate(S):
    if s['flags']&2 and s['size'] and i!=ti: sys.exit('unsupported section '+s['name'])
st=next(s for s in S if s['type']==2); so=S[st['link']]['off']
syms=[(cs(so+n),shndx,val) for n,info,oth,shndx,val,sz in struct.iter_unpack('<IBBHQQ',data(st))]
entry=next(v for n,i,v in syms if n=='entrypoint')
ext=[];rel=[];TEXT=64+4*56
for s in S:
    if s['type']!=9 or s['info']!=ti: continue
    for off,inf in struct.iter_unpack('<QQ',data(s)):
        n,shndx,val=syms[inf>>32]
        if inf&0xffffffff!=10: sys.exit('unsupported relocation')
        if shndx: sys.exit('internal call not inlined')
        if n not in ext: ext.append(n)
        text[off+1]=0x10; struct.pack_into('<i',text,off+4,-1)   # patched by the loader
        rel.append((TEXT+off,ext.index(n)+1))
dynstr=b'\0'; dynsym=bytes(24)
for n in ext: dynsym+=struct.pack('<IBBHQQ',len(dynstr),0x10,0,0,0,0); dynstr+=n.encode()+b'\0'
al=lambda x:(x+7)&~7
ot=TEXT; od=al(ot+len(text)); nd=8; os_=od+16*nd; ostr=os_+len(dynsym); orel=al(ostr+len(dynstr)); relb=b''.join(struct.pack('<QQ',o,(i<<32)|10) for o,i in rel)
dyn=b''.join(struct.pack('<QQ',*t) for t in ([(0x11,orel),(0x12,len(relb)),(0x13,16)] if rel else [])+[(6,os_),(11,24),(5,ostr),(10,len(dynstr)),(0,0)])
osh=orel+len(relb); names=b'\0'; sh=bytes(64)
def sec(n,ty,fl,off,size,link,info,align,ent):
    global names,sh
    sh+=struct.pack('<IIQQQQIIQQ',len(names),ty,fl,off if fl else 0,off,size,link,info,align,ent); names+=n.encode()+b'\0'
sec('.text',1,6,ot,len(text),0,0,8,0); sec('.dynamic',6,3,od,len(dyn),4,0,8,16); sec('.dynsym',11,2,os_,len(dynsym),4,1,8,24)
sec('.dynstr',3,2,ostr,len(dynstr),0,0,1,0); sec('.rel.dyn',9,2,orel,len(relb),3,0,8,16)
n0=len(names); names+=b'.shstrtab\0'; sh+=struct.pack('<IIQQQQIIQQ',n0,3,0,0,osh,len(names),0,0,1,0); oh=al(osh+len(names))
ph=lambda t,f,o,s,a:struct.pack('<IIQQQQQQ',t,f,o,o,o,s,s,a)
end=osh-os_
out=b'\x7fELF\x02\x01\x01'+bytes(9)+struct.pack('<HHIQQQIHHHHHH',3,0x107,1,TEXT+entry,64,oh,0,64,56,4,64,7,6)
out+=ph(1,5,ot,len(text),0x1000)+ph(1,6,od,len(dyn),0x1000)+ph(1,4,os_,end,0x1000)+ph(2,6,od,len(dyn),8)
for o,x in [(ot,bytes(text)),(od,dyn),(os_,dynsym),(ostr,dynstr),(orel,relb),(osh,names),(oh,sh)]: out=out.ljust(o,b'\0')+x
open(sys.argv[2],'wb').write(out); print(sys.argv[2],len(out),'bytes, syscalls:',ext)
