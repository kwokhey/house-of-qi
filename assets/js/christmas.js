/* =====================================================================
   HOUSE OF QI · Christmas theme
   Added to shop pages while Admin → Marketing → Seasonal theme is on Christmas.
   Prices are not changed here: the Christmas Sale runs on the server, so
   checkout, receipts and reports all use the same discounted price.
   ===================================================================== */
(function(){
  /* ---- 1. Colour groups for the Christmas collection (the pieces and the % come from the shop: Marketing → Seasonal theme / Sales) ---- */
  /* grouped by each piece's colour (the shop's colour families); the pieces themselves are the Christmas Sale's list */
  const GROUPS=[
    {k:'red',  name:'Christmas Red', note:'Garnet, red jasper, carnelian and sunstone: warmth, love and good fortune'},
    {k:'green',name:'Evergreen',     note:'Jade, emerald, peridot and green garnet: growth and renewal for the new year'},
    {k:'white',name:'Winter Snow',   note:'Clear quartz, moonstone and selenite: calm, clarity and a fresh start'},
    {k:'pink', name:'Rose Pink',     note:'Rose quartz, rhodochrosite and thulite: love, kindness and warm wishes'},
    {k:'blue', name:'Ice Blue',      note:'Larimar, aquamarine and blue lace agate: peace and calm for the holidays'},
  ];
  const GROUP=new Proxy({},{get:(o,id)=>{const m=(typeof BY!=='undefined'&&BY[id])||null;return m&&m.colour||''}});
  const LIM=8;let xmAll=false,xmK='';
  function xmPaint(){let n=0,tot=0;document.querySelectorAll('.xm-grid [data-xg]').forEach(b=>{const hit=!xmK||b.dataset.xg===xmK;b.hidden=!hit;if(hit){tot++;b.classList.toggle('xm-cut',!xmAll&&n>=LIM);n++}});
    const mb=document.getElementById('xmMore');if(mb){mb.hidden=xmAll||tot<=LIM;mb.textContent=`Show all ${tot} pieces`}}
  /* Tea & Qi online session poster (shown until the session is over) */
  const EVENT={img:'/assets/img/tea-and-qi-2026.webp',fallback:'/assets/img/tea-and-qi-2026.jpg',url:'https://tea-and-qi.soleiltrinitybyjessielee.com/',until:Date.parse('2026-12-16T00:00:00+08:00')};
  const TH=()=>(typeof CFG!=='undefined'&&CFG.theme)||{ids:[],percent:10,saleName:'Christmas Sale'};

  /* ---- 2. Christmas words on the announcement bar and banner ---- */
  const _f=window.fetch.bind(window);
  window.fetch=async function(u,o){
    const r=await _f(u,o);
    if(typeof u==='string'&&/^\/api\/catalog/.test(u)&&r.ok){
      try{const d=await r.clone().json();const t=d.theme||{};
        if(!d.announce&&t.ids&&t.ids.length)d.announce={text:t.saleOn?`🎄 ${t.saleName||'Christmas Sale'} · ${t.percent||10}% off the Christmas Collection`:`🎄 ${t.saleName||'Christmas Sale'} · coming soon`};
        if(d.banner)d.banner={...d.banner,title:'A crystal Christmas|gifts that carry meaning',text:'Hand-picked natural crystals for the season. Red for love, green for growth, white for peace and gold for abundance.',cta:'Shop the Christmas collection'};
        return new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}})
      }catch(e){return r}
    }
    return r};

  /* ---- 3. Christmas section on the home page ---- */
  const days=()=>{const n=new Date(),x=new Date(n.getFullYear(),11,25);if(n>x)return 0;return Math.ceil((x-n)/864e5)};
  const ORN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><rect x="10" y="4.5" width="4" height="2.6" rx=".6" fill="currentColor"/><circle cx="12" cy="14.5" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.2 12.5c2.3 1.4 11.3 1.4 13.6 0M5.2 16.5c2.3-1.4 11.3-1.4 13.6 0" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
  function eventSection(){
    if(Date.now()>=EVENT.until)return'';
    return `<section class="sec xm-event gx" id="sec-teaqi"><div class="xm-ev-in">
      <a class="xm-ev-img" href="${EVENT.url}" target="_blank" rel="noopener"><picture><source srcset="${EVENT.img}" type="image/webp"><img src="${EVENT.fallback}" alt="Tea &amp; Qi · A Conscious Gathering. Online Tea &amp; Qi session, Tuesday 15 December 2026, 9:00 PM (GMT+8), live on Zoom. Free registration." width="1024" height="1280" loading="lazy" decoding="async"></picture></a>
      <div class="xm-ev-txt">
        <span class="xm-eye">House of Qi presents</span>
        <h3 class="disp">Tea &amp; <em>Qi</em></h3>
        <p class="xm-ev-sub">A Conscious Gathering · crystals, tea and conscious connection</p>
        <ul class="xm-ev-facts"><li><b>Tuesday, 15 December 2026</b></li><li>9:00 PM (GMT+8)</li><li>Live on Zoom · free registration</li></ul>
        <p>Join us for a soulful tea experience, where crystals, tea and conscious energy come together.</p>
        <a class="xm-ev-btn" href="${EVENT.url}" target="_blank" rel="noopener">Register for free</a>
      </div></div></section>`}
  function xmasSection(){
    const t=TH(),items=(t.ids||[]).map(id=>BY[id]).filter(Boolean);
    if(!items.length)return'';
    const used=GROUPS.filter(g=>items.some(m=>GROUP[m.id]===g.k));
    const d=days();
    return `<section class="sec xm-sec" id="sec-xmas">
      <div class="xm-head gx">
        <span class="xm-eye">${ORN}<span>${d?`${d} day${d===1?'':'s'} to Christmas`:'Merry Christmas'}</span>${ORN}</span>
        <h3 class="disp">The <em>Christmas</em> Collection</h3><span class="zh">圣诞系列</span>
        <p>Hand-picked pieces in the colours of the season.</p>${t.saleOn?`<span class="xm-badge">${esc(t.saleName||'Christmas Sale')} · ${t.percent}% off</span>`:`<span class="xm-badge soon">${esc(t.saleName||'Christmas Sale')} · coming soon</span>`}
        ${used.length>1?`<div class="xm-chips" role="group" aria-label="Christmas colours"><button class="xm-chip on" data-xg="">All <small>${items.length}</small></button>${used.map(g=>`<button class="xm-chip" data-xg="${g.k}"><i class="xm-dot ${g.k}"></i>${g.name}</button>`).join('')}</div>`:''}
        <p class="xm-note" id="xmNote"></p>
      </div>
      <div class="gx"><div class="grid2 xm-grid">${items.map((m,i)=>gcard(m,'tall').replace('<button ',`<button data-xg="${GROUP[m.id]||''}"${i>=LIM?' class-cut':''} `).replace(' class-cut class="gc"',' class="gc xm-cut"')).join('')}</div>
      <div class="xm-more-w"><button type="button" class="xm-more" id="xmMore"${items.length>LIM?'':' hidden'}>Show all ${items.length} pieces</button></div></div>
    </section>`}
  function decorate(){
    const hb=$('#homeBody');if(!hb||typeof BY==='undefined'||!Object.keys(BY).length)return;
    const anchor=hb.querySelector('#ban')||hb.querySelector('.feature')||hb.querySelector('.strip');
    if(!hb.querySelector('#sec-xmas')&&anchor){
      anchor.insertAdjacentHTML('afterend',eventSection());
      const x=xmasSection()||'<i id="sec-xmas" hidden></i>', tb=hb.querySelector('.tabs');
      if(tb)tb.insertAdjacentHTML('afterend',x);else(hb.querySelector('#sec-teaqi')||anchor).insertAdjacentHTML('afterend',x);
    }
    const st=hb.querySelector('.strip');if(st&&!st.dataset.xm){st.dataset.xm=1;st.innerHTML='<span class="dia"></span><span>Season’s greetings from House of Qi</span><span class="dia"></span><span>Merry Christmas &amp; a joyful New Year</span>'}
    const tabs=$('#tabsIn');if(tabs&&!tabs.querySelector('.xm-tab'))tabs.insertAdjacentHTML('afterbegin','<button class="tab xm-tab" data-xgo="1">🎄 Christmas</button>');
    const ft=hb.querySelector('.foot');if(ft&&!ft.querySelector('.xm-foot'))ft.insertAdjacentHTML('afterbegin','<p class="xm-foot">Merry Christmas &amp; a prosperous New Year<span>圣诞快乐 · 新年快乐</span></p>');

  }
  const goX=()=>{const t=$('#sec-xmas');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})};
  window.addEventListener('DOMContentLoaded',()=>{const hb=$('#homeBody');if(!hb)return;
    new MutationObserver(()=>{if(!hb.querySelector('#sec-xmas')&&hb.children.length){try{decorate()}catch(e){console.warn(e)}}}).observe(hb,{childList:true});
  });

  /* ---- 4. Clicks: colour filter, Christmas tab, banner button, checkout off ---- */
  document.addEventListener('click',e=>{
    const c=e.target.closest('.xm-chip');
    if(e.target.closest('#xmMore')){e.preventDefault();e.stopPropagation();xmAll=true;xmPaint();return}
    if(c){const k=c.dataset.xg;xmK=k;document.querySelectorAll('.xm-chip').forEach(b=>b.classList.toggle('on',b===c));xmPaint();
      const g=GROUPS.find(g=>g.k===k),n=$('#xmNote');if(n)n.textContent=g?g.note:'';return}
    if(e.target.closest('[data-xgo]')){e.preventDefault();e.stopPropagation();goX();return}
    if(e.target.closest('.ban-btn')){e.preventDefault();e.stopPropagation();goX();return}
  },true);

  /* ---- 5. Snowfall ---- */
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function snow(){if(calm)return;const c=document.createElement('canvas');c.id='xmSnow';c.setAttribute('aria-hidden','true');document.body.appendChild(c);
    const x=c.getContext('2d');let W,H,F=[];const dpr=Math.min(2,devicePixelRatio||1);
    const size=()=>{W=c.width=innerWidth*dpr;H=c.height=innerHeight*dpr;const n=Math.round(Math.min(90,innerWidth/12));
      F=Array.from({length:n},()=>({x:Math.random()*W,y:Math.random()*H,r:(Math.random()*2.2+.8)*dpr,s:(Math.random()*.5+.35)*dpr,w:Math.random()*6.28,o:Math.random()*.5+.35}))};
    size();addEventListener('resize',size);
    (function t(){x.clearRect(0,0,W,H);F.forEach(f=>{f.y+=f.s;f.w+=.012;f.x+=Math.sin(f.w)*.35*dpr;if(f.y>H+5){f.y=-5;f.x=Math.random()*W}
      x.beginPath();x.arc(f.x,f.y,f.r,0,6.283);x.fillStyle=`rgba(255,255,255,${f.o})`;x.shadowColor='rgba(150,120,90,.35)';x.shadowBlur=3*dpr;x.fill()});requestAnimationFrame(t)})()}

  /* ---- 6. Cursor sparkle trail (mouse only) ---- */
  function trail(){if(calm||!matchMedia('(pointer:fine)').matches)return;let last=0;const C=['#C9A15F','#E8D3A6','#A3283A','#2F6B4F','#FFFFFF'];
    addEventListener('pointermove',e=>{const n=performance.now();if(n-last<28)return;last=n;const s=document.createElement('i');s.className='xm-spark';
      s.style.left=e.clientX+'px';s.style.top=e.clientY+'px';s.style.setProperty('--c',C[Math.random()*C.length|0]);s.style.setProperty('--dx',(Math.random()*24-12)+'px');
      document.body.appendChild(s);setTimeout(()=>s.remove(),900)},{passive:true})}



  /* ---- welcome intro (markup comes from the server so it shows before anything else); once per visit, tap to open sooner ---- */
  (function intro(){
    const el=document.getElementById('xmIntro');if(!el)return;
    try{sessionStorage.setItem('hq_intro','1')}catch(e){}
    const RM=reduce();let done=false,raf=0;
    const end=()=>{if(done)return;done=true;cancelAnimationFrame(raf);document.documentElement.classList.remove('xm-intro-on');el.remove()};
    el.addEventListener('click',()=>{if(!el.classList.contains('go')){el.classList.add('go');setTimeout(end,650)}});
    setTimeout(end,RM?1800:4800);
    // gold stardust trailing behind the sleigh
    const cv=el.querySelector('.xs-fx'),sl=el.querySelector('.xs-sleigh');
    if(cv&&sl&&!RM){const cx=cv.getContext('2d'),D=Math.min(2,devicePixelRatio||1);let W=0,H=0,P=[],last=performance.now();
      const fit=()=>{W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D;cx.setTransform(D,0,0,D,0,0)};fit();addEventListener('resize',fit);
      const C=['255,241,201','242,212,155','233,196,106','255,255,255'];
      (function f(t){const dt=Math.min(.05,(t-last)/1000);last=t;const r=sl.getBoundingClientRect();
        if(r.right>0&&r.left<W){// emit from the back of the sleigh and under the reindeer
          for(let i=0;i<5;i++){const fromBack=Math.random()<.7;P.push({x:fromBack?r.left+r.width*(.9+Math.random()*.08):r.left+r.width*(.05+Math.random()*.35),y:r.top+r.height*(fromBack?.8+Math.random()*.08:.45+Math.random()*.15),vx:40+Math.random()*60,vy:-10+Math.random()*30,l:0,m:1+Math.random()*1.4,s:.6+Math.random()*1.8,c:C[Math.random()*4|0]})}}
        cx.clearRect(0,0,W,H);cx.globalCompositeOperation='lighter';
        for(let i=P.length-1;i>=0;i--){const p=P[i];p.l+=dt;const k=1-p.l/p.m;if(k<=0){P.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=14*dt;
          const tw=.55+.45*Math.sin(p.l*18+i);cx.fillStyle=`rgba(${p.c},${(k*tw).toFixed(3)})`;cx.beginPath();cx.arc(p.x,p.y,p.s,0,6.283);cx.fill();
          if(p.s>1.9){cx.strokeStyle=`rgba(${p.c},${(k*tw*.6).toFixed(3)})`;cx.lineWidth=.8;cx.beginPath();cx.moveTo(p.x-p.s*3,p.y);cx.lineTo(p.x+p.s*3,p.y);cx.moveTo(p.x,p.y-p.s*3);cx.lineTo(p.x,p.y+p.s*3);cx.stroke()}}
        cx.globalCompositeOperation='source-over';if(!done)raf=requestAnimationFrame(f)})(last)}
    function reduce(){try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}}
  })();

  /* ---- Christmas music: tries to play at once; browsers that block sound start it on the first tap. Mute button bottom-left, choice remembered. ---- */
  function music(){
    const KEY='hq_music';let off=false;try{off=localStorage.getItem(KEY)==='off'}catch(e){}
    const a=new Audio('/assets/audio/christmas.mp3');a.loop=true;a.preload='auto';a.volume=.35;
    const b=document.createElement('button');b.type='button';b.className='xm-music';
    const ON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
    const MUTE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>';
    const paint=()=>{const p=!a.paused;b.innerHTML=p?ON:MUTE;b.classList.toggle('on',p);b.setAttribute('aria-label',p?'Mute music':'Play music');b.title=p?'Mute music':'Play music'};
    const evs=['pointerdown','touchstart','keydown','click'];
    const unhook=()=>evs.forEach(e=>document.removeEventListener(e,first,true));
    function first(e){if(e.target.closest&&e.target.closest('.xm-music'))return;unhook();if(!off)a.play().then(paint).catch(()=>{})}
    const go=()=>{if(off)return paint();a.play().then(()=>{unhook();paint()}).catch(()=>{evs.forEach(e=>document.addEventListener(e,first,{capture:true,passive:true}));paint()})};
    b.onclick=()=>{if(a.paused){off=false;a.play().catch(()=>{});}else{off=true;a.pause()}try{localStorage.setItem(KEY,off?'off':'on')}catch(e){}unhook();setTimeout(paint,60)};
    a.addEventListener('play',paint);a.addEventListener('pause',paint);
    // pause while the tab is in the background, carry on when they come back
    let was=false;document.addEventListener('visibilitychange',()=>{if(document.hidden){was=!a.paused;a.pause()}else if(was&&!off)a.play().catch(()=>{})});
    const host=document.getElementById('wafab');(host?host.parentNode:document.body).insertBefore(b,host?host.nextSibling:null);
    paint();go();
  }

  window.addEventListener('DOMContentLoaded',()=>{snow();trail();try{music()}catch(e){console.warn(e)}});
})();
