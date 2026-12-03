const heroFilm = document.querySelector('[data-showcase-hero]');
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');

if (heroFilm && 'IntersectionObserver' in window && !navigator.connection?.saveData) {
  const observer = new IntersectionObserver(([entry]) => {
    if (entry.intersectionRatio < 0.65 || motionPreference.matches || document.hidden) return;
    observer.disconnect();
    if (heroFilm.currentTime === 0 && heroFilm.paused) {
      heroFilm.play().catch(() => { /* native controls remain available */ });
    }
  }, { threshold: 0.65 });

  function syncPlaybackPreference() {
    observer.disconnect();
    if (!motionPreference.matches && !document.hidden && !heroFilm.currentTime) observer.observe(heroFilm);
  }

  motionPreference.addEventListener('change', syncPlaybackPreference);
  document.addEventListener('visibilitychange', syncPlaybackPreference);
  syncPlaybackPreference();
}
