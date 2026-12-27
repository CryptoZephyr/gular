"""Turns Gular's lesson public key (base58) into the four words rewards_pot.c is built with.
usage: python3 -I lesson_key.py <public key>"""
import struct,sys
A='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
if len(sys.argv)!=2 or not 32<=len(sys.argv[1])<=44 or any(c not in A for c in sys.argv[1]): sys.exit('not a public key')
n=0
for c in sys.argv[1]: n=n*58+A.index(c)
z=len(sys.argv[1])-len(sys.argv[1].lstrip('1'))
raw=bytes(z)+n.to_bytes((n.bit_length()+7)//8,'big')
if len(raw)!=32: sys.exit('not a public key')
print(' '.join(f'-DLESSON{i}=0x{w:016x}ULL' for i,w in enumerate(struct.unpack('<4Q',raw))))
