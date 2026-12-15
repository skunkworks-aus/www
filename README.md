# Skunkworks Australia website

Static website published by GitHub Pages from `main` at https://www.skunkworksau.com/.

The concise home page leads to Websites, Automation & AI, Business IT, Free Tech Check-up, About and Contact. Projects is temporarily hidden, with its route retained and marked noindex. `services.html` and `book.html` retain the original service and booking URLs. `our-work.html` forwards to Projects.

Run `node scripts/validate-site.mjs` and check desktop and phone layouts before release. Contact and booking forms submit directly through FormSubmit; a successful request does not confirm a booking. Inbox activation was confirmed during setup. The public recipient is `info@skunkworksau.com`.

Existing fonts, icons, social image, domain configuration and theme-sync workflow are retained. The shared page styles are `clarity.css`, `pages.css` and `production.css`, with group tokens loaded from `tokens.css`. Interaction code is `simple.js` and `site-navigation.js`. The minimal homepage uses scoped `home.css` and `home.js`; its service demonstrations remain on Websites, Automation and Check-up. General FAQs are on `services.html#faq`, with earlier home bookmarks forwarded to the relevant inner pages.

See `FEATURE-PRESERVATION.md` for the merge inventory and rollback approach.

Run `node --test scripts/test-enquiry.mjs` to verify enquiry success, failure, duplicate-send prevention and topic/contact handling without sending email. The native form action provides a non-JavaScript fallback; AJAX stays on the page. Never report delivery on an unsuccessful provider response.

The shared reference-style header uses `header.css`, `header.js` and the early `theme.js` preference loader. It includes a navigation drawer, Resources, local page search, a remembered light/dark setting, contact choices and ecosystem links. Theme colors in the page styles use `--site-*` variables; theme-sync source files remain unchanged. Projects remains hidden.

## Sales partner recruitment and referrals

- `careers/sales.html` is the recruitment landing page used in social posts (share image `assets/og-careers.jpg`, 1200×630). `/sales.html`, `/forms/sales.html` and `/careers/` forward to it. After a successful application `site-form.js` moves to `careers/applied.html` (set by `data-next` on the form). Add `?utm_source=facebook&utm_campaign=name` to ad links and the campaign is saved with the application.
- Partner links: any page with `?ref=partner-code` (for example `checkup.html?ref=jane-smith`) makes `referral.js` remember the code in this browser for 30 days and fill it into the "Referred by" field on the booking and contact forms.
- `forms/checkup-notes.html` (noindex) is what partners fill in during a free tech check-up call.
- These forms need the matching fields in `skunkworks-aus/forms-api` (`src/lib/forms.js`); release that first.

## Skunkie (home hero)

Skunkie, the mascot, is drawn with WebGL from the original rendered artwork. `assets/skunkie-atlas.webp` holds 20 frames (a sixteen-view turnaround, 22.5 degrees apart, and rocket boots), the `skunkie-atlas-v4-site` output of `scripts/build-skunkie-atlas-v4.py` in `skunkworks-academy/portal`, where the source strips live. If you rebuild the atlas, keep the frame lists in `scripts/skunkie/main.mjs` in step with its `skunkie-atlas-v4.json`. He turns toward the pointer, spins when dragged, asks "What do you need?" with three links when tapped, and "None of the above" shows the next set (CHOICE_SETS in main.mjs), and follows the reader down the edge of the screen on rocket boots. `assets/skunkie-poster.webp` paints first and stays as the fallback without WebGL or with reduced motion.

`skunkie.js` is `scripts/skunkie/main.mjs` minified (plain WebGL, no libraries), because the CSP only allows same-origin scripts and the site has no build step. To rebuild after editing `main.mjs`: `npm i --no-save esbuild && node scripts/skunkie/build.mjs`.
