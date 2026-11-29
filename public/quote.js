// "Citar": a short "> " excerpt plus an "@author" line, added to the draft without passing the message limit.
const LIMIT=8000,LINES=5,CHARS=300,MINIMUM=20;
function excerpt(message){
 const content=(message.content||'').replace(/\r\n?/g,'\n');let lines=content.split('\n');
 // Earlier quotes are left out unless they are all there is; inside code a "> " is just text.
 if(!content.includes('```')){const own=lines.filter(l=>!l.startsWith('> '));lines=own.some(l=>l.trim())?own:lines.map(l=>l.replace(/^> /,''));}
 return lines.join('\n').replace(/^(?:[^\S\n]*\n)+/,'').trimEnd()||(message.file?`📎 ${message.file.name}`:'(mensagem sem texto)');
}
// Returns the new composer text, or null when no useful excerpt fits.
export function quoteDraft(draft,message,author){
 const source=excerpt(message),short=source.split('\n').slice(0,LINES).join('\n'),before=draft.trimEnd(),tail=`\n@${author.replace(/\s+/g,' ').trim()} `;
 for(let size=Math.min(CHARS,short.length);size>=Math.min(MINIMUM,short.length);){
  let text=short.slice(0,size).replace(/[\ud800-\udbff]$/,'');if(text.length<source.length)text=text.trimEnd()+'…';
  if(text.split('```').length%2===0)text+='\n```';
  const result=(before?before+'\n':'')+text.replace(/^/gm,'> ')+tail;if(result.length<=LIMIT)return result;
  size-=result.length-LIMIT;
 }
 return null;
}
