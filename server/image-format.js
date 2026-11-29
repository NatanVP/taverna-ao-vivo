export function imageType(b) {
  if (!Buffer.isBuffer(b)) return null;
  if (b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))) return 'image/png';
  if (b.length>=4&&b[0]===255&&b[1]===216&&b[2]===255) return 'image/jpeg';
  if (b.length>=12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP') return 'image/webp';
  if (b.length>=14&&['GIF87a','GIF89a'].includes(b.toString('ascii',0,6))) return 'image/gif';
  return null;
}
export const validAvatarGif=b=>validGif(b,{maxBytes:5*1024*1024,maxWidth:1024,maxHeight:1024});
export function validGif(b,{maxBytes,maxWidth,maxHeight}) {
  if(imageType(b)!=='image/gif'||b.length>maxBytes)return false;
  const w=b.readUInt16LE(6),h=b.readUInt16LE(8);
  if(!w||!h||w>maxWidth||h>maxHeight)return false;
  let p=13,frames=0,pixels=0;
  if(b[10]&128)p+=3*(1<<((b[10]&7)+1));
  const blocks=()=>{while(p<b.length){const n=b[p++];if(!n)return true;p+=n;}return false;};
  while(p<b.length){
    const type=b[p++];
    if(type===59)return frames>0&&p===b.length;
    if(type===33){if(p>=b.length)return false;p++;if(!blocks())return false;}
    else if(type===44){
      if(p+9>b.length)return false;
      const x=b.readUInt16LE(p),y=b.readUInt16LE(p+2),fw=b.readUInt16LE(p+4),fh=b.readUInt16LE(p+6),packed=b[p+8];p+=9;
      if(!fw||!fh||x+fw>w||y+fh>h||++frames>200||(pixels+=fw*fh)>64000000)return false;
      if(packed&128)p+=3*(1<<((packed&7)+1));
      if(p>=b.length||b[p]<2||b[p]>8)return false;p++;
      if(!blocks())return false;
    }else return false;
  }
  return false;
}
