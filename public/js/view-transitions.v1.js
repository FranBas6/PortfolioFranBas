/**
 * Shared-element view transition between a project card on the home page and
 * the project page: the cover and the title morph from one into the other.
 *
 * Both ends mark the elements with data-vt="cover|title" and data-vt-href (the
 * project's URL). Names are given only for the navigation that needs them and
 * removed afterwards, because a view-transition-name must be unique on a page.
 * Styles are set through the CSSOM, which the strict CSP allows.
 *
 * Only between the home page and a project, never project to project.
 * Browsers without pageswap / pagereveal or the Navigation API simply get the
 * cross-fade from global.css.
 *
 * A classic, render-blocking script on purpose: pagereveal fires before the
 * first frame, so a deferred module would register its listener too late.
 * Plain JS in public/js/ (cached as immutable): change the version in the
 * file name whenever it changes.
 */
(() => {
  const VT_NAMES = { cover: 'vt-project-cover', title: 'vt-project-title' };
  const HOME = /^\/(es|en)\/$/;

  const pathOf = (url) => (url ? new URL(url, location.href).pathname : null);

  /** The project URL involved, when one end is a home page and this page has elements marked for it. */
  function involvedProject(from, to) {
    for (const [project, other] of [
      [to, from],
      [from, to],
    ]) {
      if (!project || !other || !HOME.test(other)) continue;
      if (document.querySelector(`[data-vt-href="${CSS.escape(project)}"]`)) return project;
    }
    return null;
  }

  /** Gives the marked elements their transition names; returns a function that removes them. */
  function nameElements(path) {
    const elements = [...document.querySelectorAll('[data-vt][data-vt-href]')].filter(
      (el) => el.dataset.vtHref === path && VT_NAMES[el.dataset.vt],
    );
    for (const el of elements) el.style.setProperty('view-transition-name', VT_NAMES[el.dataset.vt]);
    return () => elements.forEach((el) => el.style.removeProperty('view-transition-name'));
  }

  // Leaving this page: name the elements in the page we are leaving.
  window.addEventListener('pageswap', (event) => {
    if (!event.viewTransition) return;
    const path = involvedProject(location.pathname, pathOf(event.activation?.entry?.url));
    if (path) event.viewTransition.finished.finally(nameElements(path));
  });

  // Arriving at this page: name the matching elements before the first frame.
  // BaseLayout holds the first frame until <main id="content"> is parsed
  // (<link rel="expect" blocking="render">), so the elements exist by then.
  window.addEventListener('pagereveal', (event) => {
    if (!event.viewTransition) return;
    const path = involvedProject(pathOf(window.navigation?.activation?.from?.url), location.pathname);
    if (path) event.viewTransition.finished.finally(nameElements(path));
  });
})();
