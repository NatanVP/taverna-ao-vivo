// Highlight text nodes only: links (and future inline formatting) retain their behavior.
export function highlightText(root,query){
 for(const mark of root.querySelectorAll('mark[data-search]'))mark.replaceWith(document.createTextNode(mark.textContent));root.normalize();if(!query)return;
 const text=root.textContent,fold=text.toLowerCase(),needle=query.toLowerCase(),starts=[],ends=[];let offset=0;
 // Case folding can expand a character (İ): map folded UTF-16 positions back to source.
 for(const ch of text){for(let i=0;i<ch.toLowerCase().length;i++){starts.push(offset);ends.push(offset+ch.length);}offset+=ch.length;}
 const ranges=[];for(let at=0;(at=fold.indexOf(needle,at))!==-1;at+=needle.length)ranges.push([starts[at],ends[at+needle.length-1]]);
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];let node;while((node=walker.nextNode()))nodes.push(node);offset=0;
 // Matches and text nodes are both in order: one pass over the two, even with thousands of formatted pieces.
 let first=0;
 for(const node of nodes){const from=offset,to=from+node.length;offset=to;while(first<ranges.length&&ranges[first][1]<=from)first++;if(!(first<ranges.length&&ranges[first][0]<to))continue;const fragment=document.createDocumentFragment();let at=0;
  for(let i=first;i<ranges.length&&ranges[i][0]<to;i++){const [a,b]=ranges[i];const start=Math.max(0,a-from),end=Math.min(node.length,b-from);fragment.append(document.createTextNode(node.data.slice(at,start)));const mark=document.createElement('mark');mark.dataset.search='';mark.textContent=node.data.slice(start,end);fragment.append(mark);at=end;}
  fragment.append(document.createTextNode(node.data.slice(at)));node.replaceWith(fragment);
 }
}
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
export function createMessageSearch({chat,openButton,reveal,apply,onError}){
 if(!document.querySelector('link[href="/message-search.css"]')){const style=document.createElement('link');style.rel='stylesheet';style.href='/message-search.css';document.head.append(style);}
 const bar=node('form');bar.id='message-search';bar.hidden=true;bar.setAttribute('role','search');const label=node('label','Buscar nesta conversa'),input=node('input');input.type='search';input.maxLength=200;input.setAttribute('aria-label','Buscar nesta conversa');label.append(input);
 const search=node('button','Buscar'),count=node('span','Digite um texto para buscar.'),prev=node('button','↑'),next=node('button','↓'),close=node('button','×');count.id='search-count';count.setAttribute('role','status');
 for(const [b,name]of [[prev,'Resultado anterior'],[next,'Próximo resultado'],[close,'Fechar busca']]){b.type='button';b.setAttribute('aria-label',name);b.title=name;}
 bar.append(label,search,count,prev,next,close);// Inside the chat the bar follows it to either side of a call and hides with it.
 const empty=node('p','Nenhuma mensagem corresponde à busca nesta conversa.');empty.id='search-empty';empty.hidden=true;chat.prepend(bar,empty);
 let query='',rows=[],selected=null,busy=0,failed=false;
 function paint(){const index=rows.findIndex(r=>r.dataset.id===selected);count.textContent=failed?'Busca não carregada.':query?(rows.length?`${index+1} de ${rows.length} resultados carregados`:'Nenhum resultado no histórico carregado.'):'Digite um texto para buscar.';empty.textContent=failed?'Não foi possível carregar os resultados. Pressione Enter para tentar novamente.':'Nenhuma mensagem corresponde à busca nesta conversa.';empty.hidden=!query||!!rows.length;prev.disabled=next.disabled=failed||!rows.length||!query;for(const row of rows)row.classList.toggle('search-current',!!query&&row.dataset.id===selected);}
 function move(delta){if(!rows.length)return;const at=rows.findIndex(r=>r.dataset.id===selected);selected=rows[(at+delta+rows.length)%rows.length].dataset.id;paint();rows.find(r=>r.dataset.id===selected)?.scrollIntoView({block:'center',behavior:'instant'});}
 async function run(value){const version=++busy;failed=false;query=value;selected=null;input.value=value;search.disabled=true;try{await apply(value);if(version===busy&&query)rows.find(r=>r.dataset.id===selected)?.scrollIntoView({block:'center',behavior:'instant'});}catch(e){if(version===busy){failed=true;onError(e.message);}}finally{if(version===busy){search.disabled=false;paint();}}}
 bar.onsubmit=e=>{e.preventDefault();void run(input.value);};input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing&&!failed&&query&&input.value===query){e.preventDefault();move(e.shiftKey?-1:1);}else if(e.key==='Escape'){e.preventDefault();close.click();}};
 prev.onclick=()=>move(-1);next.onclick=()=>move(1);close.onclick=()=>{bar.hidden=true;empty.hidden=true;void run('');openButton.focus();};openButton.onclick=()=>{reveal();bar.hidden=false;input.focus();};
 return{reset(){busy++;failed=false;query='';input.value='';search.disabled=false;bar.hidden=true;empty.hidden=true;rows=[];selected=null;},update(list,q){query=q;rows=list;for(const row of rows)highlightText(row.querySelector('.message-text'),q);if(!rows.some(r=>r.dataset.id===selected))selected=rows[0]?.dataset.id??null;paint();}};
}
