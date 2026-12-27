"""Tiny linker: one clang BPF object -> an SBPF v3 program the Solana loader accepts.
Devnet no longer takes new v0 programs, so v3 it is: one code segment, and syscalls written into the call itself.
usage: python3 -I link.py in.o out.so"""
import struct,sys

def murmur3(data):   # the loader knows a syscall by this hash of its name (32-bit murmur3, seed 0)
    M=0xffffffff
    rot=lambda x,n:((x<<n)|(x>>(32-n)))&M
    mix=lambda k:(rot((k*0xcc9e2d51)&M,15)*0x1b873593)&M
    h=0; whole=len(data)&~3
    for i in range(0,whole,4):
        h=(rot(h^mix(int.from_bytes(data[i:i+4],'little')),13)*5+0xe6546b64)&M
    if data[whole:]: h^=mix(int.from_bytes(data[whole:],'little'))
    h^=len(data); h^=h>>16; h=(h*0x85ebca6b)&M; h^=h>>13; h=(h*0xc2b2ae35)&M
    return h^(h>>16)
assert murmur3(b'sol_log_')==0x207559bd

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
ext=[]
for s in S:
    if s['type']!=9 or s['info']!=ti: continue
    for off,inf in struct.iter_unpack('<QQ',data(s)):
        n,shndx,val=syms[inf>>32]
        if inf&0xffffffff!=10: sys.exit('unsupported relocation')
        if shndx: sys.exit('internal call not inlined')
        if n not in ext: ext.append(n)
        text[off+1]=0; struct.pack_into('<I',text,off+4,murmur3(n.encode()))   # a syscall: source register 0, the hash as the value
CODE=1<<32; start=64+56   # where code lives in the VM, and where it starts in the file
out=b'\x7fELF\x02\x01\x01'+bytes(9)+struct.pack('<HHIQQQIHHHHHH',3,247,1,CODE+entry,64,0,3,64,56,1,0,0,0)
out+=struct.pack('<IIQQQQQQ',1,1,start,CODE,CODE,len(text),len(text),8)+bytes(text)
open(sys.argv[2],'wb').write(out); print(sys.argv[2],len(out),'bytes, syscalls:',ext)
