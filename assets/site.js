(function(){
  "use strict";

  /* Sticky header gains a soft shadow once the page moves */
  var head = document.getElementById("siteHead");
  function onScroll(){
    if (!head) return;
    head.classList.toggle("is-scrolled", (window.scrollY || 0) > 8);
  }
  window.addEventListener("scroll", onScroll, { passive:true });
  onScroll();

  /* Reveal-on-scroll. Pages call NBUI.scan() after dynamic renders. */
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var io = null;
  if ("IntersectionObserver" in window && !reduce) {
    io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting) {
          en.target.classList.add("in");
          io.unobserve(en.target);
        }
      });
    }, { rootMargin:"0px 0px -6% 0px", threshold:0.04 });
  }
  function scan(){
    var nodes = document.querySelectorAll(".reveal:not(.in)");
    if (!io) {
      nodes.forEach(function(n){ n.classList.add("in"); });
      return;
    }
    nodes.forEach(function(n, i){
      if (!n.style.transitionDelay) n.style.transitionDelay = Math.min(i * 45, 220) + "ms";
      io.observe(n);
    });
  }

  /* Header search → category page with q filter */
  var form = document.getElementById("searchForm");
  if (form) {
    form.addEventListener("submit", function(e){
      e.preventDefault();
      var input = document.getElementById("qInput");
      var q = (input && input.value || "").trim();
      var url = "category.html" + (q ? "?q=" + encodeURIComponent(q) : "");
      if (location.pathname.slice(-14) === "category.html") {
        /* category page listens to popstate-free direct assignment via hook */
        if (window.NBSetQuery) { window.NBSetQuery(q); if (input) input.blur(); return; }
      }
      location.href = url;
    });
  }

  /* Mobile filter accordion on category page */
  function bindFilterToggle(){
    var btn = document.getElementById("fToggle");
    var box = document.getElementById("filters");
    if (!btn || !box) return;
    btn.addEventListener("click", function(){
      var open = box.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  window.NBUI = { scan:scan, bindFilterToggle:bindFilterToggle };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function(){ scan(); bindFilterToggle(); });
  } else {
    scan(); bindFilterToggle();
  }
})();
