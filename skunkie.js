// Skunkie: tap to dance; once the hero scrolls away he follows the reader,
// sliding down a ladder on the way down and firing rocket boosters on the way up.
// Frames come from assets/skunkie-sprite.webp (29 cells of 288x384):
// 0-5 idle, 6-11 wave, 12-17 arms out, 18-21 talking, 22 big smile, 23-28 small wave.
(()=>{
const stage=document.querySelector('.skunkie-stage');
if(!stage)return;
const FRAMES=29;
const SEQ={idle:[0,1,2,3,4,5],wave:[6,7,8,9,10,11,8,9,10,11],hang:[23,24,25,26,27,28],
dance:[12,13,14,15,16,17,22,19,20,21,14,15,16,22]};
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const hit=stage.querySelector('.skunkie-hit');
const bubble=stage.querySelector('.skunkie-bubble');
const lines=['Watch this!','Busting a move!','Websites? Easy.','Admin? Automated.','Tech sorted. Time to dance.','One more?'];
let lineIndex=0,move=0,bubbleTimer;

// A tiny frame player for one sprite element.
const player=(sprite)=>{
let timer,current=-1;
const show=i=>{if(i!==current){current=i;sprite.style.backgroundPosition=(i/(FRAMES-1)*100)+'% 0'}};
const play=(frames,ms,loop,done)=>{
clearTimeout(timer);let k=0;
const step=()=>{show(frames[k]);k++;
if(k<frames.length)timer=setTimeout(step,ms);
else if(loop){k=0;timer=setTimeout(step,ms)}
else if(done)timer=setTimeout(done,ms)};
step();
};
return{show,play,stop:()=>clearTimeout(timer)};
};

const big=stage.querySelector('.skunkie-sprite');
const bigPlayer=player(big);
const idle=()=>reduceMotion.matches?bigPlayer.show(0):bigPlayer.play(SEQ.idle,320,true);

const sheet=new Image();
sheet.decoding='async';
sheet.src='assets/skunkie-sprite.webp';
sheet.decode().then(()=>{
document.querySelectorAll('.skunkie-sprite').forEach(s=>s.classList.add('is-ready'));
if(reduceMotion.matches)return idle();
bigPlayer.play(SEQ.wave,200,false,idle);
}).catch(()=>{});

const notes=(el)=>{
if(reduceMotion.matches)return;
const box=el.getBoundingClientRect();
for(let i=0;i<3;i++){
const n=document.createElement('span');
n.className='sk-note';n.textContent=i%2?'♫':'♪';n.setAttribute('aria-hidden','true');
n.style.left=(box.left+box.width*(.15+.3*i)+scrollX)+'px';
n.style.top=(box.top+box.height*.2+scrollY)+'px';
n.style.animationDelay=(i*.18)+'s';
document.body.append(n);
setTimeout(()=>n.remove(),1800);
}
};

const dance=(host,p,after)=>{
move=move%3+1;
host.classList.remove('is-dance-1','is-dance-2','is-dance-3');
void host.offsetWidth;
host.classList.add('is-dance-'+move);
clearTimeout(host._danceTimer);
host._danceTimer=setTimeout(()=>host.classList.remove('is-dance-'+move),1750);
if(big.classList.contains('is-ready'))p.play(SEQ.dance,125,false,after);
notes(host);
};
hit.addEventListener('click',()=>{
dance(hit,bigPlayer,idle);
if(!bubble)return;
bubble.textContent=lines[lineIndex++%lines.length];
bubble.classList.add('is-on');
clearTimeout(bubbleTimer);
bubbleTimer=setTimeout(()=>bubble.classList.remove('is-on'),1900);
});
idle();

// Scroll companion: once the hero is mostly scrolled past, Skunkie leaves it for the ladder.
if(reduceMotion.matches)return;
const companion=document.createElement('div');
companion.className='skunkie-companion';
companion.setAttribute('aria-hidden','true');
companion.innerHTML='<div class="skunkie-ladder"></div><button type="button" tabindex="-1" class="skunkie-mini is-hang"><span class="skunkie-body"><span class="skunkie-sprite"></span>'+
'<svg class="skunkie-flames" viewBox="0 0 64 40" preserveAspectRatio="none"><rect class="sk-jet" x="17" y="0" width="10" height="5" rx="2"/><rect class="sk-jet" x="37" y="0" width="10" height="5" rx="2"/>'+
'<path class="sk-flame" d="M17 4Q22 40 27 4Z"/><path class="sk-flame-core" d="M19 4Q22 24 25 4Z"/><path class="sk-flame" d="M37 4Q42 40 47 4Z"/><path class="sk-flame-core" d="M39 4Q42 24 45 4Z"/></svg></span></button>';
document.body.append(companion);
const mini=companion.querySelector('.skunkie-mini');
const miniSprite=mini.querySelector('.skunkie-sprite');
if(big.classList.contains('is-ready'))miniSprite.classList.add('is-ready');
const miniPlayer=player(miniSprite);
let visible=false,y=-160,target=-160,frame=0,mode='';
const setMode=(next)=>{
if(next===mode)return;
mode=next;
mini.classList.remove('is-slide','is-rocket','is-hang');
mini.classList.add('is-'+next);
if(next==='hang')miniPlayer.play(SEQ.hang,220,true);
else miniPlayer.show(next==='slide'?14:22);
};
mini.addEventListener('click',()=>{mode='dance';dance(mini,miniPlayer,()=>setMode('hang'))});
const measure=()=>{
const rail=companion.clientHeight-mini.offsetHeight;
const max=document.documentElement.scrollHeight-innerHeight;
const progress=max>0?Math.min(1,Math.max(0,scrollY/max)):0;
target=visible?progress*rail:-mini.offsetHeight-60;
};
const tick=()=>{
const diff=target-y;
if(Math.abs(diff)<.5){y=target;if(mode!=='dance')setMode('hang');frame=0}
else{y+=diff*.12;setMode(diff>0?'slide':'rocket');frame=requestAnimationFrame(tick)}
mini.style.transform='translate3d(0,'+y.toFixed(1)+'px,0)';
};
const update=()=>{measure();if(!frame)frame=requestAnimationFrame(tick)};
new IntersectionObserver(([entry])=>{
visible=entry.intersectionRatio<.7&&entry.boundingClientRect.top<0;
companion.classList.toggle('is-visible',visible);
stage.classList.toggle('is-away',visible);
update();
},{threshold:[0,.7,1]}).observe(stage);
addEventListener('scroll',update,{passive:true});
addEventListener('resize',update);
update();
})();
