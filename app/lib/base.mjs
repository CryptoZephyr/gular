// Small helpers shared by the server's Solana code.
import {PublicKey,SystemProgram} from '@solana/web3.js';
import * as T from '@solana/spl-token';
export const DBC=new PublicKey('dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN');
export const SPL=T.TOKEN_PROGRAM_ID, T22=T.TOKEN_2022_PROGRAM_ID, SYS=SystemProgram.programId;
export const enc=s=>Buffer.from(s);
export const pda=(seeds,program)=>PublicKey.findProgramAddressSync(seeds.map(s=>typeof s==='string'?enc(s):s instanceof PublicKey?s.toBuffer():s),program)[0];
export const poolAuth=pda(['pool_authority'],DBC), evAuth=pda(['__event_authority'],DBC);
export const m=(pubkey,w=0,s=0)=>({pubkey,isWritable:!!w,isSigner:!!s});
export const u64=n=>{const b=Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b};
export const data=(...ns)=>Buffer.concat(ns.map(u64));
