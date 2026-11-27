// Tests for the contact form handler (src/server/contact.mjs), with a fake fetch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEmail, handleContact, LIMITS, validate } from '../../src/server/contact.mjs';

const SITE = 'https://example.pages.dev';
const env = { RESEND_API_KEY: 're_test', CONTACT_TO: 'owner@example.com' };
const valid = { lang: 'es', name: 'Ana', email: 'ana@example.com', message: 'Hola' };

function post(fields, { origin = SITE } = {}) {
  const body = new URLSearchParams(fields);
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
  if (origin) headers.Origin = origin;
  return new Request(`${SITE}/api/contact`, { method: 'POST', headers, body });
}

function fakeFetch(status = 200) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, init, payload: JSON.parse(init.body) });
    return new Response('{}', { status });
  };
  return { impl, calls };
}

test('a valid message is emailed and the visitor goes to the thanks page of their language', async () => {
  for (const [lang, thanks] of [['es', '/es/gracias/'], ['en', '/en/thanks/']]) {
    const fetch = fakeFetch();
    const res = await handleContact(post({ ...valid, lang }), env, fetch.impl);
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('Location'), thanks);
    assert.equal(fetch.calls.length, 1);
    assert.equal(fetch.calls[0].url, 'https://api.resend.com/emails');
    assert.equal(fetch.calls[0].init.headers.Authorization, 'Bearer re_test');
    assert.equal(fetch.calls[0].payload.to, 'owner@example.com');
    assert.equal(fetch.calls[0].payload.reply_to, 'ana@example.com');
  }
});

test('a filled honeypot looks like success but sends nothing', async () => {
  const fetch = fakeFetch();
  const res = await handleContact(post({ ...valid, 'bot-field': 'spam' }), env, fetch.impl);
  assert.equal(res.status, 303);
  assert.equal(res.headers.get('Location'), '/es/gracias/');
  assert.equal(fetch.calls.length, 0);
});

test('invalid submissions are rejected without sending', async () => {
  const cases = [
    { ...valid, name: '' },
    { ...valid, email: 'not-an-email' },
    { ...valid, message: '   ' },
    { ...valid, message: 'x'.repeat(LIMITS.message + 1) },
  ];
  for (const fields of cases) {
    const fetch = fakeFetch();
    const res = await handleContact(post(fields), env, fetch.impl);
    assert.equal(res.status, 400);
    assert.equal(fetch.calls.length, 0);
  }
});

test('posts from another site are refused; posts without Origin are allowed', async () => {
  const fetch = fakeFetch();
  assert.equal((await handleContact(post(valid, { origin: 'https://evil.example' }), env, fetch.impl)).status, 403);
  assert.equal(fetch.calls.length, 0);
  assert.equal((await handleContact(post(valid, { origin: null }), env, fetch.impl)).status, 303);
});

test('a failure at Resend or missing configuration gives an error, never the thanks page', async () => {
  assert.equal((await handleContact(post(valid), env, fakeFetch(500).impl)).status, 502);
  const throwing = async () => { throw new Error('network'); };
  assert.equal((await handleContact(post(valid), env, throwing)).status, 502);
  const res = await handleContact(post(valid), {}, fakeFetch().impl);
  assert.equal(res.status, 500);
  assert.match(await res.text(), /franbasguil@gmail\.com/);
});

test('unknown languages fall back to English', async () => {
  const res = await handleContact(post({ ...valid, lang: 'fr' }), env, fakeFetch().impl);
  assert.equal(res.headers.get('Location'), '/en/thanks/');
});

test('the subject never contains line breaks', () => {
  const email = buildEmail({ ...valid, name: 'Ana\r\nBcc: x@y.z' }, 'owner@example.com');
  assert.ok(!/[\r\n]/.test(email.subject));
  assert.deepEqual(validate(valid), []);
});
