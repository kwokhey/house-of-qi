/* =====================================================================
   HOUSE OF QI · Chinese New Year theme
   Same features as the Christmas theme: festive look, announcement bar and strip,
   a Prosperity Collection grouped by colour, falling plum petals and gold,
   cursor sparkle trail, welcome intro (lanterns + fireworks), music button,
   red-packet badge on discounted pieces, festive NEW ribbon and footer greeting.
   Demo page: /cny (window.__CNY_DEMO) picks the collection itself: in-stock red,
   gold and green pieces. When live, the pieces and % come from the CNY Sale.
   ===================================================================== */
(function(){
  const DEMO=!!window.__CNY_DEMO;
  /* Chinese New Year 2027: Saturday 6 February (Year of the Goat) */
  const CNY_DAY=new Date(2027,1,6);
  const GROUPS=[
    {k:'red',  name:'Lucky Red',      zh:'鸿运红', note:'Red agate, garnet and koi quartz: luck, joy and protection for the year ahead'},
    {k:'gold', name:'Prosperity Gold',zh:'招财金', note:'Citrine, rutilated quartz and golden healer: wealth, success and abundance'},
    {k:'green',name:'Jade Green',     zh:'翡翠绿', note:'Jade, aventurine and peridot: growth, health and steady good fortune'},
  ];
  const KEYS=GROUPS.map(g=>g.k);
  const GROUP=new Proxy({},{get:(o,id)=>{const m=(typeof BY!=='undefined'&&BY[id])||null;return m&&m.colour||''}});
  const LIM=8;let cnAll=false,cnK='';
  function cnPaint(){let n=0,tot=0;document.querySelectorAll('.cn-grid [data-cg]').forEach(b=>{const hit=!cnK||b.dataset.cg===cnK;b.hidden=!hit;if(hit){tot++;b.classList.toggle('cn-cut',!cnAll&&n>=LIM);n++}});
    const mb=document.getElementById('cnMore');if(mb){mb.hidden=cnAll||tot<=LIM;mb.textContent=`Show all ${tot} pieces`}}
  const TH=()=>(typeof CFG!=='undefined'&&CFG.theme)||{ids:[],percent:8,saleName:'CNY Sale'};
  const esc2=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- 1. Festive words on the announcement bar and banner; the demo builds its own collection ---- */
  const _f=window.fetch.bind(window);
  window.fetch=async function(u,o){
    const r=await _f(u,o);
    if(typeof u==='string'&&/^\/api\/catalog/.test(u)&&r.ok){
      try{const d=await r.clone().json();
        if(DEMO||!d.theme||d.theme.name!=='cny'){
          const ids=(d.products||[]).filter(p=>KEYS.includes(p.colour)&&!p.soldOut&&!p.preorder&&!p.hidden).map(p=>p.id);
          d.theme={name:'cny',ids,percent:8,saleName:'CNY Sale',saleOn:false,demo:true};
        }
        const t=d.theme;
        if(!d.announce&&t.ids&&t.ids.length)d.announce={text:t.saleOn?`🧧 ${t.saleName||'CNY Sale'} · ${t.percent||8}% off the Prosperity Collection`:`🧧 ${t.saleName||'CNY Sale'} · coming soon`};
        if(d.banner)d.banner={...d.banner,title:'A prosperous new year|crystals for luck and abundance',text:'Hand-picked natural crystals for the Year of the Goat. Red for luck, gold for wealth and jade green for health and growth.',cta:'Shop the Prosperity Collection'};
        return new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}})
      }catch(e){return r}
    }
    return r};

  /* ---- 2. Prosperity Collection on the home page ---- */
  const days=()=>{const n=new Date();if(n>=CNY_DAY)return 0;return Math.ceil((CNY_DAY-n)/864e5)};
  const KNOT='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/><path d="M12 5l5 5-5 5-5-5z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M12 8l2 2-2 2-2-2z" fill="currentColor"/><path d="M10 15.5l-1.5 6M14 15.5l1.5 6M12 15v7" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"/></svg>';
  function cnySection(){
    const t=TH(),items=(t.ids||[]).map(id=>BY[id]).filter(Boolean);
    if(!items.length)return'';
    items.sort((a,b)=>KEYS.indexOf(GROUP[a.id])-KEYS.indexOf(GROUP[b.id]));
    const used=GROUPS.filter(g=>items.some(m=>GROUP[m.id]===g.k));
    const d=days();
    return `<section class="sec cn-sec" id="sec-cny">
      <div class="cn-head gx">
        <span class="cn-eye">${KNOT}<span>${d?`${d} day${d===1?'':'s'} to Chinese New Year`:'Gong Xi Fa Cai'}</span>${KNOT}</span>
        <h3 class="disp">The <em>Prosperity</em> Collection</h3><span class="zh">新春招财系列</span>
        <p>Hand-picked crystals in the lucky colours of the new year.</p>${t.saleOn?`<span class="cn-badge">${esc2(t.saleName||'CNY Sale')} · ${t.percent}% off</span>`:`<span class="cn-badge soon">${esc2(t.saleName||'CNY Sale')} · coming soon</span>`}
        ${used.length>1?`<div class="cn-chips" role="group" aria-label="Lucky colours"><button class="cn-chip on" data-cg="">All <small>${items.length}</small></button>${used.map(g=>`<button class="cn-chip" data-cg="${g.k}"><i class="cn-dot ${g.k}"></i>${g.name} <small class="zh2">${g.zh}</small></button>`).join('')}</div>`:''}
        <p class="cn-note" id="cnNote"></p>
      </div>
      <div class="gx"><div class="grid2 cn-grid">${items.map((m,i)=>gcard(m,'tall').replace('<button ',`<button data-cg="${GROUP[m.id]||''}"${i>=LIM?' class-cut':''} `).replace(' class-cut class="gc"',' class="gc cn-cut"')).join('')}</div>
      <div class="cn-more-w"><button type="button" class="cn-more" id="cnMore"${items.length>LIM?'':' hidden'}>Show all ${items.length} pieces</button></div></div>
    </section>`}
  function decorate(){
    const hb=$('#homeBody');if(!hb||typeof BY==='undefined'||!Object.keys(BY).length)return;
    const anchor=hb.querySelector('#ban')||hb.querySelector('.feature')||hb.querySelector('.strip');
    if(!hb.querySelector('#sec-cny')&&anchor){
      const x=cnySection()||'<i id="sec-cny" hidden></i>', tb=hb.querySelector('.tabs');
      if(tb)tb.insertAdjacentHTML('afterend',x);else anchor.insertAdjacentHTML('afterend',x);
    }
    const st=hb.querySelector('.strip');if(st&&!st.dataset.cn){st.dataset.cn=1;st.classList.add('cn-marq');st.innerHTML='<div class="cn-track"><span><i class="dia"></i>恭喜发财 · Gong Xi Fa Cai from House of Qi<i class="dia"></i>Wishing you luck and prosperity in the Year of the Goat<i class="dia"></i>新年快乐 · Happy Chinese New Year</span><span><i class="dia"></i>恭喜发财 · Gong Xi Fa Cai from House of Qi<i class="dia"></i>Wishing you luck and prosperity in the Year of the Goat<i class="dia"></i>新年快乐 · Happy Chinese New Year</span></div>'}
    const tabs=$('#tabsIn');if(tabs&&!tabs.querySelector('.cn-tab'))tabs.insertAdjacentHTML('afterbegin','<button class="tab cn-tab" data-cgo="1">🧧 CNY</button>');
    const ft=hb.querySelector('.foot');if(ft&&!ft.querySelector('.cn-foot'))ft.insertAdjacentHTML('afterbegin','<p class="cn-foot">Gong Xi Fa Cai<span>恭喜发财 · 新年快乐 · 万事如意</span></p>');
  }
  const goC=()=>{const t=$('#sec-cny');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})};
  window.addEventListener('DOMContentLoaded',()=>{const hb=$('#homeBody');if(!hb)return;
    new MutationObserver(()=>{if(!hb.querySelector('#sec-cny')&&hb.children.length){try{decorate()}catch(e){console.warn(e)}}}).observe(hb,{childList:true});
    if(DEMO){const p=document.createElement('div');p.className='cn-preview';p.innerHTML='<b>Chinese New Year design preview</b><span>The live shop is unchanged</span>';document.body.appendChild(p)}
  });

  /* ---- 3. Clicks: colour filter, CNY tab, banner button, show all ---- */
  document.addEventListener('click',e=>{
    const c=e.target.closest('.cn-chip');
    if(e.target.closest('#cnMore')){e.preventDefault();e.stopPropagation();cnAll=true;cnPaint();return}
    if(c){const k=c.dataset.cg;cnK=k;document.querySelectorAll('.cn-chip').forEach(b=>b.classList.toggle('on',b===c));cnPaint();
      const g=GROUPS.find(g=>g.k===k),n=$('#cnNote');if(n)n.textContent=g?g.note:'';return}
    if(e.target.closest('[data-cgo]')){e.preventDefault();e.stopPropagation();goC();return}
    if(e.target.closest('.ban-btn')){e.preventDefault();e.stopPropagation();goC();return}
  },true);

  /* ---- 4. Falling plum-blossom petals and gold flecks ---- */
  const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function petals(){if(calm)return;const c=document.createElement('canvas');c.id='cnFall';c.setAttribute('aria-hidden','true');document.body.appendChild(c);
    const x=c.getContext('2d');let W,H,F=[];const dpr=Math.min(2,devicePixelRatio||1);
    const PC=['#D9405A','#E8697F','#F29CAA','#C8283F'];
    const size=()=>{W=c.width=innerWidth*dpr;H=c.height=innerHeight*dpr;const n=Math.round(Math.min(46,innerWidth/24));
      F=Array.from({length:n},(_,i)=>{const gold=i%4===0;return{gold,x:Math.random()*W,y:Math.random()*H,r:(gold?Math.random()*1.6+1:Math.random()*3+3.2)*dpr,s:(Math.random()*.45+.35)*dpr,w:Math.random()*6.28,a:Math.random()*6.28,va:(Math.random()-.5)*.04,o:gold?Math.random()*.5+.5:Math.random()*.35+.5,c:PC[Math.random()*PC.length|0]}})};
    size();addEventListener('resize',size);
    (function t(){x.clearRect(0,0,W,H);F.forEach(f=>{f.y+=f.s;f.w+=.014;f.a+=f.va;f.x+=Math.sin(f.w)*.5*dpr;if(f.y>H+10){f.y=-10;f.x=Math.random()*W}
      x.save();x.globalAlpha=f.o;x.translate(f.x,f.y);x.rotate(f.a);
      if(f.gold){x.fillStyle='#E9C46A';x.shadowColor='rgba(233,196,106,.8)';x.shadowBlur=6*dpr;x.beginPath();x.moveTo(0,-f.r*2);x.lineTo(f.r*.6,0);x.lineTo(0,f.r*2);x.lineTo(-f.r*.6,0);x.closePath();x.fill()}
      else{x.fillStyle=f.c;x.beginPath();x.ellipse(0,0,f.r,f.r*.62,0,0,6.283);x.fill();x.fillStyle='rgba(255,255,255,.25)';x.beginPath();x.ellipse(-f.r*.25,-f.r*.15,f.r*.35,f.r*.18,0,0,6.283);x.fill()}
      x.restore()});requestAnimationFrame(t)})()}

  /* ---- 5. Cursor sparkle trail in red and gold (mouse only) ---- */
  function trail(){if(calm||!matchMedia('(pointer:fine)').matches)return;let last=0;const C=['#E9C46A','#F6E3B4','#C8283F','#D4A647','#FFF1C9'];
    addEventListener('pointermove',e=>{const n=performance.now();if(n-last<28)return;last=n;const s=document.createElement('i');s.className='cn-spark';
      s.style.left=e.clientX+'px';s.style.top=e.clientY+'px';s.style.setProperty('--c',C[Math.random()*C.length|0]);s.style.setProperty('--dx',(Math.random()*24-12)+'px');
      document.body.appendChild(s);setTimeout(()=>s.remove(),900)},{passive:true})}

  /* ---- 6. Welcome intro: red lanterns rise, fireworks burst, gold greeting (markup from the server) ---- */
  (function intro(){
    const el=document.getElementById('cnIntro');if(!el)return;
    try{sessionStorage.setItem('hq_intro_cny','1')}catch(e){}
    const RM=(()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}})();let done=false,raf=0;
    const end=()=>{if(done)return;done=true;cancelAnimationFrame(raf);document.documentElement.classList.remove('cn-intro-on');el.remove()};
    el.addEventListener('click',()=>{if(!el.classList.contains('go')){el.classList.add('go');setTimeout(end,600)}});
    setTimeout(end,RM?1800:5200);
    const cv=el.querySelector('.ci-fx');if(!cv||RM)return;
    const cx=cv.getContext('2d'),D=Math.min(2,devicePixelRatio||1);let W=0,H=0,P=[],R=[],last=performance.now(),next=250,t0=last;
    const fit=()=>{W=innerWidth;H=innerHeight;cv.width=W*D;cv.height=H*D;cx.setTransform(D,0,0,D,0,0)};fit();addEventListener('resize',fit);
    const COL=['255,214,120','255,236,180','232,64,80','255,140,90','255,255,255','240,190,90'];
    function rocket(){const tx=W*(.15+Math.random()*.7),ty=H*(.12+Math.random()*.3);R.push({x:tx+(Math.random()-.5)*60,y:H+10,tx,ty,c:COL[Math.random()*COL.length|0]})}
    function burst(x,y,c){const n=70+Math.random()*40|0,sp=150+Math.random()*110;const c2=Math.random()<.5?c:COL[Math.random()*COL.length|0];
      for(let i=0;i<n;i++){const a=i/n*6.283+Math.random()*.08,v=sp*(.55+Math.random()*.45);P.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:0,m:1.3+Math.random()*.9,s:1.2+Math.random()*1.4,c:i%3?c:c2})}}
    (function f(t){const dt=Math.min(.05,(t-last)/1000);last=t;
      if(t-t0>next&&t-t0<4200){rocket();next+=380+Math.random()*420}
      cx.globalCompositeOperation='destination-out';cx.fillStyle='rgba(0,0,0,.22)';cx.fillRect(0,0,W,H);cx.globalCompositeOperation='lighter';
      for(let i=R.length-1;i>=0;i--){const r=R[i];const dx=r.tx-r.x,dy=r.ty-r.y;r.x+=dx*dt*2.6;r.y+=dy*dt*2.6;
        cx.fillStyle=`rgba(${r.c},.9)`;cx.beginPath();cx.arc(r.x,r.y,2,0,6.283);cx.fill();
        if(Math.abs(dy)<8){burst(r.x,r.y,r.c);R.splice(i,1)}}
      for(let i=P.length-1;i>=0;i--){const p=P[i];p.l+=dt;const k=1-p.l/p.m;if(k<=0){P.splice(i,1);continue}
        p.vx*=.985;p.vy=p.vy*.985+60*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;const tw=.6+.4*Math.sin(p.l*22+i);
        cx.fillStyle=`rgba(${p.c},${(k*tw).toFixed(3)})`;cx.beginPath();cx.arc(p.x,p.y,p.s*k+.4,0,6.283);cx.fill()}
      cx.globalCompositeOperation='source-over';if(!done)raf=requestAnimationFrame(f)})(last);
  })();

  /* ---- 7. Music: plays /assets/audio/cny.mp3 once it is added (button hidden until then). Mute button bottom-left, choice remembered ---- */
  function music(){
    const SRC='/assets/audio/cny.mp3';
    fetch(SRC,{method:'HEAD'}).then(r=>{if(!r.ok||!/audio|mpeg/.test(r.headers.get('Content-Type')||''))return;start()}).catch(()=>{});
    function start(){
      const KEY='hq_music';let off=false;try{off=localStorage.getItem(KEY)==='off'}catch(e){}
      const a=new Audio(SRC);a.loop=true;a.preload='auto';a.volume=.35;
      const b=document.createElement('button');b.type='button';b.className='cn-music';
      const ON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>';
      const MUTE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>';
      const paint=()=>{const p=!a.paused;b.innerHTML=p?ON:MUTE;b.classList.toggle('on',p);b.setAttribute('aria-label',p?'Mute music':'Play music');b.title=p?'Mute music':'Play music'};
      const evs=['pointerdown','touchstart','keydown','click'];
      const unhook=()=>evs.forEach(e=>document.removeEventListener(e,first,true));
      function first(e){if(e.target.closest&&e.target.closest('.cn-music'))return;unhook();if(!off)a.play().then(paint).catch(()=>{})}
      const go=()=>{if(off)return paint();a.play().then(()=>{unhook();paint()}).catch(()=>{evs.forEach(e=>document.addEventListener(e,first,{capture:true,passive:true}));paint()})};
      b.onclick=()=>{if(a.paused){off=false;a.play().catch(()=>{});}else{off=true;a.pause()}try{localStorage.setItem(KEY,off?'off':'on')}catch(e){}unhook();setTimeout(paint,60)};
      a.addEventListener('play',paint);a.addEventListener('pause',paint);
      let was=false;document.addEventListener('visibilitychange',()=>{if(document.hidden){was=!a.paused;a.pause()}else if(was&&!off)a.play().catch(()=>{})});
      const host=document.getElementById('wafab');(host?host.parentNode:document.body).insertBefore(b,host?host.nextSibling:null);
      paint();go();
    }
  }


  /* ---- 8. Firecracker strings: shorter as you scroll down (crackers pop off), longer again as you scroll up ---- */
  function crackers(){
    const home=document.getElementById('home');if(!home)return;
    const wide=()=>innerWidth>=1100;
    const tabsH=()=>{const t=document.querySelector('#home .tabs');return t&&t.offsetHeight?t.offsetHeight:0};
    const place=()=>document.documentElement.style.setProperty('--ck-top',`calc(var(--top,60px) + var(--pin,0px) + ${tabsH()+6}px)`);
    // as many crackers as fit from under the top bars to the bottom of the screen
    const fit=(side)=>{const top=(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top'))||60)+(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pin'))||0);
      const sc=innerWidth<768?.78:1;const keep=(side==='l'?24:(innerWidth>=1000?118:128))+tabsH(); /* the right string stops above the WhatsApp button */
      return Math.max(8,Math.floor(((innerHeight-top-keep)/sc-28)/12))};
    const mk=side=>{const N=fit(side);const w=document.createElement('div');w.className='cn-crk '+side;w.setAttribute('aria-hidden','true');
      w.innerHTML='<span class="ck-knot"></span><span class="ck-rope"></span>'+Array.from({length:N},(_,i)=>`<i class="${i%2?'b':'a'}" style="--i:${i}"></i>`).join('')+'<span class="ck-fuse"></span>';
      document.body.appendChild(w);return{w,N,n:N,items:[...w.querySelectorAll('i')]}};
    let S=[];const build=()=>{place();S.forEach(o=>o.w.remove());S=[mk('r')];if(wide())S.push(mk('l'))};build();
    let lw=wide(),lf=fit('r');addEventListener('resize',()=>{if(wide()!==lw||Math.abs(fit('r')-lf)>1){lw=wide();lf=fit('r');build();S.forEach(o=>o.w.style.setProperty('--n',o.N));upd()}});
    const pop=(o,i)=>{const it=o.items[i];if(!it)return;const r=it.getBoundingClientRect();
      for(let k=0;k<9;k++){const b=document.createElement('b');b.className='ck-bit';const a=Math.random()*6.283,d=14+Math.random()*26;
        b.style.left=r.left+r.width/2+'px';b.style.top=r.top+r.height/2+'px';b.style.setProperty('--dx',Math.cos(a)*d+'px');b.style.setProperty('--dy',Math.sin(a)*d+'px');
        b.style.setProperty('--c',k%3?'#C8283F':(k%2?'#F3D98B':'#FF8A4A'));b.style.setProperty('--r',(Math.random()*360|0)+'deg');document.body.appendChild(b);setTimeout(()=>b.remove(),700)}
      const f=document.createElement('b');f.className='ck-flash';f.style.left=r.left+r.width/2+'px';f.style.top=r.top+r.height/2+'px';document.body.appendChild(f);setTimeout(()=>f.remove(),420)};
    function upd(){const max=home.scrollHeight-home.clientHeight;const p=max>0?Math.min(1,Math.max(0,home.scrollTop/max)):0;
      S.forEach(o=>{const n=Math.round(o.N*(1-p));if(n===o.n)return;
        if(n<o.n&&!calm){for(let i=n;i<o.n;i++)pop(o,i)}
        o.items.forEach((it,i)=>it.classList.toggle('gone',i>=n));o.w.style.setProperty('--n',n);o.w.classList.toggle('empty',n===0);o.n=n})}
    let tk=0;home.addEventListener('scroll',()=>{if(!tk){tk=1;requestAnimationFrame(()=>{tk=0;upd()})}},{passive:true});
    S.forEach(o=>o.w.style.setProperty('--n',o.N));upd();
    // the section tabs appear once the shop has loaded: re-hang the strings below them
    let th=tabsH();new MutationObserver(()=>{const h=tabsH();if(h!==th){th=h;build();S.forEach(o=>o.w.style.setProperty('--n',o.N));upd()}}).observe(home,{childList:true,subtree:true});
  }

  window.addEventListener('DOMContentLoaded',()=>{petals();trail();try{music()}catch(e){console.warn(e)}try{crackers()}catch(e){console.warn(e)}});
})();
