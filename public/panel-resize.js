export function createPanelResize() {
  const shell=document.querySelector('#app');
  let sizes={};try{sizes=JSON.parse(localStorage.getItem('roda-panel-widths')||'{}')||{};}catch{}
  const handles={};let drag;
  const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
  function layout(){
    const width=shell.clientWidth;if(!width)return;
    const mobile=width<=650,collapsed=shell.classList.contains('sidebar-collapsed'),rightVisible=width>1100&&!shell.classList.contains('participants-hidden');
    const right=rightVisible?clamp(Number(sizes.right)|| (width>=1600?260:226),170,380):0;
    const left=collapsed?0:clamp(Number(sizes.left)||(width>=1600?270:width>1100?248:220),150,Math.min(420,width-right-320));
    shell.style.setProperty('--conversations-width',left+'px');shell.style.setProperty('--participants-width',right+'px');
    for(const side of ['left','right']){
      const h=handles[side],value=side==='left'?left:right;
      h.hidden=mobile||(side==='left'?collapsed:!rightVisible);
      h.style.left=(side==='left'?left:width-right)+'px';
      h.setAttribute('aria-valuenow',String(Math.round(value)));
      h.setAttribute('aria-valuemin',side==='left'?'150':'170');h.setAttribute('aria-valuemax',side==='left'?String(Math.min(420,width-right-320)):'380');
    }
  }
  function save(){try{localStorage.setItem('roda-panel-widths',JSON.stringify(sizes));}catch{}}
  function set(side,value){sizes[side]=clamp(value,side==='left'?150:170,Number(handles[side].getAttribute('aria-valuemax')));layout();}
  for(const side of ['left','right']){
    const handle=document.createElement('div');handles[side]=handle;handle.className='panel-resize';handle.dataset.side=side;handle.tabIndex=0;
    handle.setAttribute('role','separator');handle.setAttribute('aria-orientation','vertical');handle.setAttribute('aria-label',side==='left'?'Largura das conversas':'Largura dos participantes');handle.title='Arraste para ajustar · clique duplo para restaurar';shell.append(handle);
    handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();handle.focus();drag={side,id:e.pointerId,x:e.clientX,value:Number(handle.getAttribute('aria-valuenow'))};handle.setPointerCapture(e.pointerId);document.body.classList.add('resizing-panels');};
    handle.onpointermove=e=>{if(drag?.side!==side||drag.id!==e.pointerId)return;set(side,drag.value+(e.clientX-drag.x)*(side==='left'?1:-1));};
    const end=()=>{if(drag?.side!==side)return;drag=null;document.body.classList.remove('resizing-panels');save();};
    handle.onpointerup=end;handle.onpointercancel=end;handle.onlostpointercapture=end;
    handle.ondblclick=()=>{delete sizes[side];layout();save();};
    handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){delete sizes[side];layout();}else set(side,Number(handle.getAttribute('aria-valuenow'))+(e.key==='ArrowRight'?1:-1)*(side==='left'?1:-1)*(e.shiftKey?40:10));save();};
  }
  new ResizeObserver(layout).observe(shell);
  new MutationObserver(layout).observe(shell,{attributes:true,attributeFilter:['class']});
  layout();
}
