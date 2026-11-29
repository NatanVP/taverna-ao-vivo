// Small Markdown for messages: **bold**, *italic*, `code`, ``` blocks and "> " quotes.
// Everything becomes DOM text and unmatched delimiters stay literal. Depth is bounded: one quote level, two emphasis levels.
const LANGUAGE=/^(?:bash|c|c\+\+|cpp|cs|css|diff|fish|go|html|ini|java|javascript|js|json|jsx|kotlin|lua|md|php|powershell|ps1|py|python|rb|rs|ruby|rust|sh|shell|sql|swift|toml|ts|tsx|txt|text|typescript|xml|yaml|yml|zsh)\n/i;
const tag=(name,...children)=>{const n=document.createElement(name);n.append(...children);return n;};
export function markdown(text,link){const out=document.createDocumentFragment();blocks(out,text,link,true);return out;}
function nextFence(text,from){
 for(;;){
  const open=text.indexOf('```',from),close=open<0?-1:text.indexOf('```',open+3);if(close<0)return null;
  const raw=text.slice(open+3,close),code=(LANGUAGE.test(raw)?raw.replace(LANGUAGE,''):raw.replace(/^\n/,'')).replace(/\n$/,'');
  if(code.trim())return {open,end:close+3,code};from=close+3;
 }
}
// A code block wins over the quote lines it contains; quotes are parsed once, never inside another quote.
function blocks(parent,text,link,quotes){
 let at=0,fence=nextFence(text,0);
 while(at<text.length){
  if(quotes&&text.startsWith('> ',at)&&(!at||text[at-1]==='\n')){
   const lines=[];while(text.startsWith('> ',at)){let end=text.indexOf('\n',at);if(end<0)end=text.length;lines.push(text.slice(at+2,end));at=end+1;}
   const quote=tag('blockquote');blocks(quote,lines.join('\n'),link,false);parent.append(quote);continue;
  }
  if(fence&&fence.open<at)fence=nextFence(text,at);
  const quote=quotes?text.indexOf('\n> ',at):-1;
  if(fence&&(quote<0||fence.open<quote)){inline(parent,text.slice(at,fence.open).replace(/\n$/,''),link);parent.append(tag('pre',tag('code',fence.code)));at=fence.end;if(text[at]==='\n')at++;}
  else if(quote>=0){inline(parent,text.slice(at,quote),link);at=quote+1;}
  else{inline(parent,text.slice(at),link);break;}
 }
}
// One pass over the segment; emphasis never crosses a line.
function inline(parent,text,link){
 const out=[],open=[],tokens=/`+|\*+|\n|https?:\/\/[^\s<>"'`]+/gi;let from=0,match;
 const plain=value=>{if(value)out.push(document.createTextNode(value));};
 while((match=tokens.exec(text))){
  const value=match[0],at=match.index;let end=at+value.length;plain(text.slice(from,at));
  if(value==='\n'){open.length=0;plain(value);}
  else if(value[0]==='`'){
   const close=value.length===1?text.indexOf('`',end):-1,code=close<0?'':text.slice(end,close);
   if(code&&!code.includes('\n')&&text[close+1]!=='`'){out.push(tag('code',code));end=close+1;}else plain(value);
  }else if(value[0]==='*'){
   if(value.length>3)plain(value);else emphasis(out,open,value.length,at,/\S/.test(text[at-1]||''),/\S/.test(text[end]||''));
  }else{const found=link(value,open.length>0);out.push(found.node);end=at+found.length;}
  from=tokens.lastIndex=end;
 }
 plain(text.slice(from));parent.append(...out);
}
function emphasis(out,open,left,run,canClose,canOpen){
 while(canClose&&left){
  let i=left<3?open.findLastIndex(o=>o.mark.length===left):-1;if(i<0)i=open.findLastIndex(o=>o.mark.length<=left);if(i<0)break;
  // "***" opens both at once: whichever closes first is the inner one.
  if(open[i+1]?.run===open[i].run){[open[i].mark,open[i+1].mark]=[open[i+1].mark,open[i].mark];for(const o of [open[i],open[i+1]])out[o.at].data=o.mark;i++;}
  const {mark,at}=open[i];open.length=i;const [,...inner]=out.splice(at);out.push(tag(mark==='**'?'strong':'em',...inner));left-=mark.length;
 }
 if(canOpen)for(const mark of ['**','*'])if(left>=mark.length&&!open.some(o=>o.mark===mark)){open.push({mark,run,at:out.length});out.push(document.createTextNode(mark));left-=mark.length;}
 if(left)out.push(document.createTextNode('*'.repeat(left)));
}
