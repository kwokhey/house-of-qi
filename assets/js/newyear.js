/* =====================================================================
   HOUSE OF QI · New Year Series (Pre-Order) section
   A dark wine-and-gold band at the top of the section with slow, soft
   fireworks drawn on a canvas: champagne gold, rose gold, crimson and
   warm white, with gentle trails and a fine glitter that drifts down.
   Runs only while the band is on screen; still picture for reduced motion.
   ===================================================================== */
(function(){
  const PAL=[['#FFE9B8','#F2D49B','#D9AE55'],['#FFF6E6','#F2D49B','#E9C46A'],['#FFD3D8','#E8A0A8','#C9706F'],['#FFC2B8','#E0525F','#A8263A'],['#FFF1C9','#FFFFFF','#E9C46A']];
  const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let band=null,cv=null,cx=null,W=0,H=0,DPR=1,run=false,raf=0,last=0,next=600,rockets=[],sparks=[],dust=[];

  function attach(){
    const sec=document.getElementById('sec-newyear');if(!sec||sec.dataset.ny)return;sec.dataset.ny=1;sec.classList.add('ny-sec');
    const head=sec.querySelector('.sec-head');if(!head)return;
    const sub=document.createElement('p');sub.className='ny-sub';sub.innerHTML='<span>Pre-order now</span><i></i><span>50% deposit reserves your piece</span>';head.after(sub);
    band=document.createElement('div');band.className='ny-band';band.setAttribute('aria-hidden','true');band.innerHTML='<canvas></canvas>';sec.prepend(band);
    cv=band.querySelector('canvas');cx=cv.getContext('2d');size();
    new ResizeObserver(size).observe(sec);
    new IntersectionObserver(es=>{const v=es[0].isIntersecting;if(v&&!run&&!RM){run=true;last=performance.now();raf=requestAnimationFrame(tick)}else if(!v){run=false;cancelAnimationFrame(raf)}},{threshold:0}).observe(band);
    if(RM)still();
  }
  function size(){
    if(!band)return;const sec=band.parentNode,sub=sec.querySelector('.ny-sub');
    const h=sub?sub.offsetTop+sub.offsetHeight+34:300;band.style.height=h+'px';
    DPR=Math.min(2,window.devicePixelRatio||1);W=band.clientWidth;H=h;cv.width=W*DPR;cv.height=H*DPR;cv.style.width=W+'px';cv.style.height=H+'px';cx.setTransform(DPR,0,0,DPR,0,0);
    if(!dust.length)for(let i=0;i<Math.round(W/9);i++)dust.push(mkDust(true));
    if(RM)still();
  }
  const rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.random()*a.length|0];
  function mkDust(any){return{x:rnd(0,W),y:any?rnd(0,H):-4,r:rnd(.4,1.3),vy:rnd(4,11),vx:rnd(-3,3),ph:rnd(0,6.28),tw:rnd(.6,1.8)}}

  function launch(){
    const x=rnd(W*.08,W*.92),ty=rnd(H*.14,H*.42);
    rockets.push({x,y:H+6,sx:x,ty,t:0,dur:rnd(1.5,2.2),pal:pick(PAL),kind:pick(['peony','peony','ring','willow','crackle'])});
  }
  function burst(r){
    const n=r.kind==='ring'?64:r.kind==='willow'?80:96,R=Math.min(H*rnd(.3,.42),W*.22),sp=R*60*(1-(r.kind==='willow'?.93:.955))*(r.kind==='willow'?1.2:1);
    const tilt=rnd(0,6.28);
    for(let i=0;i<n;i++){
      const a=(i/n)*6.283+tilt,v=r.kind==='ring'?sp:sp*Math.sqrt(rnd(.15,1));
      const c=i%5===0?r.pal[0]:i%2?r.pal[1]:r.pal[2];
      sparks.push({x:r.x,y:r.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v*(r.kind==='ring'?.62:1),life:0,max:r.kind==='willow'?rnd(3.2,4.2):rnd(2.2,3),c,
        g:r.kind==='willow'?26:16,drag:r.kind==='willow'?.93:.955,trail:[],tw:r.kind==='crackle',w:r.kind==='willow'?1.2:1.7});
    }
    // a soft glow where it opened
    sparks.push({glow:1,x:r.x,y:r.y,life:0,max:.9,c:r.pal[1]});
  }
  function tick(now){
    if(!run)return;let dt=Math.min(.05,(now-last)/1000);last=now;
    next-=dt*1000;if(next<=0){launch();next=W>700?rnd(1100,2000):rnd(1500,2500);if(Math.random()<(W>700?.4:.2))setTimeout(launch,rnd(300,700))}
    cx.clearRect(0,0,W,H);cx.globalCompositeOperation='lighter';
    // glitter drifting down
    for(const d of dust){d.y+=d.vy*dt;d.x+=d.vx*dt;d.ph+=dt*d.tw;if(d.y>H+4){Object.assign(d,mkDust(false))}
      const a=.18+.22*Math.sin(d.ph);cx.fillStyle=`rgba(242,212,155,${a.toFixed(3)})`;cx.beginPath();cx.arc(d.x,d.y,d.r,0,6.283);cx.fill()}
    // rockets: a slow rising streak that eases out
    for(let i=rockets.length-1;i>=0;i--){const r=rockets[i];r.t+=dt;const p=Math.min(1,r.t/r.dur),e=1-Math.pow(1-p,3);
      const py=r.y;r.y=H+6-(H+6-r.ty)*e;r.x=r.sx+Math.sin(r.t*3)*1.2;
      const g=cx.createLinearGradient(r.x,r.y,r.x,r.y+26);g.addColorStop(0,'rgba(255,241,201,.9)');g.addColorStop(1,'rgba(255,241,201,0)');
      cx.strokeStyle=g;cx.lineWidth=1.4;cx.beginPath();cx.moveTo(r.x,r.y);cx.lineTo(r.x,Math.max(r.y+2,py+18));cx.stroke();
      if(p>=1){burst(r);rockets.splice(i,1)}}
    // sparks with short fading trails
    for(let i=sparks.length-1;i>=0;i--){const s=sparks[i];s.life+=dt;const k=1-s.life/s.max;if(k<=0){sparks.splice(i,1);continue}
      if(s.glow){const rad=110*(1-k*.4);const g=cx.createRadialGradient(s.x,s.y,0,s.x,s.y,rad);g.addColorStop(0,hexA(s.c,.3*k));g.addColorStop(1,hexA(s.c,0));cx.fillStyle=g;cx.beginPath();cx.arc(s.x,s.y,rad,0,6.283);cx.fill();continue}
      s.trail.push([s.x,s.y]);if(s.trail.length>10)s.trail.shift();
      s.vx*=Math.pow(s.drag,dt*60);s.vy=s.vy*Math.pow(s.drag,dt*60)+s.g*dt;s.x+=s.vx*dt;s.y+=s.vy*dt;
      let al=Math.pow(k,1.4);if(s.tw&&k<.45)al*=Math.random()<.5?1:.15;
      cx.strokeStyle=hexA(s.c,al*.55);cx.lineWidth=s.w;cx.lineCap='round';cx.beginPath();const t0=s.trail[0];cx.moveTo(t0[0],t0[1]);for(const t of s.trail)cx.lineTo(t[0],t[1]);cx.lineTo(s.x,s.y);cx.stroke();
      cx.fillStyle=hexA(s.c,al);cx.beginPath();cx.arc(s.x,s.y,s.w*.9,0,6.283);cx.fill()}
    cx.globalCompositeOperation='source-over';
    raf=requestAnimationFrame(tick);
  }
  function still(){ // reduced motion: a few soft, frozen bursts
    if(!cx)return;cx.clearRect(0,0,W,H);cx.globalCompositeOperation='lighter';
    [[.2,.32,0],[.55,.22,1],[.82,.38,2]].forEach(([fx,fy,p])=>{const x=W*fx,y=H*fy,pal=PAL[p],R=Math.min(W,H)*.22;
      for(let i=0;i<48;i++){const a=i/48*6.283;cx.strokeStyle=hexA(pal[i%3],.5);cx.lineWidth=1.2;cx.beginPath();cx.moveTo(x+Math.cos(a)*R*.35,y+Math.sin(a)*R*.35);cx.lineTo(x+Math.cos(a)*R,y+Math.sin(a)*R);cx.stroke()}});
    cx.globalCompositeOperation='source-over';
  }
  function hexA(h,a){const n=parseInt(h.slice(1),16);return`rgba(${n>>16},${n>>8&255},${n&255},${Math.max(0,Math.min(1,a)).toFixed(3)})`}
  document.addEventListener('visibilitychange',()=>{if(document.hidden){run=false;cancelAnimationFrame(raf)}});

  // the shop re-draws its home page (data load, resize), so watch for the section
  function watch(){const hb=document.getElementById('homeBody');if(!hb)return;
    new MutationObserver(()=>{const s=document.getElementById('sec-newyear');if(s&&!s.dataset.ny){band=null;rockets=[];sparks=[];dust=[];run=false;cancelAnimationFrame(raf);attach()}}).observe(hb,{childList:true});attach()}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
})();
