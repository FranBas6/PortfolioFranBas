# CLAUDE.md

Personal portfolio of Francisco José Bas Guil (Fran). Static Astro site, Spanish and English, deployed on Cloudflare Pages. **This repository is public.**

## Read first

- `.private/plan-full.md`: the full plan and source of truth, including local paths and source locations. Private, never committed. Never copy paths or internal names from it into any other file.
- `docs/plan.md`: public version of the plan.
- `docs/fleetx-rules.md`: what may and may not be published about FleetX. **Mandatory before writing any FleetX text.**
- `docs/content-guide.md`: content model, lengths, tone, how to add a project.
- `docs/design-system.md`: design tokens, components and states. **Approved**; it is the reference for the implementation. Pixel-level specs per screen are in the Claude Design handoff (`.private/design_handoff_portfolio_fase3/`).

## Working rules

- Work one phase at a time (plan, section 12). At the end of each phase: stop, summarise, wait for confirmation. Before each phase, explain the plan in a few lines.
- Talk to Fran in Spanish. Code, file names and commit messages in English.
- Small, descriptive commits. Never push unless Fran asks. The remote is the public repository `FranBas6/PortfolioFranBas` (`origin`); pushing runs the pre-push hook.
- A decision that is not in the plan is proposed with a recommendation, never improvised. Once approved, record it in `.private/plan-full.md` and in `docs/plan.md` (section 14), the latter without paths or internal names.
- Never invent facts about Fran or Fran's projects. If something is not in the plan or the repositories, ask.
- Implement the design exactly as approved; any change to it is proposed first and recorded in `docs/design-system.md`.
- Check every visual change in a real browser at 375, 768 and 1280 px.

## Branches

- Never commit directly to `main` or `develop`. Every change starts on a branch cut from `develop`.
- Names, in English: `phase/<n>-<topic>` for a phase (`phase/2-content`); `feat/…`, `fix/…`, `docs/…`, `chore/…` for anything smaller (`fix/month-format`).
- A phase branch is merged into `develop` with a merge commit (`git merge --no-ff`, message `merge(phase <n>): …`) so each phase stays one block in the history. Smaller branches are fast-forwarded (`git merge --ff-only`).
- Delete the branch after merging, locally and on the remote if it was pushed.
- Exception: `phase/6-motion` (motion and the new hero scene) stays on the remote after merging, and the tag `v1-design` marks the site before phase 6, so the previous design can be restored (revert the single `merge(phase 6)` commit, or roll back in Cloudflare Pages).
- `main` is fast-forwarded to `develop` only when Fran approves a phase. From phase 5 on, `main` is what is in production.
- Branch and tag names are public while they exist on the remote: the pre-push hook checks them for forbidden terms too.
- Commit author for this repository: Fran's GitHub noreply address (set in the local git config).

## FleetX rule (summary; full text in docs/fleetx-rules.md)

Only *what Fran did, with which technologies and why it matters* reaches this repository. Never: FleetX code (not even paraphrased), screenshots or internal diagrams, client or colleague names, internal names (repositories and their folders, services, tables, classes, branches, tickets, environments), company business figures, or local paths. This applies to content, code, comments, `docs/`, this file, `README.md` and commit messages.

Professional work is told only in the Experience section (`src/content/experience/`), CV-style. "FleetX" appears only there. Projects are personal only; there are no company project pages and no company images of any kind.

The forbidden-term list lives in `.private/forbidden-terms.txt`. Never print it, copy it, or use its terms in examples, tests, comments or commit messages.

## Commands

```bash
npm run dev                    # local server
npm run build                  # runs check-content first, then astro build
npm run check:content          # content checks; skips the term list with a warning if missing
npm run check:content:strict   # same, but the term list is required (used by pre-push)
npm test                       # tests for the forbidden-term matcher and the contact form handler
```

Node 24, pinned in `.nvmrc` (Astro 7 needs ≥ 22.23.4; Cloudflare Pages reads `.nvmrc` and also has `NODE_VERSION=24`). Run `nvm use` in this folder first: the machine's default Node is older and is used by other projects, so never change the global nvm default.

## Architecture

- `src/content/`: all text. Projects are Markdown with all fields in the frontmatter, one file per language with the same file name; the URL comes from `slug`. Schemas in `src/content.config.ts`.
- `src/i18n/`: `routes.ts` builds every URL (also used by `astro.config.mjs` for sitemap alternates), `ui.ts` holds interface labels (both languages must have the same keys), `utils.ts` has language, date and project-pairing helpers.
- `src/views/`: language-agnostic views. `src/pages/` only picks the language and renders a view.
- `scripts/check-content.mjs`: parity, non-translatable fields, images, lengths (`scripts/content-limits.mjs`) and forbidden terms. The pre-push hook (`.githooks/pre-push`) runs it with `--strict` and also scans the messages of the commits being pushed.
- Root `/` is redirected by language by a Pages Function (`functions/index.js`, 302); `src/pages/index.astro` is only a non-indexed fallback.
- Contact form: posts to `/api/contact` (`functions/api/contact.js`; logic and tests in `src/server/contact.mjs`), which emails the message through Resend (secret `RESEND_API_KEY`, plus `CONTACT_TO`, in the Cloudflare project; `.dev.vars` locally, never committed). `public/_routes.json` limits Functions to `/` and `/api/*`; everything else is static.
- The site's address is written only in `SITE` in `astro.config.mjs`; sitemap, canonical URLs, hreflang, JSON-LD and `robots.txt` (`src/pages/robots.txt.ts`) derive from it.
- Production: pushing `main` deploys to Cloudflare Pages (`franbasguil.pages.dev`) automatically; other branches get preview deployments. `public/googlef31bebfbef8fca96.html` is the Google Search Console verification file: never delete or rename it.
- No inline `<script>`, `<style>` or `style=""`: `astro.config.mjs` disables inlining so `public/_headers` can send a strict Content-Security-Policy without `'unsafe-inline'`. Keep it that way (set styles from JS through the CSSOM, never as attributes in markup).
- After changing a collection schema (`src/content.config.ts`), stop the dev server and delete `.astro/` and `node_modules/.astro/`: the dev content cache keeps entries parsed with the old schema.
- Local Cloudflare behaviour (headers, root redirect, functions, 404): build, then `npx wrangler pages dev dist`.
- Visual checks: build, `astro preview`, then a headless Chrome at 360/375/768/1280, and also in a very tall window (e.g. 1650 × 3600): never size a section by the viewport height (`vh`), it leaves huge gaps there. On phones an absolutely positioned element that escapes a scroll container widens the whole page, so check `innerWidth` equals the requested width.
