import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync,renameSync} from 'node:fs';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),keydir=join(root,'data','update-keys');mkdirSync(keydir,{recursive:true,mode:0o700});
const privatePath=join(keydir,'windows-private.pem'),publicPath=join(root,'desktop','update-public.pem');
if(!existsSync(privatePath)){
 if(existsSync(publicPath))throw Error('Chave privada ausente: recupere o backup, não troque a chave dos clientes.');
 const keys=generateKeyPairSync('ed25519');writeFileSync(privatePath,keys.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});writeFileSync(publicPath,keys.publicKey.export({type:'spki',format:'pem'}));
}
if(process.argv.includes('--init-key'))process.exit(0);
const version=JSON.parse(readFileSync(join(root,'package.json'))).version;
if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Versão inválida');
const source=join(root,'dist',`Roda-${version}-Windows-Instalador.exe`),bytes=readFileSync(source),sha256=createHash('sha256').update(bytes).digest('hex');
const payload=JSON.stringify({product:'roda-windows-x64',version,size:bytes.length,sha256,path:`/api/updates/windows/files/${version}.exe`});
const envelope=JSON.stringify({payload,signature:sign(null,Buffer.from(payload),readFileSync(privatePath)).toString('base64')});
const dir=join(root,'data','releases','windows');mkdirSync(dir,{recursive:true,mode:0o700});
const meta=join(dir,version+'.json');if(existsSync(meta)&&readFileSync(meta,'utf8')!==envelope)throw Error('Esta versão já foi publicada com outro conteúdo. Aumente a versão.');
copyFileSync(source,join(dir,version+'.exe'));writeFileSync(meta,envelope);writeFileSync(join(dir,'latest.json.tmp'),envelope);renameSync(join(dir,'latest.json.tmp'),join(dir,'latest.json'));
console.log(`Windows ${version} publicado com assinatura e SHA-256.`);
