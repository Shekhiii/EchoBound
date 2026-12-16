// game.js
const cv=document.getElementById('c'),ctx=cv.getContext('2d');
const W=960,H=540,T=40;
const hud={lvl:document.getElementById('lvl'),orbs:document.getElementById('orbs'),echo:document.getElementById('echo')};
const menu=document.getElementById('menu'),msg=document.getElementById('msg');

// 24 cols x 13 rows. p=[col,row,width] platforms, s=[col,row,count] spikes, g=[from,to] floor gaps, o=orbs, P=start, E=exit
const LEVELS=[
{P:[1,11],E:[22,11],p:[[11,10,2]],o:[[6,10],[12,9],[17,10]]},
{P:[1,11],E:[22,11],s:[[10,11,2]],o:[[10,9],[16,11]]},
{P:[1,11],E:[22,11],g:[[8,9],[15,16]],o:[[8,10],[15,10]]},
{P:[1,11],E:[21,3],p:[[4,10,3],[9,8,3],[14,6,3],[19,4,4]],o:[[5,9],[10,7],[15,5]]},
{P:[1,11],E:[22,11],s:[[6,11,3],[14,11,3]],p:[[6,9,3],[14,9,3]],o:[[7,8],[15,8],[20,11]]},
{P:[1,11],E:[22,11],g:[[6,16]],p:[[7,11,2],[11,10,2],[15,11,2]],o:[[8,10],[12,9],[16,10]]},
{P:[1,11],E:[13,2],p:[[2,10,3],[7,8,3],[2,6,3],[7,4,3],[12,3,3]],o:[[3,9],[8,7],[3,5],[8,3]]},
{P:[1,11],E:[22,11],s:[[4,11,16]],p:[[5,10,2],[9,9,2],[13,10,2],[17,9,2]],o:[[6,9],[10,8],[14,9],[18,8]]},
{P:[1,11],E:[22,11],g:[[9,10],[17,18]],s:[[4,11,2],[13,11,2]],p:[[19,10,3]],o:[[4,9],[9,10],[13,9],[20,9]]},
{P:[1,11],E:[20,7],g:[[12,13]],s:[[8,11,2],[17,11,2]],p:[[14,10,3],[18,8,3]],o:[[5,10],[9,9],[15,9],[19,7]]}
];

let state='menu',li=0,level,player,orbs,spikes,solids,exit,collected,total;
let pulses=[],reveal=0,cooldown=0,shake=0,particles=[],t=0;
const keys={};
const ECHO_COOLDOWN=1.2,REVEAL_TIME=3,PULSE_SPEED=420,PULSE_MAX=300;

let ac;
function beep(f,d,type='sine',v=.15,slide=0){
  try{
    ac=ac||new (window.AudioContext||window.webkitAudioContext)();
    const o=ac.createOscillator(),g=ac.createGain();
    o.type=type;o.frequency.setValueAtTime(f,ac.currentTime);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,f+slide),ac.currentTime+d);
    g.gain.setValueAtTime(v,ac.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,ac.currentTime+d);
    o.connect(g);g.connect(ac.destination);o.start();o.stop(ac.currentTime+d);
  }catch(e){}
}

function load(i){
  const d=LEVELS[i];level=d;solids=[];spikes=[];orbs=[];collected=0;
  const gap=c=>d.g&&d.g.some(g=>c>=g[0]&&c<=g[1]);
  for(let c=0;c<24;c++)if(!gap(c))solids.push({x:c*T,y:12*T,w:T,h:T});
  (d.p||[]).forEach(([c,r,w])=>solids.push({x:c*T,y:r*T,w:w*T,h:T}));
  (d.s||[]).forEach(([c,r,n])=>spikes.push({x:c*T+6,y:r*T+T/2,w:n*T-12,h:T/2}));
  d.o.forEach(([c,r])=>orbs.push({x:c*T+T/2,y:r*T+T/2,got:false}));
  const px=d.P[0]*T,py=d.P[1]*T;
  player={x:px+8,y:py+4,w:22,h:30,vx:0,vy:0,ground:false,sx:px+8,sy:py+4};
  exit={x:d.E[0]*T,y:d.E[1]*T,w:T,h:T};
  total=orbs.length;pulses=[];reveal=0;cooldown=0;particles=[];
  updateHUD();
}
function updateHUD(){
  hud.lvl.textContent='Level '+(li+1);
  hud.orbs.textContent='Orbs '+collected+'/'+total;
  hud.echo.style.opacity=cooldown>0?.3:1;
}
function say(s,ms=2000){msg.textContent=s;msg.style.opacity=1;setTimeout(()=>msg.style.opacity=0,ms)}

function echo(){
  if(cooldown>0||state!=='play')return;
  pulses.push({x:player.x+player.w/2,y:player.y+player.h/2,r:0});
  reveal=REVEAL_TIME;cooldown=ECHO_COOLDOWN;
  beep(300,.5,'sine',.2,600);
}
function die(){
  shake=.3;beep(120,.4,'sawtooth',.2,-80);
  for(let i=0;i<20;i++)particles.push({x:player.x+11,y:player.y+15,vx:(Math.random()-.5)*300,vy:(Math.random()-.5)*300,l:.6});
  player.x=player.sx;player.y=player.sy;player.vx=player.vy=0;
  reveal=1.2;
}
const hit=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;

function update(dt){
  t+=dt;
  if(cooldown>0){cooldown-=dt;if(cooldown<=0)updateHUD()}
  if(reveal>0)reveal-=dt;
  if(shake>0)shake-=dt;
  pulses.forEach(p=>p.r+=PULSE_SPEED*dt);
  pulses=pulses.filter(p=>p.r<PULSE_MAX+80);
  particles.forEach(p=>{p.x+=p.vx*dt;p.y+=p.vy*dt;p.l-=dt});
  particles=particles.filter(p=>p.l>0);
  if(state!=='play')return;

  const L=keys.ArrowLeft||keys.a,R=keys.ArrowRight||keys.d;
  const acc=1800,max=240;
  if(L)player.vx-=acc*dt;else if(R)player.vx+=acc*dt;
  else player.vx*=Math.pow(.0001,dt);
  player.vx=Math.max(-max,Math.min(max,player.vx));
  if((keys.ArrowUp||keys.w)&&player.ground){player.vy=-720;player.ground=false;beep(500,.15,'square',.06,200)}
  player.vy+=1600*dt;if(player.vy>900)player.vy=900;

  player.x+=player.vx*dt;
  for(const s of solids)if(hit(player,s)){
    if(player.vx>0)player.x=s.x-player.w;else if(player.vx<0)player.x=s.x+s.w;
    player.vx=0;
  }
  player.y+=player.vy*dt;player.ground=false;
  for(const s of solids)if(hit(player,s)){
    if(player.vy>0){player.y=s.y-player.h;player.ground=true}
    else player.y=s.y+s.h;
    player.vy=0;
  }
  if(player.x<0)player.x=0;
  if(player.x+player.w>W)player.x=W-player.w;
  if(player.y>H+100)die();
  for(const s of spikes)if(hit(player,s)){die();break}
  for(const o of orbs)if(!o.got&&Math.hypot(o.x-player.x-11,o.y-player.y-15)<24){
    o.got=true;collected++;updateHUD();beep(800,.2,'triangle',.15,400);
    for(let i=0;i<10;i++)particles.push({x:o.x,y:o.y,vx:(Math.random()-.5)*200,vy:(Math.random()-.5)*200,l:.5});
  }
  if(hit(player,exit)){
    if(collected>=total){
      beep(600,.5,'sine',.2,600);
      li++;
      if(li>=LEVELS.length){state='win';menu.style.display='flex';menu.querySelector('h1').textContent='YOU ESCAPED';document.getElementById('play').textContent='PLAY AGAIN';li=0}
      else{load(li);say('Level '+(li+1))}
    }else say('Collect all orbs first!',1200);
  }
}

function visibility(x,y){
  if(reveal<=0)return 0;
  const d=Math.hypot(x-(player.x+11),y-(player.y+15));
  const base=Math.min(1,reveal/1.2);
  let v=0;
  for(const p of pulses){
    if(d<p.r&&d<PULSE_MAX)v=Math.max(v,base*(1-d/PULSE_MAX*.6));
  }
  if(!pulses.length&&d<PULSE_MAX)v=base*.5;
  return v;
}
function visRect(r){
  return Math.max(visibility(r.x+r.w/2,r.y+r.h/2),visibility(r.x,r.y),visibility(r.x+r.w,r.y+r.h),visibility(r.x+r.w,r.y),visibility(r.x,r.y+r.h));
}

function draw(){
  ctx.setTransform(1,0,0,1,0,0);
  ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
  if(shake>0)ctx.translate((Math.random()-.5)*10,(Math.random()-.5)*10);

  for(const s of solids){
    const v=visRect(s);if(v<=0)continue;
    ctx.globalAlpha=v;ctx.fillStyle='#1b6a8a';ctx.fillRect(s.x,s.y,s.w,s.h);
    ctx.strokeStyle='#6ff';ctx.lineWidth=2;ctx.strokeRect(s.x+1,s.y+1,s.w-2,s.h-2);
  }
  for(const s of spikes){
    const v=visRect(s);if(v<=0)continue;
    ctx.globalAlpha=v;ctx.fillStyle='#f35';
    const n=Math.round(s.w/28)||1,w=s.w/n;
    for(let i=0;i<n;i++){ctx.beginPath();ctx.moveTo(s.x+i*w,s.y+s.h);ctx.lineTo(s.x+i*w+w/2,s.y);ctx.lineTo(s.x+(i+1)*w,s.y+s.h);ctx.fill()}
  }
  {
    const v=collected>=total?1:Math.max(visRect(exit),.25);
    ctx.globalAlpha=v;ctx.fillStyle=collected>=total?'#4f8':'#555';
    ctx.fillRect(exit.x+6,exit.y+2,exit.w-12,exit.h-2);
    ctx.strokeStyle='#fff';ctx.strokeRect(exit.x+6,exit.y+2,exit.w-12,exit.h-2);
  }
  for(const o of orbs){
    if(o.got)continue;
    const v=Math.max(visibility(o.x,o.y),.08);
    ctx.globalAlpha=v;ctx.fillStyle='#fd3';
    ctx.beginPath();ctx.arc(o.x,o.y,8+Math.sin(t*4+o.x)*2,0,7);ctx.fill();
    ctx.globalAlpha=v*.4;ctx.beginPath();ctx.arc(o.x,o.y,16,0,7);ctx.fill();
  }
  ctx.globalAlpha=1;
  for(const p of pulses){
    const a=Math.max(0,1-p.r/PULSE_MAX);
    ctx.strokeStyle=`rgba(80,255,255,${a})`;ctx.lineWidth=3;
    ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.stroke();
  }
  for(const p of particles){ctx.globalAlpha=Math.max(0,p.l*2);ctx.fillStyle='#4ff';ctx.fillRect(p.x,p.y,3,3)}
  ctx.globalAlpha=1;
  const g=ctx.createRadialGradient(player.x+11,player.y+15,2,player.x+11,player.y+15,40);
  g.addColorStop(0,'rgba(80,255,255,.35)');g.addColorStop(1,'rgba(80,255,255,0)');
  ctx.fillStyle=g;ctx.fillRect(player.x-30,player.y-25,82,82);
  ctx.fillStyle='#fff';ctx.fillRect(player.x,player.y,player.w,player.h);
  ctx.fillStyle='#000';ctx.fillRect(player.x+(player.vx<0?4:12),player.y+8,5,5);
}

let last=0;
function loop(ts){
  const dt=Math.min(.033,(ts-last)/1000||0);last=ts;
  if(state!=='menu'||level){update(dt);if(level)draw()}
  requestAnimationFrame(loop);
}

addEventListener('keydown',e=>{
  const k=e.key.length===1?e.key.toLowerCase():e.key;
  keys[k]=true;
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();
  if(e.key===' '&&!e.repeat)echo();
},{passive:false});
addEventListener('keyup',e=>{keys[e.key.length===1?e.key.toLowerCase():e.key]=false});

document.getElementById('play').onclick=()=>{
  menu.style.display='none';menu.querySelector('h1').textContent='ECHOBOUND';
  li=0;load(li);state='play';
  say('Press SPACE to send an echo',2500);
  beep(440,.2);
};
load(0);
requestAnimationFrame(loop);