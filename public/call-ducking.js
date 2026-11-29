// Local media only. Voice never passes through these gains.
export class LocalDucking {
 constructor(clock=()=>performance.now()){this.clock=clock;this.from=this.target=1;this.started=clock();this.duration=.06;this.stages=new Map();this.listeners=new Set();}
 get factor(){return this.target+(this.from-this.target)*Math.exp(-(this.clock()-this.started)/(this.duration*1000));}
 update(speaking,settings){
  const raw=Number(settings.duckingAmount??65),amount=Number.isFinite(raw)?Math.min(100,Math.max(0,raw)):65;
  const target=settings.ducking!==false&&speaking?1-amount/100:1;
  if(target===this.target)return;
  this.from=this.factor;this.target=target;this.started=this.clock();this.duration=target<this.from ? .06 : .3;
  for(const [gain,context]of this.stages)gain.gain.setTargetAtTime(target,context.currentTime,this.duration);
  clearTimeout(this.timer);this.tick();
 }
 stage(context){
  const gain=context.createGain();gain.gain.value=this.factor;gain.gain.setTargetAtTime(this.target,context.currentTime,this.duration);this.stages.set(gain,context);
  return {gain,dispose:()=>{this.stages.delete(gain);gain.disconnect();}};
 }
 subscribe(fn){this.listeners.add(fn);return ()=>{this.listeners.delete(fn);if(!this.listeners.size)clearTimeout(this.timer);};}
 tick(){for(const fn of this.listeners)fn(this.factor);if(this.listeners.size&&Math.abs(this.factor-this.target)>.001)this.timer=setTimeout(()=>this.tick(),40);}
}
export function duckingControls(c){
 c.section('Atenuação de mídia');const enabled=c.check('Abaixar outros sons enquanto alguém fala','ducking'),amount=c.range('Redução dos outros sons (%)','duckingAmount',0,100);
 enabled.style.accentColor=amount.style.accentColor='var(--accent)';
 c.note('Abaixa suavemente música, painel de sons e áudio das transmissões durante voz remota. Só neste aparelho; as vozes mantêm o volume.');
}
