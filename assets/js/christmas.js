/* =====================================================================
   HOUSE OF QI · Christmas design PREVIEW (/christmas)
   Loaded only by christmas.html. Nothing here touches the live shop:
   the discounts below change prices on this page only, and checkout is
   switched off. When approved, set the real sale in Admin → Marketing.
   ===================================================================== */
(function(){
  /* ---- 1. Proposed Christmas collection + discounts (edit freely) ---- */
  const XMAS={
    name:'Christmas Collection', zh:'圣诞系列', percent:15, saleName:'Christmas −15%',
    ends:'2026-12-26T00:00:00+08:00',
    groups:[
      {k:'red',  name:'Christmas Red', note:'Garnet, red jasper and rhodochrosite: warmth, love and good fortune', ids:['ALMA-1-5','RGN-11022','RJ-1061','RDCS-1-6']},
      {k:'green',name:'Evergreen',     note:'Jade, green garnet, peridot and emerald: growth and renewal for the new year', ids:['JADE-1-6','GG-1028','PRD-11013','EMER-1-8']},
      {k:'snow', name:'Winter Snow',   note:'Clear quartz, moonstone and selenite: calm, clarity and a fresh start', ids:['CQ-1-6','MOON-1-7','MS-1057','CELE-1-6']},
      {k:'gold', name:'Golden Star',   note:'Citrine, sunstone and golden rutile: abundance and light', ids:['CTR-1058','GRQ-1028','TSS-1035','GOW']},
    ],
    /* bigger "star deals" at a deeper discount */
    star:{percent:20, saleName:'Star Deal −20%', ids:['AGA#1001','TM#1001','RQ#1002']},
  };
  const ALL=XMAS.groups.flatMap(g=>g.ids), GROUP={};XMAS.groups.forEach(g=>g.ids.forEach(id=>GROUP[id]=g.k));
  window.XMAS=XMAS;

  /* ---- 2. Apply preview prices to the catalogue as it loads ---- */
  const off=(p,pc)=>Math.max(1,Math.round(p*(100-pc)/100));
  const _f=window.fetch.bind(window);
  window.fetch=async function(u,o){
    const r=await _f(u,o);
    if(typeof u==='string'&&/^\/(api\/catalog|data\/catalog\.json)/.test(u)&&r.ok){
      try{const d=await r.clone().json();
        d.products.forEach(p=>{
          const star=XMAS.star.ids.includes(p.id), x=ALL.includes(p.id);
          if((star||x)&&!p.sale&&!p.preorder){const pc=star?XMAS.star.percent:XMAS.percent;
            p.was=p.price;p.price=off(p.price,pc);p.sale={percent:pc,name:star?XMAS.star.saleName:XMAS.saleName}}});
        d.announce={text:`🎄 Christmas Sale · ${XMAS.percent}% off the Christmas Collection · ${XMAS.star.percent}% off Star Deals · until 25 December`};
        if(d.banner){d.banner={...d.banner,title:'A crystal Christmas|gifts that carry meaning',text:'Hand-picked natural crystals, gift-wrapped with intention. Red for love, green for growth, white for peace and gold for abundance.',cta:'Shop the Christmas collection'}}
        return new Response(JSON.stringify(d),{status:200,headers:{'Content-Type':'application/json'}})
      }catch(e){return r}
    }
    return r};

  /* ---- 3. Christmas section on the home page ---- */
  const days=()=>{const n=new Date(),x=new Date(n.getFullYear(),11,25);if(n>x)return 0;return Math.ceil((x-n)/864e5)};
  const ORN='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v3" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/><rect x="10" y="4.5" width="4" height="2.6" rx=".6" fill="currentColor"/><circle cx="12" cy="14.5" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5.2 12.5c2.3 1.4 11.3 1.4 13.6 0M5.2 16.5c2.3-1.4 11.3-1.4 13.6 0" fill="none" stroke="currentColor" stroke-width="1.1"/></svg>';
  function xmasSection(){
    const W=typeof WIDE!=='undefined'&&WIDE.matches;
    const items=ALL.map(id=>BY[id]).filter(Boolean), stars=XMAS.star.ids.map(id=>BY[id]).filter(Boolean);
    const d=days();
    return `<section class="sec xm-sec" id="sec-xmas">
      <div class="xm-head gx">
        <span class="xm-eye">${ORN}<span>${d?`${d} day${d===1?'':'s'} to Christmas`:'Merry Christmas'}</span>${ORN}</span>
        <h3 class="disp">The <em>Christmas</em> Collection</h3><span class="zh">${XMAS.zh}</span>
        <p>Sixteen hand-picked pieces in the colours of the season, each ${XMAS.percent}% off until Christmas Day. Every order is gift-wrapped with a handwritten card.</p>
        <div class="xm-chips" role="group" aria-label="Christmas colours"><button class="xm-chip on" data-xg="">All <small>${items.length}</small></button>${XMAS.groups.map(g=>`<button class="xm-chip" data-xg="${g.k}"><i class="xm-dot ${g.k}"></i>${g.name}</button>`).join('')}</div>
        <p class="xm-note" id="xmNote"></p>
      </div>
      <div class="gx"><div class="grid2 xm-grid">${items.map(m=>gcard(m,'tall').replace('<button ',`<button data-xg="${GROUP[m.id]}" `)).join('')}</div></div>
      ${stars.length?`<div class="xm-star gx"><div class="sec-head"><h3 class="disp">Christmas <em>Star Deals</em></h3><span class="count">${XMAS.star.percent}% off · ${stars.length} pieces</span></div></div>
      <div class="rail gx">${stars.map(m=>card(m,null,W?'lead':'tall')).join('')}<span class="rail-end"></span></div>`:''}
      <div class="xm-gift gx"><div class="xm-gift-in">
        <b>Free Christmas gift wrap</b><span>Every order arrives in our festive box with a handwritten card. Order by 18 December for delivery before Christmas in West Malaysia.</span>
      </div></div>
    </section>`}
  function decorate(){
    const hb=$('#homeBody');if(!hb||typeof BY==='undefined'||!Object.keys(BY).length)return;
    const anchor=hb.querySelector('#ban')||hb.querySelector('.feature')||hb.querySelector('.strip');
    if(!hb.querySelector('#sec-xmas')&&anchor)anchor.insertAdjacentHTML('afterend',xmasSection());
    const st=hb.querySelector('.strip');if(st&&!st.dataset.xm){st.dataset.xm=1;st.innerHTML='<span class="dia"></span><span>Season’s greetings from House of Qi</span><span class="dia"></span><span>Free Christmas gift wrap on every order</span>'}
    const tabs=$('#tabsIn');if(tabs&&!tabs.querySelector('.xm-tab'))tabs.insertAdjacentHTML('afterbegin','<button class="tab xm-tab" data-xgo="1">🎄 Christmas</button>');
    const ft=hb.querySelector('.foot');if(ft&&!ft.querySelector('.xm-foot'))ft.insertAdjacentHTML('afterbegin','<p class="xm-foot">Merry Christmas &amp; a prosperous New Year<span>圣诞快乐 · 新年快乐</span></p>');
    const dn=$('#dnav');if(dn&&!dn.querySelector('.xm-tab'))dn.insertAdjacentHTML('afterbegin','<button class="tab dtab xm-tab" data-xgo="1">Christmas</button>');
  }
  const goX=()=>{const t=$('#sec-xmas');if(t)t.scrollIntoView({behavior:'smooth',block:'start'})};
  window.addEventListener('DOMContentLoaded',()=>{const hb=$('#homeBody');if(!hb)return;
    new MutationObserver(()=>{if(!hb.querySelector('#sec-xmas')&&hb.children.length){try{decorate()}catch(e){console.warn(e)}}}).observe(hb,{childList:true});
  });

  /* ---- 4. Clicks: colour filter, Christmas tab, banner button, checkout off ---- */
  document.addEventListener('click',e=>{
    const c=e.target.closest('.xm-chip');
    if(c){const k=c.dataset.xg;document.querySelectorAll('.xm-chip').forEach(b=>b.classList.toggle('on',b===c));
      document.querySelectorAll('.xm-grid [data-xg]').forEach(b=>b.hidden=!!k&&b.dataset.xg!==k);
      const g=XMAS.groups.find(g=>g.k===k),n=$('#xmNote');if(n)n.textContent=g?g.note:'';return}
    if(e.target.closest('[data-xgo]')){e.preventDefault();e.stopPropagation();goX();return}
    if(e.target.closest('.ban-btn')){e.preventDefault();e.stopPropagation();goX();return}
    if(e.target.closest('[data-act="place"]')){e.preventDefault();e.stopImmediatePropagation();
      if(typeof toast==='function')toast('This is the Christmas design preview. Payment is switched off here.');return}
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

  /* ---- 7. Preview label ---- */
  function label(){const b=document.createElement('div');b.className='xm-preview';b.innerHTML='<b>Christmas design preview</b><span>Not live · checkout is switched off</span><a href="/">See current shop</a>';document.body.appendChild(b)}

  window.addEventListener('DOMContentLoaded',()=>{snow();trail();label()});
})();
