import { randomUUID } from 'node:crypto';
export function installMusic({app,access,clients,broadcast,fail,one,rate}) {
 const rooms=new Map();
 const get=id=>{if(!rooms.has(id))rooms.set(id,{room:id,current:null,queue:[],playing:false,position:0,updatedAt:Date.now()});return rooms.get(id);};
 const check=(req)=>{access(req.params.id,req.user.id);if(![...clients.values()].some(c=>c.user.id===req.user.id&&c.room===req.params.id))throw fail(403,'Entre nesta chamada para usar a música.');return get(req.params.id);};
 const next=s=>{s.current=s.queue.shift()||null;s.playing=!!s.current;s.position=0;s.updatedAt=Date.now();};
 app.get('/api/channels/:id/music',(req,res)=>res.json(check(req)));
 app.post('/api/channels/:id/music',(req,res)=>{
  rate(`music:${req.user.id}`,60,60000);
  const s=check(req),{action,url,fileId,trackId}=req.body||{};
  if(action==='play'){
   if(s.queue.length>=30)throw fail(400,'A fila aceita até 30 músicas.');
   let item;
   if(fileId){const f=one('SELECT * FROM uploads WHERE id=?',fileId);if(!f)throw fail(404,'Arquivo não encontrado.');access(f.channel_id,req.user.id);if(f.channel_id!==req.params.id||!(/\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name)))throw fail(400,'Envie um arquivo de áudio nesta sala.');item={kind:'file',fileId:f.id,title:f.name};}
   else{
    let u;try{u=new URL(url);}catch{throw fail(400,'Use /play seguido de um link do YouTube.');}
    if(u.protocol!=='https:'||u.username||u.password)throw fail(400,'Link inválido.');
    let id;if(u.hostname==='youtu.be')id=u.pathname.slice(1);else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname))id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.match(/^\/(?:shorts|embed)\/([^/]+)$/)?.[1];
    if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))throw fail(400,'Use um link válido do YouTube.');
    item={kind:'youtube',videoId:id,title:'YouTube · '+id};
   }
   item.id=randomUUID();item.requestedBy=req.user.name;s.queue.push(item);if(!s.current)next(s);
  }else if(action==='pause'){if(s.playing)s.position+=(Date.now()-s.updatedAt)/1000;s.playing=false;s.updatedAt=Date.now();}
  else if(action==='resume'){if(!s.playing){s.playing=!!s.current;s.updatedAt=Date.now();}}
  else if(action==='skip'||action==='ended'){if(action==='ended'&&trackId!==s.current?.id)return res.json(s);next(s);}
  else if(action==='stop'){s.queue=[];next(s);}
  else throw fail(400,'Comando de música inválido.');
  broadcast({type:'music',state:s},req.params.id);res.json(s);
 });
 return { state:get };
}
