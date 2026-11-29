export function createChatResize(){
 const shell=document.querySelector('#app'),panel=document.querySelector('#call-panel'),main=panel.parentElement;
 const bar=document.createElement('div');bar.className='chat-resize';bar.tabIndex=0;bar.setAttribute('role','separator');panel.after(bar);
 let preferred,preferredWidth=320;try{preferred=Number(localStorage.getItem('roda-call-height'))||null;preferredWidth=Number(localStorage.getItem('roda-chat-width'))||320;}catch{}let drag,max=500,side=false;
 function save(){try{if(preferred)localStorage.setItem('roda-call-height',String(preferred));else localStorage.removeItem('roda-call-height');localStorage.setItem('roda-chat-width',String(preferredWidth));}catch{}}
 function layout(){
  side=shell.classList.contains('chat-left')||shell.classList.contains('chat-right');
  bar.hidden=panel.hidden||shell.classList.contains('call-only');bar.classList.toggle('vertical',side);
  bar.setAttribute('aria-orientation',side?'vertical':'horizontal');bar.setAttribute('aria-label',side?'Largura do chat':'Altura do chat');bar.title='Arraste para ajustar o chat · clique duplo para restaurar';
  if(bar.hidden){panel.style.removeProperty('height');panel.style.removeProperty('max-height');return;}
  if(side){
   max=Math.max(240,main.clientWidth-250);const width=Math.max(240,Math.min(max,preferredWidth));main.style.setProperty('--chat-width',width+'px');panel.style.removeProperty('height');panel.style.removeProperty('max-height');bar.setAttribute('aria-valuenow',String(Math.round(width)));
  }else{
   const header=main.querySelector('.topbar').getBoundingClientRect().height,composer=main.querySelector('.composer-area').getBoundingClientRect().height;
   max=Math.max(120,main.clientHeight-header-composer-120);
   if(preferred){panel.style.height=Math.max(120,Math.min(max,preferred))+'px';panel.style.maxHeight=max+'px';}else{panel.style.removeProperty('height');panel.style.removeProperty('max-height');}
   bar.setAttribute('aria-valuenow',String(Math.round(panel.getBoundingClientRect().height)));
  }
  bar.setAttribute('aria-valuemin',side?'240':'120');bar.setAttribute('aria-valuemax',String(Math.round(max)));
 }
 function set(value){if(side)preferredWidth=Math.max(240,Math.min(max,value));else preferred=Math.max(120,Math.min(max,value));layout();}
 bar.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();bar.focus();drag={id:e.pointerId,coordinate:side?e.clientX:e.clientY,value:Number(bar.getAttribute('aria-valuenow')),side,sign:side&&shell.classList.contains('chat-right')?-1:1};bar.setPointerCapture(e.pointerId);document.body.classList.add(side?'resizing-chat-side':'resizing-chat');};
 bar.onpointermove=e=>{if(drag?.id===e.pointerId&&drag.side===side)set(drag.value+((side?e.clientX:e.clientY)-drag.coordinate)*drag.sign);};
 const end=()=>{drag=null;document.body.classList.remove('resizing-chat','resizing-chat-side');save();};bar.onpointerup=end;bar.onpointercancel=end;bar.onlostpointercapture=end;
 bar.ondblclick=()=>{if(side)preferredWidth=320;else preferred=null;layout();save();};
 bar.onkeydown=e=>{const keys=side?['ArrowLeft','ArrowRight']:['ArrowUp','ArrowDown'];if(![...keys,'Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){if(side)preferredWidth=320;else preferred=null;layout();}else set(Number(bar.getAttribute('aria-valuenow'))+(e.key===keys[0]?-1:1)*(side&&shell.classList.contains('chat-right')?-1:1)*(e.shiftKey?40:10));save();};
 const observer=new ResizeObserver(layout);observer.observe(main);observer.observe(panel);
 new MutationObserver(layout).observe(panel,{attributes:true,attributeFilter:['hidden']});new MutationObserver(layout).observe(shell,{attributes:true,attributeFilter:['class']});layout();
}
