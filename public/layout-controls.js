export function createLayoutControls() {
  const shell = document.querySelector('#app');
  const sidebar = document.querySelector('#sidebar-toggle');
  const chat = document.querySelector('#chat-toggle');
  const main=shell.querySelector('main');
  const callPanel=document.querySelector('#call-panel');
  // The chat starts as a closed drawer in the first call; afterwards the last choice is kept.
  let collapsed = false, hideChat = true, callVisible = false, dock='bottom', autoOpen=false, unread=0;
  try{const saved=localStorage.getItem('roda-chat-position');if(['bottom','left','right'].includes(saved))dock=saved;}catch{}
  try { collapsed = localStorage.getItem('roda-sidebar-collapsed') === 'true'; hideChat = localStorage.getItem('roda-hide-call-chat') !== 'false'; autoOpen=localStorage.getItem('roda-chat-auto-open')==='true'; } catch {}
  // On a phone the channel bar is a drawer over the chat: closed by default, ☰ opens it.
  const phone=matchMedia('(max-width: 650px)'),bar=document.querySelector('#conversations-sidebar');let drawerOpen=false;
  const scrim=document.createElement('button');scrim.type='button';scrim.className='sidebar-scrim';scrim.tabIndex=-1;scrim.setAttribute('aria-label','Fechar canais');scrim.hidden=true;shell.append(scrim);
  function paintBar(){
    const drawer=phone.matches,open=drawer&&drawerOpen;
    shell.classList.toggle('sidebar-collapsed', !drawer&&collapsed);shell.classList.toggle('sidebar-open',open);
    bar.inert=drawer&&!open;scrim.hidden=!open;
    sidebar.setAttribute('aria-expanded', String(drawer?open:!collapsed));
    sidebar.title = drawer ? (open ? 'Fechar canais' : 'Abrir canais') : collapsed ? 'Mostrar conversas' : 'Esconder conversas';
    sidebar.setAttribute('aria-label', sidebar.title);
  }
  const setDrawer=value=>{if(drawerOpen===value)return;drawerOpen=value;paintBar();if(value)bar.querySelector('nav button')?.focus({preventScroll:true});};
  scrim.onclick=()=>{setDrawer(false);sidebar.focus({preventScroll:true});};
  // Choosing a conversation, profile or settings closes it; mic and deafen keep it open.
  bar.addEventListener('click',e=>{const b=e.target.closest('button');if(phone.matches&&b&&!b.closest('.me-tools, .section-label'))setDrawer(false);});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&phone.matches&&drawerOpen){setDrawer(false);sidebar.focus({preventScroll:true});}});
  phone.addEventListener('change',()=>{drawerOpen=false;paint();});
  function paint() {
    paintBar();
    shell.classList.toggle('call-only', callVisible && hideChat);
    const side=callVisible&&!hideChat&&main.clientWidth>=600;
    shell.classList.toggle('chat-left',side&&dock==='left');shell.classList.toggle('chat-right',side&&dock==='right');
    const edge=main.clientWidth>=600?dock:'bottom';
    for(const d of ['bottom','left','right'])shell.classList.toggle('drawer-'+d,callVisible&&edge===d);
    if(!hideChat)unread=0;
    chat.hidden=!callVisible;chat.dataset.dock=edge;
    chat.setAttribute('aria-expanded', String(!hideChat));
    const label = hideChat ? 'Abrir o chat' : 'Recolher o chat';
    chat.setAttribute('aria-label', label); chat.title = unread ? `${label} (${unread === 1 ? '1 mensagem nova' : unread + ' mensagens novas'})` : label;
    const count=document.createElement('span');count.className='drawer-count';count.textContent=String(unread);count.hidden=!unread;count.setAttribute('aria-hidden','true');
    chat.replaceChildren(chevron(),count);
    place(edge);
  }
  // One chevron pointing up; CSS turns it toward where the drawer goes.
  function chevron(){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('drawer-arrow');path.setAttribute('d','M5 15l7-7 7 7');svg.append(path);return svg;}
  // Pin the handle to the call panel edge that faces the chat (the whole main area when the drawer is closed).
  function place(edge){
    if(chat.hidden)return;
    const top=callPanel.offsetTop,left=callPanel.offsetLeft,w=callPanel.offsetWidth,h=callPanel.offsetHeight;
    if(edge==='bottom'){chat.style.left=left+(w-chat.offsetWidth)/2+'px';chat.style.top=top+h-chat.offsetHeight+'px';}
    else{chat.style.top=top+(h-chat.offsetHeight)/2+'px';chat.style.left=(edge==='right'?left+w-chat.offsetWidth:left)+'px';}
  }
  sidebar.onclick = () => { if (phone.matches) return setDrawer(!drawerOpen); collapsed = !collapsed; try { localStorage.setItem('roda-sidebar-collapsed', String(collapsed)); } catch {} paint(); };
  const commit=value=>{hideChat=value;try { localStorage.setItem('roda-hide-call-chat', String(hideChat)); } catch {} paint();};
  // The drawer slides in and out from its side; closing waits for the slide before hiding the chat.
  const moving=()=>callVisible&&!document.documentElement.classList.contains('reduce-motion')&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  let closing=false;
  const after=(cls,fn)=>{let done=false;const end=()=>{if(done)return;done=true;shell.classList.remove(cls);fn?.();};document.querySelector('#chat').addEventListener('animationend',end,{once:true});setTimeout(end,400);};
  function setHidden(value){
    if(closing||value===hideChat)return;
    if(!moving())return commit(value);
    if(value){closing=true;chat.setAttribute('aria-expanded','false');shell.classList.add('drawer-closing');after('drawer-closing',()=>{closing=false;commit(true);});}
    else{commit(false);shell.classList.add('drawer-opening');after('drawer-opening');}
  }
  chat.onclick = () => setHidden(!hideChat);
  const resized=new ResizeObserver(paint);resized.observe(main);resized.observe(callPanel);
  paint();
  return { updateCall(visible) { callVisible = !!visible; paint(); },
    // A message arrived in the call's chat: count it while the drawer is closed, or open it if asked to.
    noteMessage(){if(!callVisible||!hideChat)return;if(autoOpen)return setHidden(false);unread++;paint();},
    get dock(){return dock;}, setDock(value){dock=value;try{localStorage.setItem('roda-chat-position',dock);}catch{}paint();},
    get autoOpen(){return autoOpen;}, setAutoOpen(value){autoOpen=!!value;try{localStorage.setItem('roda-chat-auto-open',String(autoOpen));}catch{}} };
}
