/**
 * Root redirect by language (Cloudflare Pages Function, "/" only: see
 * public/_routes.json, so every other request is a free static request).
 *
 * Spanish only if the browser's preferred language is Spanish; English for
 * everyone else. Temporary (302) on purpose. Inner pages never redirect.
 * Like the old Netlify rule, only the first language of Accept-Language counts.
 */
export function onRequest({ request }) {
  const first = (request.headers.get('Accept-Language') ?? '').split(',')[0].trim().toLowerCase();
  const lang = first === 'es' || first.startsWith('es-') ? 'es' : 'en';

  return new Response(null, {
    status: 302,
    headers: {
      Location: `/${lang}/`,
      // The answer depends on the language header: never share it between visitors.
      Vary: 'Accept-Language',
      'Cache-Control': 'private, no-cache',
      // public/_headers does not apply to Function responses.
      'Strict-Transport-Security': 'max-age=31536000',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
