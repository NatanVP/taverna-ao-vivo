let active;
export function openImageLightbox(source, file) {
  active?.close();
  const previous=document.activeElement, viewer=document.createElement('dialog');
  viewer.className='image-lightbox';viewer.setAttribute('aria-label','Visualizador de imagem');
  const image=document.createElement('img');image.src=source.src;image.alt=file.name;
  const tools=document.createElement('div');tools.className='image-lightbox-tools';
  const original=document.createElement('a');original.textContent='Abrir original / baixar';original.href='/api/files/'+encodeURIComponent(file.id);original.download=file.name;
  const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Fechar imagem');
  tools.append(original,close);viewer.append(image,tools);document.body.append(viewer);
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  viewer.addEventListener('close',()=>{viewer.remove();document.body.style.overflow=overflow;if(previous?.isConnected)previous.focus();if(active===viewer)active=null;},{once:true});
  close.onclick=()=>viewer.close();viewer.onclick=e=>{if(e.target===viewer)viewer.close();};
  active=viewer;viewer.showModal();close.focus();
}
