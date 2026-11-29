import {fileURLToPath} from 'node:url';
export function desktopTestArgs(args){
 if(process.env.RODA_TEST_PACKAGED)throw new Error('O guard de teste exige o Electron de desenvolvimento, sem pacote instalado.');
 return ['-r',fileURLToPath(new URL('./desktop-network-guard.cjs',import.meta.url)),...args];
}
export async function verifyDesktopGuard(app){if(!await app.evaluate(()=>globalThis.__rodaTestGuard===true))throw new Error('Guard de rede/atualizador ausente no processo Electron.');}
