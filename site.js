(() => {
  const nav=document.getElementById("site-navigation");
  const toggle=document.querySelector(".mobile-toggle");
  const main=document.getElementById("main-content");
  if(nav&&toggle) document.body.classList.add("navigation-ready");
  if(main&&!main.hasAttribute("tabindex")) main.setAttribute("tabindex","-1");

  // Keep the game finder's party size when a player reads a game guide first.
  const guidePlayers=new URLSearchParams(location.search).get("players");
  if(/^[1-6]$/.test(guidePlayers)&&!document.getElementById("game-filters")){
    main?.querySelectorAll('a[href^="booking.html?game="],a[href^="contact.html?type=group&game="],a[href="things-to-do-blackburn.html#choose-a-game"]').forEach(link=>{
      const url=new URL(link.href);
      url.searchParams.set("players",guidePlayers);
      link.href=url.href;
    });
  }

  const video = document.querySelector("video[data-autoplay-in-view]");
  if (video && "IntersectionObserver" in window) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const visibleThreshold = 0.25;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || entry.intersectionRatio < visibleThreshold) return;
      observer.disconnect();
      if (!reducedMotion.matches && video.paused && video.currentTime === 0) {
        // Native controls remain available if the browser blocks autoplay.
        video.play().catch(() => {});
      }
    }, {threshold: visibleThreshold});
    observer.observe(video);
  }

  window.setMenu=function(open){
    if(!nav||!toggle) return;
    nav.classList.toggle("open",open);
    document.body.classList.toggle("navigation-open",open);
    toggle.setAttribute("aria-expanded",String(open));
    toggle.setAttribute("aria-label",open?"Close navigation":"More pages");
    if(open){
      nav.querySelector("a")?.focus({preventScroll:true});
    }else if(document.activeElement&&nav.contains(document.activeElement)){
      toggle.focus({preventScroll:true});
    }
  };
  window.toggleMenu=function(){
    if(toggle) window.setMenu(toggle.getAttribute("aria-expanded")!=="true");
  };
  toggle?.addEventListener("click",window.toggleMenu);
  nav?.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>window.setMenu(false)));
  document.addEventListener("keydown",e=>{if(e.key==="Escape")window.setMenu(false)});
  document.addEventListener("click",e=>{
    if(nav&&toggle&&nav.classList.contains("open")&&!nav.contains(e.target)&&!toggle.contains(e.target)) window.setMenu(false);
  });
  document.addEventListener("focusin",e=>{
    if(nav&&toggle&&nav.classList.contains("open")&&!nav.contains(e.target)&&e.target!==toggle) window.setMenu(false);
  });

  const bar=document.querySelector(".mobile-bar");
  if(bar){
    const barLinks=[...bar.querySelectorAll("a")];
    let blocked=false,formFocus=false;
    const syncBar=()=>{
      const show=window.scrollY>320&&!blocked&&!formFocus;
      bar.classList.toggle("is-visible",show);
      bar.setAttribute("aria-hidden",String(!show));
      barLinks.forEach(a=>show?a.removeAttribute("tabindex"):a.setAttribute("tabindex","-1"));
    };
    const blockers=[...document.querySelectorAll("footer,.footer-cta-section,form")];
    if("IntersectionObserver" in window&&blockers.length){
      const visible=new Set();
      const observer=new IntersectionObserver(entries=>{
        entries.forEach(entry=>entry.isIntersecting?visible.add(entry.target):visible.delete(entry.target));
        blocked=visible.size>0; syncBar();
      },{rootMargin:"0px 0px 80px 0px",threshold:.01});
      blockers.forEach(el=>observer.observe(el));
    }
    document.addEventListener("focusin",e=>{
      if(e.target.matches("input,select,textarea,[contenteditable='true']")){formFocus=true;syncBar()}
    });
    document.addEventListener("focusout",e=>{
      if(e.target.matches("input,select,textarea,[contenteditable='true']")){
        setTimeout(()=>{formFocus=!!document.activeElement?.matches?.("input,select,textarea,[contenteditable='true']");syncBar()},0);
      }
    });
    addEventListener("scroll",syncBar,{passive:true});
    addEventListener("resize",syncBar,{passive:true});
    syncBar();
  }

  const push=(payload)=>{
    window.dataLayer=window.dataLayer||[];
    window.dataLayer.push(payload);
    window.dispatchEvent(new CustomEvent("site:analytics",{detail:payload}));
  };

  document.addEventListener("click",e=>{
    const a=e.target.closest("a"); if(!a)return;
    const href=a.getAttribute("href")||"";
    let action="";
    if(href.includes("booking.html")||["#book","/#book"].includes(href)) action="book_table";
    else if(href.includes("group-bookings.html")||href.includes("private-hire.html")||href.includes("corporate-events.html")) action="group_or_event";
    else if(href.startsWith("tel:")) action="phone";
    else if(href.includes("wa.me")) action="whatsapp";
    else if(href.includes("contact.html")) action="enquiry";
    if(action) push({event:"site_cta",action,href,page:location.pathname});
  });

  document.querySelectorAll("form").forEach(form=>{
    form.addEventListener("submit",()=>{
      if(!form.checkValidity()) return;
      const kind=form.id==="booking-form"?"booking":form.id==="enquiry-form"?"enquiry":"form";
      push({event:"site_form_submit",form:kind,page:location.pathname});
    });
  });
  // Count only a confirmed submission from this browser, once. A direct visit
  // or refresh of a thank-you URL is not a conversion.
  try{
    const receipt=JSON.parse(sessionStorage.getItem("tbgc_form_receipt")||"null");
    const kind=location.pathname.endsWith("/booking-thanks.html")?"booking":location.pathname.endsWith("/thanks.html")?"enquiry":null;
    if(kind&&receipt?.form===kind&&Date.now()-receipt.time>=0&&Date.now()-receipt.time<300000){
      sessionStorage.removeItem("tbgc_form_receipt");
      push({event:"site_form_success",form:kind,page:location.pathname});
    }
  }catch(_){}

  if("PerformanceObserver" in window){
    let cls=0,lcp=0,inp=0;
    try{
      new PerformanceObserver(list=>{for(const entry of list.getEntries())if(!entry.hadRecentInput)cls+=entry.value})
        .observe({type:"layout-shift",buffered:true});
    }catch(_){}
    try{
      new PerformanceObserver(list=>{
        const entries=list.getEntries(),last=entries[entries.length-1];
        if(last) lcp=Math.max(lcp,last.startTime||0);
      }).observe({type:"largest-contentful-paint",buffered:true});
    }catch(_){}
    try{
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries()) if(entry.interactionId) inp=Math.max(inp,entry.duration||0);
      }).observe({type:"event",durationThreshold:16,buffered:true});
    }catch(_){}
    addEventListener("pagehide",()=>{
      if(lcp) push({event:"site_web_vital",metric:"LCP",value:Math.round(lcp),page:location.pathname});
      push({event:"site_web_vital",metric:"CLS",value:+cls.toFixed(3),page:location.pathname});
      // A maximum event duration is a diagnostic, not the standard INP metric.
      if(inp) push({event:"site_performance_diagnostic",metric:"max_interaction_duration",value:Math.round(inp),page:location.pathname});
    },{once:true});
  }
})();

// Hours come from the same London service-day calendar used by the app.
(() => {
  const status = document.getElementById('cafe-today');
  if (!status) return;
  const base = document.getElementById('booking-form')?.dataset.bookingApi;
  if (!base) return;
  let revision = 0;
  async function refreshHours() {
    if (document.hidden) return;
    const seq = ++revision;
    let label = 'Opening hours', open = false;
    try {
      const response = await fetch(base + '/api/hours', { cache:'no-store', signal: AbortSignal.timeout(7000) });
      if (!response.ok) throw new Error('Hours unavailable');
      const hours = await response.json();
      if (hours.open === true && hours.closes) {
        label = 'Open until ' + (hours.closes === '00:00' ? 'midnight' : hours.closes);
        open = true;
      } else if (hours.open === false && hours.opens) label = 'Opens ' + hours.opens;
    } catch (_) { /* Links to the weekly timetable even when offline. */ }
    if (seq !== revision) return;
    status.textContent = label;
    status.classList.toggle('is-open', open);
  }
  refreshHours();
  window.addEventListener('pageshow', e => { if (e.persisted) refreshHours(); });
  document.addEventListener('visibilitychange', refreshHours);
  setInterval(refreshHours, 60000);
})();

// Keep the loaded page available when a booking link would otherwise lead to a browser error.
(() => {
  let notice, destination, trigger;
  const close = () => {
    if (!notice) return;
    notice.remove();
    notice = null;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    destination = trigger = null;
  };
  const sync = () => {
    if (!notice) return;
    notice.querySelector('p').textContent = navigator.onLine === false
      ? 'You’re offline. Reconnect to book a table or call the café.'
      : 'You’re back online. You can continue to booking.';
    notice.querySelector('button').textContent = navigator.onLine === false ? 'Try again' : 'Continue to booking';
  };
  document.addEventListener('click', event => {
    if (navigator.onLine !== false || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link) return;
    const target = new URL(link.href, location.href);
    const visit = target.origin === location.origin &&
      (target.pathname === '/booking.html' || ['#book', '#booking-form'].includes(target.hash));
    const app = target.origin === 'https://app.theboardgamecafe.co.uk' &&
      (target.hash === '#reserve' || target.pathname === '/booking');
    if (!visit && !app) return;
    event.preventDefault();
    trigger = link;
    destination = target.href;
    if (!notice) {
      notice = document.createElement('aside');
      notice.id = 'offline-help';
      notice.tabIndex = -1;
      notice.setAttribute('aria-labelledby', 'offline-message');
      notice.innerHTML = '<p role="status" id="offline-message"></p><a href="tel:+447768489048">Call 07768 489048</a><button type="button">Try again</button><button type="button">Close</button>';
      notice.querySelector('button').addEventListener('click', () => {
        if (navigator.onLine === false) { sync(); notice.focus(); return; }
        const url = destination;
        close();
        location.assign(url);
      });
      notice.lastElementChild.addEventListener('click', close);
      document.body.append(notice);
    }
    sync();
    notice.focus({ preventScroll: true });
  }, true);
  document.addEventListener('keydown', event => { if (notice && event.key === 'Escape') close(); });
  window.addEventListener('online', sync);
  window.addEventListener('offline', sync);
  window.addEventListener('pagehide', close);
})();
