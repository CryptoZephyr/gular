// a throwaway lesson key for the local tests. Made on the first run, kept in build/ (not in git), never used on devnet
import {createRequire} from 'module'; import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'fs'; import {fileURLToPath} from 'url'; import path from 'path';
const {Keypair}=createRequire(import.meta.url)('@solana/web3.js');
const file=path.join(path.dirname(fileURLToPath(import.meta.url)),'build','test-lesson-keypair.json');
if(!existsSync(file)){ mkdirSync(path.dirname(file),{recursive:true}); writeFileSync(file,JSON.stringify([...Keypair.generate().secretKey]),{mode:0o600}) }
export const LESSON=Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(file))));
if(process.argv[1]===fileURLToPath(import.meta.url)) console.log(LESSON.publicKey.toBase58());
