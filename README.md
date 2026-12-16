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

## Explore Skunkworks (`explore.html`)

As the page scrolls, Skunkie comes apart along his joints and his pieces rebuild into each service: his face fronts a website, his hands run the automation, his core holds the custom software together, his feet stand on the managed IT. At the end he is whole again and waves.

- `explore.js` draws the stage in plain WebGL 2 with no libraries and no build step. `SCENES` holds what each scene shows and where; `DRAW` holds the small interface pictures (words included); `KEEP` lists parts that travel whole instead of breaking into chips.
- The page scrolls normally. If a visitor stops halfway through a change, the change finishes by itself; the page is never scrolled for them.
- `assets/explore/parts.webp` (the cut-out parts) and `parts-depth.webp` (their height map) come from `scripts/explore/cut_parts.py`, which takes his smile and build from `assets/skunkie/skunkie-wave@2x.webp` and his open hands from `skunkie-shrug@2x.webp` (scaled up, because that drawing is too tall and thin). It prints the `PARTS` table that `explore.js` needs; keep the two in step.
- With reduced motion, no script or no WebGL 2, each section shows a picture instead (`assets/explore/still-0.webp` to `still-6.webp`). They are captures of the scenes, so retake them if a scene changes.

## Sign in, account dashboard and sales CRM (`account/`)

- The person icon in the header is the **Sign in** button (`data-account-link`). `header.js` switches it to the dashboard and shows the person's initial when a session is saved in this browser.
- `account/index.html` signs people in with Microsoft (authorisation code with PKCE, no library, no secret) or an emailed 6-digit code. Sessions come from the sign-in service in `skunkworks-aus/forms-api` (`/api/portal`, see its SETUP.md section 7). Release that first.
- `account/dashboard.html` is the customer's account: my account, get help, quotes and invoices, services, store orders. Staff, sales and admin who land there are sent to the staff workspace (below). Admins can still open the customer tabs from its menu.
- `account/crm.html` is the sales CRM. It reads and writes the SharePoint Sales Hub through Microsoft Graph as the signed-in person, so SharePoint's "edit only your own items" rule still applies. List ids and choice values are at the top of `account/crm-data.js`; they must match SharePoint exactly. Set `PRICES_ARE_PLACEHOLDERS` there to false once real prices are in the Products list. Businesses whose names start with "test" are shown with a TEST badge.
- Microsoft sign-in stays off until `clientId` in `account/portal.js` holds the app registration's Application (client) ID.
- The account pages are `noindex` and allow connections to Microsoft sign-in, Graph and the SharePoint site in their security policy; no other page does.
- Store orders link to the Shopify store's own sign-in. One shared login with the store needs Shopify Plus.

### Staff workspace (`account/staff.html` and `account/crm.html`)

| Side | Files |
| --- | --- |
| Customer | `dashboard.html`, `dashboard.js`, `account.css` |
| Staff | `staff.html`, `staff.js`, `staff-shell.js` (menu and shared pieces), `crm.html`, `crm.js`, `crm-data.js` (SharePoint), `staff.css`, `pass-stripe.svg` |
| Both | `index.html`, `signin.js`, `portal.js`. Agree on changes to these first. |

- Pages by level: staff see Home, My profile and Tools. Sales also see leads, follow-ups, quotes, calls, training and resources. Admins also see People (levels, switching accounts on and off). The sign-in service and SharePoint enforce the levels; hiding a menu item is not the protection.
- Job title, phone, location and photo on My profile are read from the person's Microsoft 365 account with the `User.Read` permission, and kept in memory only. The photo is kept for that browser tab.
- The check-up link uses the part of the person's email before the @ as its partner code.
- The staff pages have their own frame instead of the website header and footer, because someone at work needs the staff menu, not the services menu.

Design direction: lead with what needs doing next. Colours are the website's own variables, so both themes follow the site: black, off-white and greys, with the blue for where you are and how far along a lead is. Red, amber and green only mean late, today and done, and always come with words. Geist throughout. Controls have an 8px radius, panels 12px, no shadows. The one decorated thing is the staff pass, black with a skunk's white stripe. Skunkie appears on Home only and stays off the sales pages.
