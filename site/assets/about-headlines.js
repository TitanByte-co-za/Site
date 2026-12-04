"use strict";

const headlineTrack = document.querySelector("[data-headline-track]");

if (headlineTrack) {
  const stage = headlineTrack.querySelector(".about-headline-stage");
  const rows = [...stage.querySelectorAll(".about-headline-row")];
  const motion = matchMedia("(prefers-reduced-motion: no-preference) and (min-height: 590px)");
  const clamp = (value) => Math.max(0, Math.min(1, value));
  let frame = 0;
  let previous = -1;

  function updateHeadlines() {
    frame = 0;
    const bounds = headlineTrack.getBoundingClientRect();
    const stickyTop = parseFloat(getComputedStyle(stage).top);
    const travel = Math.max(1, bounds.height - stage.offsetHeight);
    const progress = clamp((stickyTop - bounds.top) / travel);
    if (progress === previous) return;
    previous = progress;

    rows.forEach((row, index) => {
      const amount = clamp((progress - index * .23) / .35);
      const eased = amount * amount * (3 - 2 * amount);
      row.style.setProperty("--headline-progress", (.24 + .76 * eased).toFixed(3));
    });
  }

  function scheduleUpdate() {
    if (!frame) frame = requestAnimationFrame(updateHeadlines);
  }

  function applyPreference() {
    headlineTrack.classList.toggle("is-scroll-driven", motion.matches);
    if (motion.matches) {
      previous = -1;
      updateHeadlines();
      window.addEventListener("scroll", scheduleUpdate, { passive: true });
      window.addEventListener("resize", scheduleUpdate);
    } else {
      window.removeEventListener("scroll", scheduleUpdate);
      window.removeEventListener("resize", scheduleUpdate);
      cancelAnimationFrame(frame);
      frame = 0;
      rows.forEach((row) => row.style.removeProperty("--headline-progress"));
    }
  }

  motion.addEventListener("change", applyPreference);
  applyPreference();
}
