/**
 * Contact form handler for the Cloudflare Pages Function at /api/contact.
 *
 * The form posts here (same origin, so the CSP keeps `form-action 'self'`).
 * The message is emailed to Fran through Resend and the visitor lands on the
 * thank-you page of their language. Works without JavaScript.
 *
 * Kept outside functions/ (every file there becomes a route) and free of
 * Cloudflare globals, so `npm test` can exercise it with a fake fetch.
 *
 * Environment (Cloudflare project settings, or .dev.vars locally):
 *   RESEND_API_KEY  secret
 *   CONTACT_TO      where messages go: the email of the Resend account
 *                   (without a verified domain Resend only delivers there)
 */
import { languages, thanksPath } from '../i18n/routes.ts';

const RESEND_URL = 'https://api.resend.com/emails';
const FROM = 'Portfolio <onboarding@resend.dev>';

export const LIMITS = { name: 100, email: 254, message: 5000 };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MESSAGES = {
  es: {
    invalid: 'Revisa el formulario: falta algún dato o el email no es válido.',
    failed: (to) =>
      `No se ha podido enviar el mensaje. Inténtalo más tarde o escríbeme a ${to}.`,
    forbidden: 'Envío no permitido.',
  },
  en: {
    invalid: 'Please check the form: a field is missing or the email is not valid.',
    failed: (to) => `The message could not be sent. Please try again later or write to ${to}.`,
    forbidden: 'Submission not allowed.',
  },
};

/** Headers for every Function response (public/_headers does not apply here). */
const baseHeaders = {
  'Cache-Control': 'no-store',
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
};

const text = (status, body) =>
  new Response(body, {
    status,
    headers: { ...baseHeaders, 'Content-Type': 'text/plain; charset=utf-8' },
  });

const redirect = (location) =>
  new Response(null, { status: 303, headers: { ...baseHeaders, Location: location } });

const field = (form, name) => {
  const value = form.get(name);
  return typeof value === 'string' ? value.trim() : '';
};

/** Reads the posted fields. Unknown languages fall back to English. */
export function readSubmission(form) {
  const lang = field(form, 'lang');
  return {
    lang: languages.includes(lang) ? lang : 'en',
    name: field(form, 'name'),
    email: field(form, 'email'),
    message: field(form, 'message'),
    trap: field(form, 'bot-field'),
  };
}

/** Problems with a submission; empty when it can be sent. */
export function validate({ name, email, message }) {
  const problems = [];
  if (!name || name.length > LIMITS.name) problems.push('name');
  if (!email || email.length > LIMITS.email || !EMAIL.test(email)) problems.push('email');
  if (!message || message.length > LIMITS.message) problems.push('message');
  return problems;
}

/** Resend payload. The visitor's address goes in reply_to, never in from. */
export function buildEmail({ lang, name, email, message }, to) {
  const oneLine = name.replace(/[\r\n]+/g, ' ');
  return {
    from: FROM,
    to,
    reply_to: email,
    subject: `Portfolio · ${oneLine}`,
    text: `Nombre: ${oneLine}\nEmail: ${email}\nIdioma: ${lang}\n\n${message}\n`,
  };
}

export async function handleContact(request, env, fetchImpl = fetch) {
  // Browsers always send Origin on a form POST; reject posts made from other sites.
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return text(403, MESSAGES.en.forbidden);

  let form;
  try {
    form = await request.formData();
  } catch {
    return text(400, MESSAGES.en.invalid);
  }
  const submission = readSubmission(form);
  const t = MESSAGES[submission.lang];

  // Honeypot filled: a bot. Pretend it worked and send nothing.
  if (submission.trap) return redirect(thanksPath(submission.lang));

  if (validate(submission).length) return text(400, t.invalid);

  const to = env.CONTACT_TO;
  if (!env.RESEND_API_KEY || !to) return text(500, t.failed(to || 'franbasguil@gmail.com'));

  try {
    const response = await fetchImpl(RESEND_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(buildEmail(submission, to)),
    });
    if (!response.ok) return text(502, t.failed(to));
  } catch {
    return text(502, t.failed(to));
  }
  return redirect(thanksPath(submission.lang));
}
