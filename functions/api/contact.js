/** POST /api/contact: the contact form. Logic and tests live in src/server/contact.mjs. */
import { handleContact } from '../../src/server/contact.mjs';

export const onRequestPost = ({ request, env }) => handleContact(request, env);
