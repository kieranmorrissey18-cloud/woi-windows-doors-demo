document.documentElement.classList.add('js');
(function(){
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Spring: damping ratio + response (seconds), like Apple's API.
     Always starts from the current value and carries the current velocity,
     so it can be interrupted and re-targeted at any moment. ---------- */
  function Spring(opts){
    this.value = opts.value || 0; this.velocity = 0; this.target = this.value;
    this.damping = opts.damping == null ? 1 : opts.damping;
    this.response = opts.response || 0.4;
    this.onUpdate = opts.onUpdate; this.onRest = null; this.raf = 0; this.last = 0;
  }
  Spring.prototype.to = function(target, o){
    o = o || {};
    this.target = target;
    if (o.velocity != null) this.velocity = o.velocity;
    if (o.damping != null) this.damping = o.damping;
    if (o.response != null) this.response = o.response;
    this.onRest = o.onRest || null;
    if (reduce){ this.set(target); if (this.onRest) this.onRest(); return; }
    if (!this.raf){ this.last = performance.now(); this.raf = requestAnimationFrame(this.tick.bind(this)); }
  };
  Spring.prototype.set = function(v){ this.stop(); this.value = this.target = v; this.velocity = 0; this.onUpdate(v); };
  Spring.prototype.stop = function(){ if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; };
  Spring.prototype.tick = function(now){
    var dt = Math.min(0.064, (now - this.last) / 1000); this.last = now;
    var k = Math.pow(2 * Math.PI / this.response, 2), c = 4 * Math.PI * this.damping / this.response;
    var steps = Math.ceil(dt / 0.004), h = dt / steps;
    for (var i = 0; i < steps; i++){
      var a = -k * (this.value - this.target) - c * this.velocity;
      this.velocity += a * h; this.value += this.velocity * h;
    }
    this.onUpdate(this.value);
    if (Math.abs(this.velocity) < 4 && Math.abs(this.value - this.target) < 0.4){
      this.value = this.target; this.velocity = 0; this.onUpdate(this.value); this.raf = 0;
      if (this.onRest) this.onRest();
      return;
    }
    this.raf = requestAnimationFrame(this.tick.bind(this));
  };

  // Where a flick would come to rest (Apple's projection, d = deceleration rate)
  function project(v, d){ d = d || 0.998; return (v / 1000) * d / (1 - d); }
  // Progressive resistance past an edge
  function rubber(over, dim){ var c = 0.55; return (over * dim * c) / (dim + c * Math.abs(over)); }
  // Velocity from the last ~100ms of pointer samples
  function Tracker(){ this.s = []; }
  Tracker.prototype.add = function(x, y){ var t = performance.now(); this.s.push({x:x, y:y, t:t}); while (this.s.length > 2 && t - this.s[0].t > 100) this.s.shift(); };
  Tracker.prototype.v = function(){
    var s = this.s; if (s.length < 2) return {x:0, y:0};
    var a = s[0], b = s[s.length - 1], dt = (b.t - a.t) / 1000 || 0.016;
    if (performance.now() - b.t > 80) return {x:0, y:0};
    return {x:(b.x - a.x) / dt, y:(b.y - a.y) / dt};
  };

  /* ---------- Header ---------- */
  var hdr = document.querySelector('.hdr');
  function onScroll(){
    hdr.classList.toggle('scrolled', scrollY > 8);
    var m = document.getElementById('mcta'); if (m) m.classList.toggle('show', scrollY > innerHeight * 0.7 && !formInView);
  }
  /* Hide the floating quote bar while an enquiry form is on screen, so it never covers the form */
  var formInView = false;
  if ('IntersectionObserver' in window){
    var seen = new Set();
    var io = new IntersectionObserver(function(es){
      es.forEach(function(e){ e.isIntersecting ? seen.add(e.target) : seen.delete(e.target); });
      formInView = seen.size > 0; onScroll();
    });
    document.querySelectorAll('form.enq').forEach(function(f){ io.observe(f); });
  }
  addEventListener('scroll', onScroll, {passive:true}); onScroll();
  var mb = document.querySelector('.menu-btn'), mn = document.getElementById('mnav');
  if (mb) mb.addEventListener('click', function(){
    var open = mn.classList.toggle('open'); mb.setAttribute('aria-expanded', String(open));
    hdr.classList.toggle('scrolled', open || scrollY > 8);
  });
  if (mn) mn.addEventListener('click', function(e){ if (e.target.closest('a')){ mn.classList.remove('open'); mb.setAttribute('aria-expanded','false'); } });
  addEventListener('keydown', function(e){ if (e.key === 'Escape' && mn && mn.classList.contains('open')){ mn.classList.remove('open'); mb.setAttribute('aria-expanded','false'); mb.focus(); } });

  /* ---------- Hero: the photo settles as you scroll away (transform only) ---------- */
  var hx = document.querySelectorAll('.hx > img, .hx > video');
  if (hx.length && !reduce){
    addEventListener('scroll', function(){
      var p = Math.min(1, scrollY / innerHeight), t = 'scale(' + (1 + p * 0.06) + ')';
      hx.forEach(function(el){ el.style.transform = t; });
    }, {passive:true});
  }

  /* ---------- Hero video: loads after the page, skipped for reduced motion or data saver ---------- */
  var hv = document.querySelector('.hx-video'), hp = document.querySelector('.hx-pause');
  var saver = navigator.connection && navigator.connection.saveData;
  if (hv && !reduce && !saver){
    var start = function(){
      hv.src = matchMedia('(min-width: 900px)').matches ? hv.dataset.srcLg : hv.dataset.srcSm;
      hv.addEventListener('playing', function(){ hv.classList.add('playing'); hp.hidden = false; }, {once:true});
      var pr = hv.play(); if (pr && pr.catch) pr.catch(function(){});
    };
    if (document.readyState === 'complete') start(); else addEventListener('load', start);
    hp.addEventListener('click', function(){
      var paused = hp.getAttribute('aria-pressed') === 'true';
      if (paused) hv.play(); else hv.pause();
      hp.setAttribute('aria-pressed', String(!paused));
      hp.setAttribute('aria-label', paused ? 'Pause background video' : 'Play background video');
    });
    // Don't spend battery on it once it's off screen
    if ('IntersectionObserver' in window) new IntersectionObserver(function(es){
      es.forEach(function(e){ if (hp.getAttribute('aria-pressed') === 'true') return; if (e.isIntersecting) hv.play().catch(function(){}); else hv.pause(); });
    }).observe(hv);
  }

  /* ---------- Reveal: always visible, a small rise added on top ---------- */
  var rv = document.querySelectorAll('.rv');
  if ('IntersectionObserver' in window && !reduce){
    var io = new IntersectionObserver(function(es){ es.forEach(function(e){ if (e.isIntersecting){ e.target.classList.add('in'); io.unobserve(e.target); } }); }, {rootMargin:'0px 0px -8% 0px'});
    rv.forEach(function(el){ if (el.getBoundingClientRect().top < innerHeight) el.classList.add('in'); else io.observe(el); });
  } else rv.forEach(function(el){ el.classList.add('in'); });

  /* ---------- Statement: words light up as it crosses the middle of the screen ---------- */
  document.querySelectorAll('.lit').forEach(function(el){
    var words = el.textContent.trim().split(/\s+/);
    el.innerHTML = words.map(function(w){ return '<span class="w">' + w + '</span>'; }).join(' ');
    var ws = el.querySelectorAll('.w');
    if (reduce){ ws.forEach(function(w){ w.classList.add('on'); }); return; }
    function upd(){
      var r = el.getBoundingClientRect(), p = (innerHeight * 0.78 - r.top) / (r.height + innerHeight * 0.3);
      var n = Math.round(Math.max(0, Math.min(1, p)) * ws.length);
      ws.forEach(function(w, i){ w.classList.toggle('on', i < n); });
    }
    addEventListener('scroll', upd, {passive:true}); upd();
  });

  /* ---------- Build stages track: drag 1:1 with a mouse, flick to throw it,
     it lands on the card nearest where the throw would stop ---------- */
  document.querySelectorAll('[data-track]').forEach(function(track){
    var prev = document.querySelector('[data-prev="' + track.id + '"]'), next = document.querySelector('[data-next="' + track.id + '"]');
    var sp = new Spring({value:0, onUpdate:function(v){ track.scrollLeft = v; }});
    function max(){ return track.scrollWidth - track.clientWidth; }
    function stops(){
      var pad = parseFloat(getComputedStyle(track).scrollPaddingLeft) || 0;
      return Array.prototype.map.call(track.children, function(c){ return Math.min(max(), Math.max(0, c.offsetLeft - pad)); });
    }
    function nearest(x){ var s = stops(), b = s[0]; s.forEach(function(v){ if (Math.abs(v - x) < Math.abs(b - x)) b = v; }); return b; }
    function glideTo(x, v, bounce){
      sp.value = track.scrollLeft; track.classList.add('springing');
      sp.to(x, {velocity:v || 0, damping:bounce ? 0.86 : 1, response:0.45, onRest:function(){ track.classList.remove('springing'); paddles(); }});
    }
    function paddles(){ if (!prev) return; prev.disabled = track.scrollLeft < 4; next.disabled = track.scrollLeft > max() - 4; }
    track.addEventListener('scroll', paddles, {passive:true}); paddles();
    function step(dir){
      var s = stops(), cur = sp.raf ? sp.target : track.scrollLeft, i = 0;
      s.forEach(function(v, k){ if (Math.abs(v - cur) < Math.abs(s[i] - cur)) i = k; });
      i = Math.max(0, Math.min(s.length - 1, i + dir));
      glideTo(s[i], sp.raf ? sp.velocity : 0);
    }
    if (prev){ prev.addEventListener('click', function(){ step(-1); }); next.addEventListener('click', function(){ step(1); }); }

    // Touch uses the browser's own scroll physics (already fluid); mouse and pen get ours
    var down = null, tr = new Tracker(), moved = false;
    track.addEventListener('pointerdown', function(e){
      if (e.pointerType === 'touch' || e.button !== 0) return;
      sp.stop(); // grab it mid-flight: it stops where it is, no jump
      down = {x:e.clientX, s:track.scrollLeft}; moved = false; tr = new Tracker(); tr.add(e.clientX, 0);
    });
    addEventListener('pointermove', function(e){
      if (!down) return;
      var dx = e.clientX - down.x;
      if (!moved && Math.abs(dx) < 6) return; // small hysteresis before committing to a drag
      if (!moved){ moved = true; track.classList.add('dragging'); track.setPointerCapture && track.setPointerCapture(e.pointerId); }
      var x = down.s - dx, m = max();
      if (x < 0) x = -rubber(-x, track.clientWidth); else if (x > m) x = m + rubber(x - m, track.clientWidth);
      track.scrollLeft = x; tr.add(e.clientX, 0);
    });
    addEventListener('pointerup', function(){
      if (!down) return;
      var wasMoved = moved; down = null; track.classList.remove('dragging');
      if (!wasMoved) return;
      var v = -tr.v().x, end = track.scrollLeft + project(v, 0.995);
      glideTo(nearest(Math.max(0, Math.min(max(), end))), v, Math.abs(v) > 300);
    });
    track.addEventListener('click', function(e){ if (moved){ e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    track.addEventListener('wheel', function(){ sp.stop(); track.classList.remove('springing'); }, {passive:true});
  });

  /* ---------- Gallery viewer ---------- */
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-lb]'));
  if (items.length){
    var lb = document.createElement('div');
    lb.className = 'lb'; lb.setAttribute('role','dialog'); lb.setAttribute('aria-modal','true'); lb.setAttribute('aria-label','Photo viewer');
    lb.innerHTML = '<div class="lb-scrim"></div><div class="lb-strip"></div>' +
      '<div class="lb-bar"><span class="lb-count" aria-live="polite"></span><button class="lb-btn lb-close" type="button" aria-label="Close"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>' +
      '<button class="lb-btn lb-nav prev" type="button" aria-label="Previous photo"></button><button class="lb-btn lb-nav next" type="button" aria-label="Next photo"></button>' +
      '<p class="lb-hint">Swipe to browse · drag down to close</p>';
    document.body.appendChild(lb);
    var strip = lb.querySelector('.lb-strip'), scrim = lb.querySelector('.lb-scrim'), count = lb.querySelector('.lb-count');
    items.forEach(function(a){
      var s = document.createElement('div'); s.className = 'lb-slide';
      var im = document.createElement('img'); im.alt = a.querySelector('img').alt; im.dataset.src = a.getAttribute('href'); im.decoding = 'async';
      s.appendChild(im); strip.appendChild(s);
    });
    var idx = 0, W = innerWidth, xs, ys, opener = null, lastFocus = null;
    function load(i){ var im = strip.children[i] && strip.children[i].firstChild; if (im && !im.src) im.src = im.dataset.src; }
    function setX(v){ strip.style.transform = 'translate3d(' + v + 'px,' + ys.value + 'px,0) scale(' + yScale() + ')'; }
    function yScale(){ return 1 - Math.min(0.25, Math.abs(ys.value) / (innerHeight * 2)); }
    xs = new Spring({onUpdate:function(){ setX(xs.value); }});
    ys = new Spring({onUpdate:function(){ setX(xs.value); scrim.style.opacity = String(1 - Math.min(1, Math.abs(ys.value) / (innerHeight * 0.6))); }});
    function go(i, v){
      idx = Math.max(0, Math.min(items.length - 1, i)); load(idx); load(idx + 1); load(idx - 1);
      count.textContent = (idx + 1) + ' of ' + items.length;
      xs.to(-idx * W, {velocity:v || 0, damping:v ? 0.86 : 1, response:0.42});
    }
    function open(i, from){
      lastFocus = document.activeElement; opener = from;
      lb.classList.add('open'); document.body.style.overflow = 'hidden';
      W = innerWidth; idx = i; xs.set(-i * W); ys.set(0); go(i);
      // Grow out of the thumbnail that was tapped
      var r = from.getBoundingClientRect();
      var o = (r.left + r.width / 2) + 'px ' + (r.top + r.height / 2) + 'px';
      if (!reduce && strip.animate){
        strip.animate([{transformOrigin:o, transform:'translate3d(' + (-i * W) + 'px,0,0) scale(' + (r.width / W).toFixed(3) + ')', opacity:0.4},
                       {transformOrigin:o, transform:'translate3d(' + (-i * W) + 'px,0,0) scale(1)', opacity:1}], {duration:420, easing:'cubic-bezier(.25,1,.5,1)'});
        scrim.animate([{opacity:0},{opacity:1}], {duration:300});
      }
      lb.querySelector('.lb-close').focus();
    }
    function close(){
      var from = items[idx], r = from.getBoundingClientRect();
      function done(){ lb.classList.remove('open'); document.body.style.overflow = ''; ys.set(0); scrim.style.opacity = ''; if (lastFocus) lastFocus.focus(); }
      if (reduce || !strip.animate || r.bottom < 0 || r.top > innerHeight){ done(); return; }
      // Go back into the thumbnail it came from
      var o = (r.left + r.width / 2) + 'px ' + (r.top + r.height / 2) + 'px';
      var a = strip.animate([{transformOrigin:o, transform:strip.style.transform, opacity:1},
                             {transformOrigin:o, transform:'translate3d(' + (-idx * W) + 'px,0,0) scale(' + (r.width / W).toFixed(3) + ')', opacity:0}], {duration:300, easing:'cubic-bezier(.25,1,.5,1)'});
      scrim.animate([{opacity:getComputedStyle(scrim).opacity},{opacity:0}], {duration:300});
      a.onfinish = done;
    }
    items.forEach(function(a, i){ a.addEventListener('click', function(e){ e.preventDefault(); open(i, a); }); });
    lb.querySelector('.lb-close').addEventListener('click', close);
    lb.querySelector('.lb-nav.prev').addEventListener('click', function(){ go(idx - 1); });
    lb.querySelector('.lb-nav.next').addEventListener('click', function(){ go(idx + 1); });
    addEventListener('keydown', function(e){
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(idx + 1); else if (e.key === 'ArrowLeft') go(idx - 1);
      else if (e.key === 'Tab'){ // keep focus inside the viewer
        var f = lb.querySelectorAll('button'), vis = Array.prototype.filter.call(f, function(b){ return b.offsetParent; });
        var first = vis[0], last = vis[vis.length - 1];
        if (e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
      }
    });
    addEventListener('resize', function(){ if (lb.classList.contains('open')){ W = innerWidth; xs.set(-idx * W); } });

    // Drag: decide horizontal (browse) or vertical (dismiss) after a few pixels, then track 1:1
    var p = null, trk;
    strip.addEventListener('pointerdown', function(e){
      if (e.target.closest('button')) return;
      xs.stop(); ys.stop(); // catch it mid-flight
      p = {x:e.clientX, y:e.clientY, sx:xs.value, sy:ys.value, axis:null}; trk = new Tracker(); trk.add(e.clientX, e.clientY);
      strip.setPointerCapture(e.pointerId);
    });
    strip.addEventListener('pointermove', function(e){
      if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      if (!p.axis){ if (Math.hypot(dx, dy) < 10) return; p.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
      trk.add(e.clientX, e.clientY);
      if (p.axis === 'x'){
        var x = p.sx + dx, min = -(items.length - 1) * W;
        if (x > 0) x = rubber(x, W); else if (x < min) x = min - rubber(min - x, W);
        xs.value = x; setX(x);
      } else { ys.value = p.sy + dy; ys.onUpdate(ys.value); }
    });
    function release(){
      if (!p) return;
      var v = trk.v(), axis = p.axis; p = null;
      if (axis === 'x'){
        var end = xs.value + project(v.x, 0.99), i = Math.round(-end / W);
        if (i === idx && Math.abs(v.x) > 400) i = idx + (v.x < 0 ? 1 : -1); // a quick flick always turns the page
        i = Math.max(idx - 1, Math.min(idx + 1, i)); // one photo per flick, like Photos
        go(i, v.x);
      } else if (axis === 'y'){
        var endY = ys.value + project(v.y, 0.99);
        if (Math.abs(endY) > innerHeight * 0.22) close();
        else ys.to(0, {velocity:v.y, damping:0.86, response:0.4});
      } else if (!axis){ /* a tap: nothing */ }
    }
    strip.addEventListener('pointerup', release); strip.addEventListener('pointercancel', release);
    scrim.addEventListener('click', close);
  }

  /* ---------- Enquiry forms: checked inline, sent in the background ---------- */
  document.querySelectorAll('form.enq:not(.tf)').forEach(function(form){
    var status = form.querySelector('.form-status'), done = form.querySelector('.form-done');
    function check(f){
      var err = f.parentNode.querySelector('.field-error'), v = f.value.trim(), msg = '';
      if (f.required && !v) msg = 'Please fill this in.';
      else if (f.type === 'email' && v && !/^\S+@\S+\.\S+$/.test(v)) msg = 'Check the email address.';
      else if (f.type === 'tel' && v && v.replace(/\D/g, '').length < 7) msg = 'Check the phone number.';
      f.setAttribute('aria-invalid', String(!!msg)); if (err) err.textContent = msg;
      return !msg;
    }
    form.querySelectorAll('[required]').forEach(function(f){
      f.addEventListener('blur', function(){ if (f.value) check(f); });
      f.addEventListener('input', function(){ if (f.getAttribute('aria-invalid') === 'true') check(f); });
    });
    form.addEventListener('submit', function(e){
      e.preventDefault();
      var first = null;
      form.querySelectorAll('[required]').forEach(function(f){ if (!check(f) && !first) first = f; });
      if (first){ first.focus(); return; }
      var data = {}; new FormData(form).forEach(function(v, k){ data[k] = v; });
      data._template = 'table'; data._captcha = 'false';
      form.classList.add('sending'); status.classList.remove('err'); status.textContent = 'Sending…';
      (form.hasAttribute('data-demo') ? new Promise(function(r){ setTimeout(function(){ r({ok:true, json:function(){ return Promise.resolve({success:'true'}); }}); }, 600); }) : fetch(form.action, {method:'POST', headers:{'Content-Type':'application/json', 'Accept':'application/json'}, body:JSON.stringify(data)}))
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.success === 'false' || j.success === false) throw new Error(j.message || r.status); }); })
        .then(function(){
          Array.prototype.forEach.call(form.children, function(c){ if (c !== done) c.hidden = true; });
          done.hidden = false; done.focus();
        })
        .catch(function(){
          form.classList.remove('sending'); status.classList.add('err');
          status.innerHTML = form.getAttribute('data-fail');
        });
    });
  });

  /* ---------- Step-by-step enquiry (Typeform style) ---------- */
  document.querySelectorAll('form.tf').forEach(function(form){
    var steps = Array.prototype.slice.call(form.querySelectorAll('.tf-step'));
    var bar = form.querySelector('.tf-bar i'), count = form.querySelector('.tf-count');
    var back = form.querySelector('.tf-back'), next = form.querySelector('.tf-next');
    var status = form.querySelector('.form-status'), done = form.querySelector('.form-done');
    var cur = 0, busy = null;
    form.classList.add('tf-on');

    function msgFor(f){
      var v = f.value.trim();
      if (f.required && !v) return f.name === 'Name' ? 'Please add your name.' : f.type === 'tel' ? 'Please add a phone number.' : f.type === 'email' ? 'Please add your email.' : 'Please fill this in.';
      if (f.type === 'email' && !/^\S+@\S+\.\S+$/.test(v)) return 'Check the email address.';
      if (f.type === 'tel' && v.replace(/\D/g, '').length < 7) return 'Check the phone number.';
      return '';
    }
    function valid(i){
      var st = steps[i], radios = st.querySelectorAll('input[type=radio]'), ok = true, first = null;
      if (radios.length){
        var picked = st.querySelector('input:checked'), e = st.querySelector(':scope > .field-error');
        e.textContent = picked ? '' : 'Pick one to carry on.';
        if (!picked){ ok = false; first = radios[0]; }
      } else st.querySelectorAll('input').forEach(function(f){
        var m = msgFor(f), e = f.parentNode.querySelector('.field-error');
        f.setAttribute('aria-invalid', String(!!m)); if (e) e.textContent = m;
        if (m && ok){ ok = false; first = f; }
      });
      if (!ok){
        first.focus({preventScroll:true});
        if (!reduce && st.animate) st.animate([{transform:'translateX(0)'},{transform:'translateX(-8px)'},{transform:'translateX(6px)'},{transform:'translateX(-3px)'},{transform:'translateX(0)'}], {duration:360, easing:'ease-out'});
      }
      return ok;
    }
    function paint(){
      steps.forEach(function(st, i){
        st.classList.toggle('cur', i === cur);
        if ('inert' in st) st.inert = i !== cur; else st.setAttribute('aria-hidden', String(i !== cur));
      });
      bar.style.transform = 'scaleX(' + (cur / steps.length) + ')';
      count.textContent = (cur + 1) + ' of ' + steps.length;
      back.disabled = cur === 0;
      form.classList.toggle('last', cur === steps.length - 1);
    }
    // Forward: the old question rises away, the new one comes up from below. Back: the reverse.
    function go(to, focus){
      if (to < 0 || to >= steps.length || to === cur) return;
      if (busy) busy.forEach(function(a){ a.finish(); }); // a fast answer never waits on an animation
      var dir = to > cur ? 1 : -1, from = steps[cur], into = steps[to];
      cur = to; paint();
      if (!reduce && into.animate){
        var o = {duration:460, easing:'cubic-bezier(.25,1,.5,1)'};
        from.style.visibility = 'visible';
        busy = [
          from.animate([{transform:'translateY(0)', opacity:1}, {transform:'translateY(' + (-36 * dir) + 'px)', opacity:0}], o),
          into.animate([{transform:'translateY(' + (44 * dir) + 'px)', opacity:0}, {transform:'translateY(0)', opacity:1}], o)
        ];
        busy[0].onfinish = function(){ from.style.visibility = ''; };
        busy[1].onfinish = function(){ busy = null; };
      }
      if (focus !== false){
        var f = into.querySelector('input:checked') || into.querySelector('input:not([type=radio])') || into.querySelector('input');
        if (f) setTimeout(function(){ f.focus({preventScroll:true}); }, reduce ? 0 : 120);
      }
    }
    function advance(){ if (valid(cur)) go(cur + 1); }

    // Picking an answer: it blinks to confirm, then moves on by itself
    form.querySelectorAll('.tf-opt input').forEach(function(r){
      r.addEventListener('change', function(){
        var st = r.closest('.tf-step'); st.querySelector(':scope > .field-error').textContent = '';
        var lab = r.closest('.tf-opt'); lab.classList.remove('blink'); void lab.offsetWidth; lab.classList.add('blink');
        var at = steps.indexOf(st);
        setTimeout(function(){ if (cur === at) advance(); }, reduce ? 0 : 340);
      });
    });
    // Clicking an already-picked answer still moves on
    form.querySelectorAll('.tf-opt').forEach(function(l){
      l.addEventListener('click', function(e){ var r = l.querySelector('input'); if (r.checked && e.detail && steps.indexOf(l.closest('.tf-step')) === cur) setTimeout(advance, 60); });
    });
    next.addEventListener('click', advance);
    back.addEventListener('click', function(){ go(cur - 1); });
    form.querySelectorAll('.tf-step input:not([type=radio])').forEach(function(f){
      f.addEventListener('input', function(){ if (f.getAttribute('aria-invalid') === 'true'){ var m = msgFor(f); f.setAttribute('aria-invalid', String(!!m)); f.parentNode.querySelector('.field-error').textContent = m; } });
    });
    form.addEventListener('keydown', function(e){
      if (e.target.tagName === 'TEXTAREA') return;
      var st = steps[cur];
      // Letter keys pick an answer, like Typeform
      if (!e.metaKey && !e.ctrlKey && !e.altKey && /^[a-z]$/i.test(e.key) && e.target.type !== 'text' && e.target.type !== 'email' && e.target.type !== 'tel' && !(e.target.tagName === 'INPUT' && !e.target.type)){
        var opts = st.querySelectorAll('.tf-opt input'), i = e.key.toUpperCase().charCodeAt(0) - 65;
        if (opts[i]){ e.preventDefault(); opts[i].checked = true; opts[i].focus({preventScroll:true}); opts[i].dispatchEvent(new Event('change', {bubbles:true})); }
        return;
      }
      if (e.key === 'Enter'){
        e.preventDefault();
        if (cur < steps.length - 1) advance();
        else if (e.target.closest('.tf-fields')){
          var ins = Array.prototype.slice.call(st.querySelectorAll('input')), k = ins.indexOf(e.target);
          if (k > -1 && k < ins.length - 1 && !msgFor(e.target)) ins[k + 1].focus(); else form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event('submit', {cancelable:true}));
        }
      }
    });

    form.addEventListener('submit', function(e){
      e.preventDefault();
      for (var i = 0; i < steps.length; i++){ if (!valid(i)){ go(i); valid(i); return; } }
      var data = {}; new FormData(form).forEach(function(v, k){ data[k] = v; });
      data._template = 'table'; data._captcha = 'false';
      form.classList.add('sending'); status.classList.remove('err'); status.textContent = 'Sending…';
      bar.style.transform = 'scaleX(1)';
      (form.hasAttribute('data-demo') ? new Promise(function(r){ setTimeout(function(){ r({ok:true, json:function(){ return Promise.resolve({success:'true'}); }}); }, 600); }) : fetch(form.action, {method:'POST', headers:{'Content-Type':'application/json', 'Accept':'application/json'}, body:JSON.stringify(data)}))
        .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ if (!r.ok || j.success === 'false' || j.success === false) throw new Error(j.message || r.status); }); })
        .then(function(){
          Array.prototype.forEach.call(form.children, function(c){ if (c !== done && c.type !== 'hidden') c.hidden = true; });
          done.hidden = false; done.focus();
        })
        .catch(function(){
          form.classList.remove('sending'); status.classList.add('err');
          bar.style.transform = 'scaleX(' + (cur / steps.length) + ')';
          status.innerHTML = form.getAttribute('data-fail');
        });
    });
    paint();
  });

  var y = document.querySelector('[data-year]'); if (y) y.textContent = new Date().getFullYear();
})();
