/**
 * Phase 6b: a warm lamp-light halo that follows the mouse over the dark page.
 *
 * The system arrow is never hidden; the halo is decoration on top of it.
 * Over links, buttons and form controls the halo tightens and brightens.
 *
 * Mouse only (hover + fine pointer), never with reduced motion. Positions go
 * through the CSSOM (transform), which the strict CSP allows.
 */
export {};

const fine = matchMedia('(hover: hover) and (pointer: fine)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

if (fine.matches && !reduced.matches) {
  const INTERACTIVE = 'a, button, summary, label, select, [role="button"], input, textarea';

  const halo = document.createElement('div');
  halo.className = 'cursor-halo';
  halo.setAttribute('aria-hidden', 'true');
  document.body.append(halo);

  const target = { x: innerWidth / 2, y: innerHeight / 2 };
  const haloPos = { ...target };
  let running = false;

  const place = (el: HTMLElement, p: { x: number; y: number }) =>
    el.style.setProperty('transform', `translate3d(${p.x}px, ${p.y}px, 0)`);

  const tick = () => {
    // The halo trails softly behind the pointer.
    haloPos.x += (target.x - haloPos.x) * 0.14;
    haloPos.y += (target.y - haloPos.y) * 0.14;
    place(halo, haloPos);
    const settled = Math.abs(target.x - haloPos.x) < 0.3 && Math.abs(target.y - haloPos.y) < 0.3;
    running = !settled;
    if (running) requestAnimationFrame(tick);
  };

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') return;
    target.x = event.clientX;
    target.y = event.clientY;
    document.documentElement.classList.add('has-cursor-light');
    const over = (event.target as Element | null)?.closest?.(INTERACTIVE);
    document.documentElement.classList.toggle('cursor-on-link', Boolean(over));
    if (!running) {
      running = true;
      requestAnimationFrame(tick);
    }
  });
  document.documentElement.addEventListener('pointerleave', () => {
    document.documentElement.classList.remove('has-cursor-light');
  });
}
