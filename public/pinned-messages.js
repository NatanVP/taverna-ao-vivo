// A view of the current in-memory history, never an implicit full-history fetch.
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
export function createPinnedMessages({anchor,openButton,getMessages,getTitle,getAuthor,hasOlder,loadOlder,getRow,isSearching,onError}){
 if(!document.querySelector('link[href="/pinned-messages.css"]')){const style=document.createElement('link');style.rel='stylesheet';style.href='/pinned-messages.css';document.head.append(style);}
 const open=openButton||node('button','⌖','pinned-button');open.id='pinned-button';open.type='button';open.title='Mensagens fixadas';open.setAttribute('aria-label','Mensagens fixadas');open.setAttribute('aria-haspopup','dialog');open.setAttribute('aria-controls','pinned-panel');anchor.before(open);
 const panel=node('dialog');panel.id='pinned-panel';panel.setAttribute('aria-labelledby','pinned-title');const head=node('div',undefined,'pinned-head'),title=node('h2','Mensagens fixadas'),close=node('button','×');title.id='pinned-title';close.type='button';close.setAttribute('aria-label','Fechar fixadas');head.append(title,close);
 const conversation=node('p'),scope=node('p','Mostrando só o histórico carregado.','pinned-scope'),searchScope=node('p','A busca atual limita este histórico.','pinned-scope'),list=node('div',undefined,'pinned-list'),empty=node('p','Nenhuma mensagem fixada no histórico carregado.'),older=node('button','Carregar anteriores');older.type='button';panel.append(head,conversation,scope,searchScope,list,empty,older);document.body.append(panel);let busy=false;
 function update(){if(!panel.open)return;conversation.textContent=getTitle();searchScope.hidden=!isSearching();const focused=document.activeElement?.dataset.pinnedId,scroll=list.scrollTop;list.replaceChildren();
  for(const m of getMessages().filter(m=>m.pinned)){const b=node('button',undefined,'pinned-item');b.type='button';b.dataset.pinnedId=m.id;b.append(node('strong',getAuthor(m.user_id)),node('span',m.content||'Mensagem com anexo'),node('small',new Date(m.created).toLocaleString('pt-BR')));
   b.onclick=()=>{const row=getRow(m.id);if(!row){onError('Esta mensagem não está mais no histórico carregado.');update();return;}panel.close();document.querySelector('.message-jump')?.classList.remove('message-jump');row.tabIndex=-1;row.classList.add('message-jump');row.focus({preventScroll:true});row.addEventListener('blur',()=>row.classList.remove('message-jump'),{once:true});row.scrollIntoView({block:'center',behavior:'instant'});};list.append(b);
  }
  empty.hidden=!!list.children.length;older.disabled=busy||!hasOlder();older.textContent=busy?'Carregando…':hasOlder()?'Carregar anteriores':'Sem mensagens anteriores neste histórico';list.scrollTop=scroll;
  if(focused)[...list.children].find(b=>b.dataset.pinnedId===focused)?.focus({preventScroll:true});
 }
 // Keep the accessible button name stable while its label reports completion.
 older.setAttribute('aria-label','Carregar anteriores');open.onclick=()=>{panel.showModal();update();};close.onclick=()=>panel.close();panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();}});
 older.onclick=async()=>{if(busy||!hasOlder())return;busy=true;update();try{await loadOlder();}catch(e){onError(e.message);}finally{busy=false;update();}};
 return{update,reset(){panel.close();list.replaceChildren();}};
}
