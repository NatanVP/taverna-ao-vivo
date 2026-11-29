const {verify}=require('node:crypto');
const validVersion=v=>typeof v==='string'&&/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v);
function newer(a,b){if(!validVersion(a)||!validVersion(b))return false;const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]>y[i];return false;}
function manifest(envelope,key){
 if(!envelope||typeof envelope.payload!=='string'||envelope.payload.length>8192||typeof envelope.signature!=='string'||!verify(null,Buffer.from(envelope.payload),key,Buffer.from(envelope.signature,'base64')))throw Error('Assinatura da atualização inválida.');
 const m=JSON.parse(envelope.payload);
 if(m.product!=='roda-windows-x64'||!validVersion(m.version)||!Number.isSafeInteger(m.size)||m.size<1||m.size>512*1024*1024||! /^[a-f0-9]{64}$/.test(m.sha256)||m.path!==`/api/updates/windows/files/${m.version}.exe`)throw Error('Metadados da atualização inválidos.');
 return m;
}
module.exports={newer,manifest};
