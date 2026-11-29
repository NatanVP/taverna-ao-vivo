import express from 'express';
import {randomUUID} from 'node:crypto';
import {isEmoji} from './emoji.js';
import {imageType,validGif} from './image-format.js';
export function wavDuration(b){
 if(!Buffer.isBuffer(b)||b.length<46||b.toString('ascii',0,4)!=='RIFF'||b.toString('ascii',8,12)!=='WAVE'||b.toString('ascii',12,16)!=='fmt '||b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||b.readUInt32LE(24)!==48000||b.readUInt32LE(28)!==96000||b.readUInt16LE(32)!==2||b.readUInt16LE(34)!==16||b.toString('ascii',36,40)!=='data'||b.readUInt32LE(4)!==b.length-8||b.readUInt32LE(40)!==b.length-44||(b.length-44)%2)throw Error('Áudio inválido. Use o editor de trechos do Roda.');
 const duration=(b.length-44)/96000;if(duration<=0||duration>60)throw Error('O trecho deve ter até 60 segundos.');return duration;
}
export function installSoundboard({app,db,rate,fail,broadcast,clients,send}){
 db.exec('CREATE TABLE IF NOT EXISTS soundboard(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,duration REAL NOT NULL,audio BLOB NOT NULL,created INTEGER NOT NULL)');
 if(!db.prepare('PRAGMA table_info(soundboard)').all().some(c=>c.name==='emoji'))db.exec('ALTER TABLE soundboard ADD COLUMN emoji TEXT');
 if(!db.prepare('PRAGMA table_info(soundboard)').all().some(c=>c.name==='icon'))db.exec('ALTER TABLE soundboard ADD COLUMN icon TEXT');
 // Group gallery of images that sounds can use instead of an emoji.
 db.exec('CREATE TABLE IF NOT EXISTS sound_icons(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,name TEXT NOT NULL,image BLOB NOT NULL,created INTEGER NOT NULL)');
 const COLS='id,user_id,name,duration,created,emoji,icon',soundById=id=>db.prepare(`SELECT ${COLS} FROM soundboard WHERE id=?`).get(id);
 const iconOf=v=>{if(v===undefined||v===null||v==='')return null;if(typeof v!=='string'||!db.prepare('SELECT 1 FROM sound_icons WHERE id=?').get(v))throw fail(400,'Imagem não encontrada na galeria.');return v;};
 // PNG cropped to 128×128 in the browser, or a small animated GIF.
 const validIcon=b=>validGif(b,{maxBytes:1024*1024,maxWidth:256,maxHeight:256})||(Buffer.isBuffer(b)&&b.length<=256*1024&&imageType(b)==='image/png'&&b.readUInt32BE(8)===13&&b.toString('ascii',12,16)==='IHDR'&&b.readUInt32BE(16)===128&&b.readUInt32BE(20)===128&&b.toString('ascii',b.length-8,b.length-4)==='IEND');
 const emojiOf=v=>{if(v===undefined||v===null||v==='')return null;if(!isEmoji(v))throw fail(400,'Escolha um emoji para o som.');return v;};
 const member=req=>{const c=[...clients.values()].find(c=>c.user.id===req.user.id&&c.room===req.body?.room);if(!c?.room)throw fail(403,'Entre na chamada para tocar sons.');return c;};
 const emit=(c,event)=>{for(const target of clients.values())if(target.room===c.room)send(target,{...event,room:c.room,userId:c.user.id});};
 app.post('/api/sounds/stop',(req,res)=>{const c=member(req);rate(`sound-stop:${req.user.id}`,30,60000);emit(c,{type:'sound-stop'});res.json({ok:true});});
 app.post('/api/sounds/:id/play',(req,res)=>{const c=member(req);rate(`sound-play:${req.user.id}`,12,10000);if(!db.prepare('SELECT id FROM soundboard WHERE id=?').get(req.params.id))throw fail(404,'Som não encontrado.');emit(c,{type:'sound-play',soundId:req.params.id});res.json({ok:true});});
 app.get('/api/sounds',(req,res)=>res.json(db.prepare(`SELECT ${COLS} FROM soundboard ORDER BY created DESC`).all()));
 app.post('/api/sounds',express.raw({type:'audio/wav',limit:'6mb'}),(req,res)=>{
  rate(`sound:${req.user.id}`,20,60000);let duration;try{duration=wavDuration(req.body);}catch(e){throw fail(400,e.message);}
  let name;try{name=decodeURIComponent(req.headers['x-sound-name']||'').trim();}catch{throw fail(400,'Nome inválido.');}if(!name||name.length>80)throw fail(400,'Use um nome de até 80 caracteres.');let emoji;try{emoji=emojiOf(req.headers['x-sound-emoji']===undefined?null:decodeURIComponent(req.headers['x-sound-emoji']));}catch(e){throw e.status?e:fail(400,'Emoji inválido.');}const icon=iconOf(req.headers['x-sound-icon']);if(icon)emoji=null;
  const sound={id:randomUUID(),user_id:req.user.id,name,duration,created:Date.now(),emoji,icon};db.prepare('INSERT INTO soundboard(id,user_id,name,duration,audio,created,emoji,icon) VALUES(?,?,?,?,?,?,?,?)').run(sound.id,sound.user_id,name,duration,req.body,sound.created,emoji,icon);broadcast({type:'sounds-changed'});res.status(201).json(sound);
 });
 app.get('/api/sounds/:id/audio',(req,res)=>{const s=db.prepare('SELECT audio FROM soundboard WHERE id=?').get(req.params.id);if(!s)throw fail(404,'Som não encontrado.');res.set({'Content-Type':'audio/wav','Cache-Control':'private, max-age=3600'}).send(Buffer.from(s.audio));});
 app.patch('/api/sounds/:id',(req,res)=>{const s=db.prepare('SELECT user_id FROM soundboard WHERE id=?').get(req.params.id);if(!s)throw fail(404,'Som não encontrado.');if(s.user_id!==req.user.id&&req.user.role!=='admin')throw fail(403,'Somente o autor ou administrador pode mudar o som.');// A sound shows either an emoji or a gallery image.
  if(req.body&&'icon' in req.body)db.prepare('UPDATE soundboard SET icon=?,emoji=NULL WHERE id=?').run(iconOf(req.body.icon),req.params.id);else db.prepare('UPDATE soundboard SET emoji=?,icon=NULL WHERE id=?').run(emojiOf(req.body?.emoji),req.params.id);broadcast({type:'sounds-changed'});res.json(soundById(req.params.id));});
 app.get('/api/sound-icons',(req,res)=>res.json(db.prepare('SELECT id,user_id,name,created FROM sound_icons ORDER BY created DESC').all()));
 app.post('/api/sound-icons',express.raw({type:['image/png','image/gif'],limit:'1mb'}),(req,res)=>{
  rate(`sound-icon:${req.user.id}`,20,600000);if(!validIcon(req.body))throw fail(400,'Escolha a imagem pelo seletor do painel de sons.');
  let name;try{name=decodeURIComponent(req.headers['x-icon-name']||'').trim();}catch{throw fail(400,'Nome inválido.');}if(!name||name.length>40)throw fail(400,'Dê um nome de até 40 caracteres à imagem.');
  if(db.prepare('SELECT COUNT(*) AS n FROM sound_icons').get().n>=200)throw fail(400,'A galeria já tem 200 imagens. Remova alguma antes.');
  const icon={id:randomUUID(),user_id:req.user.id,name,created:Date.now()};db.prepare('INSERT INTO sound_icons VALUES(?,?,?,?,?)').run(icon.id,icon.user_id,name,req.body,icon.created);broadcast({type:'sounds-changed'});res.status(201).json(icon);
 });
 app.get('/api/sound-icons/:id',(req,res)=>{const i=db.prepare('SELECT image FROM sound_icons WHERE id=?').get(req.params.id);if(!i)throw fail(404,'Imagem não encontrada.');const image=Buffer.from(i.image);res.set({'Content-Type':imageType(image)||'image/png','Cache-Control':'private, max-age=3600','X-Content-Type-Options':'nosniff'}).send(image);});
 app.delete('/api/sound-icons/:id',(req,res)=>{const i=db.prepare('SELECT user_id FROM sound_icons WHERE id=?').get(req.params.id);if(!i)throw fail(404,'Imagem não encontrada.');if(i.user_id!==req.user.id&&req.user.role!=='admin')throw fail(403,'Somente quem enviou ou o administrador pode remover.');db.prepare('UPDATE soundboard SET icon=NULL WHERE icon=?').run(req.params.id);db.prepare('DELETE FROM sound_icons WHERE id=?').run(req.params.id);broadcast({type:'sounds-changed'});res.json({ok:true});});
 app.delete('/api/sounds/:id',(req,res)=>{const s=db.prepare('SELECT user_id FROM soundboard WHERE id=?').get(req.params.id);if(!s)throw fail(404,'Som não encontrado.');if(s.user_id!==req.user.id&&req.user.role!=='admin')throw fail(403,'Somente o autor ou administrador pode remover.');db.prepare('DELETE FROM soundboard WHERE id=?').run(req.params.id);broadcast({type:'sounds-changed'});res.json({ok:true});});
}
