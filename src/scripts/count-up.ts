/**
 * Phase 6c: figures marked with data-count ("400+", "1250+", "32") count up
 * from zero the first time they come into view. The HTML always holds the
 * final value, so without JavaScript, with reduced motion or before the figure
 * is reached, the real number is shown. Only digits change; any prefix or
 * suffix ("+") is kept.
 */
export {};

const figures = document.querySelectorAll<HTMLElement>('[data-count]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (figures.length && !reduced && 'IntersectionObserver' in window) {
  const DURATION = 1300;
  const ease = (t: number) => 1 - (1 - t) ** 3;

  const run = (el: HTMLElement) => {
    const match = (el.dataset.count ?? '').match(/^(\D*)(\d+)(\D*)$/);
    if (!match) return;
    const [, before, digits, after] = match;
    const end = Number(digits);
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / DURATION);
      el.textContent = `${before}${Math.round(end * ease(t))}${after}`;
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        run(entry.target as HTMLElement);
      }
    },
    { threshold: 0.6 },
  );
  figures.forEach((el) => observer.observe(el));
}
