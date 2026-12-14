// Skunkie: tap to dance; once the hero scrolls away he follows the reader,
// sliding down a ladder on the way down and firing rocket boosters on the way up.
(()=>{
const stage=document.querySelector('.skunkie-stage');
if(!stage)return;
const hero=stage.querySelector('.skunkie');
const hit=stage.querySelector('.skunkie-hit');
const bubble=stage.querySelector('.skunkie-bubble');
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const lines=['Watch this!','Busting a move!','Websites? Easy.','Admin? Automated.','Tech sorted. Time to dance.','One more?'];
let lineIndex=0,move=0,bubbleTimer;

const notes=(el)=>{
if(reduceMotion.matches)return;
const box=el.getBoundingClientRect();
for(let i=0;i<3;i++){
const n=document.createElement('span');
n.className='sk-note';n.textContent=i%2?'♫':'♪';n.setAttribute('aria-hidden','true');
n.style.left=(box.left+box.width*(.2+.3*i)+scrollX)+'px';
n.style.top=(box.top+box.height*.25+scrollY)+'px';
n.style.animationDelay=(i*.18)+'s';
document.body.append(n);
setTimeout(()=>n.remove(),1800);
}
};

const dance=(el,speak)=>{
move=move%3+1;
el.classList.remove('is-dance-1','is-dance-2','is-dance-3');
void el.getBoundingClientRect();
el.classList.add('is-dance-'+move);
clearTimeout(el._danceTimer);
el._danceTimer=setTimeout(()=>el.classList.remove('is-dance-'+move),1850);
notes(el);
if(speak&&bubble){
bubble.textContent=lines[lineIndex++%lines.length];
bubble.classList.add('is-on');
clearTimeout(bubbleTimer);
bubbleTimer=setTimeout(()=>bubble.classList.remove('is-on'),1900);
}
};
hit.addEventListener('click',()=>dance(hero,true));

// Scroll companion: once the hero is mostly scrolled past, Skunkie leaves it for the ladder
const companion=document.createElement('div');
companion.className='skunkie-companion';
companion.setAttribute('aria-hidden','true');
const ladder=document.createElement('div');ladder.className='skunkie-ladder';
const mini=document.createElement('button');
mini.type='button';mini.tabIndex=-1;mini.className='skunkie-mini skunkie is-hang';
mini.append(hero.querySelector('svg').cloneNode(true));
companion.append(ladder,mini);
document.body.append(companion);
mini.addEventListener('click',()=>dance(mini,false));

let visible=false,y=-160,target=-160,frame=0,lastMode='';
const setMode=(mode)=>{if(mode===lastMode)return;mini.classList.remove('is-slide','is-rocket','is-hang');mini.classList.add('is-'+mode);lastMode=mode};
const measure=()=>{
const railHeight=companion.clientHeight-mini.offsetHeight;
const max=document.documentElement.scrollHeight-innerHeight;
const progress=max>0?Math.min(1,Math.max(0,scrollY/max)):0;
target=visible?progress*railHeight:-mini.offsetHeight-40;
};
const tick=()=>{
const diff=target-y;
if(Math.abs(diff)<.5){y=target;setMode('hang');frame=0}
else{y+=diff*.12;setMode(diff>0?'slide':'rocket');frame=requestAnimationFrame(tick)}
mini.style.transform='translate3d(0,'+y.toFixed(1)+'px,0)';
};
const update=()=>{measure();if(!frame)frame=requestAnimationFrame(tick)};

const observer=new IntersectionObserver(([entry])=>{
visible=entry.intersectionRatio<.7&&entry.boundingClientRect.top<0;
companion.classList.toggle('is-visible',visible);
stage.classList.toggle('is-away',visible);
update();
},{threshold:[0,.7,1]});
observer.observe(stage);
addEventListener('scroll',update,{passive:true});
addEventListener('resize',update);
update();
})();
