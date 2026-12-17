# Rent-RO-Vastra — static frontend + incremental backend

The site is a plain HTML/CSS/JS frontend with a backend being added one piece at
a time. **Done: authentication (piece 1) and the shared product/stock/orders
catalog (piece 2).** Cart, messages, reviews and client looks are still
browser-local and will get their own piece later.

## Run it

No dependencies, no build step, no `npm install` needed — Node.js built-ins only.

```
npm start          # → http://localhost:3010
```

The server also serves the static pages, so clean URLs like `/login`,
`/collection` and `/account` work. Open it at **http://localhost:3010** (use
`localhost`, not `127.0.0.1` — Firebase authorizes `localhost` by default).

Tests: `npm test` (starts the server on a throwaway port and data file). If your
PowerShell blocks `npm.ps1`, run `node test-auth.js` and `node test-shop.js`
directly.

## Piece 1 — authentication (Firebase)

`auth.html` uses the Firebase Auth client SDK (loaded from CDN, no npm install)
for **Google sign-in** and **email/password**:

- **signup requires a 6-digit email OTP** (Brevo) before the Firebase account is created;
  both the Login and Register tabs also offer **Google sign-in**
- forgot password sends a **real reset link** via Google
- login accepts email (or your username / phone / first name, mapped locally)

After a Firebase sign-in, the browser sends the Firebase ID token to
`POST /api/auth/firebase`. The server verifies it with Google's
`accounts:lookup` endpoint, finds or creates the matching local user, and sets
this site's session cookie (`HttpOnly`, `SameSite=Lax`). No password is ever
stored or sent to our server. Local users/sessions persist in `data/auth.json`
(gitignored).

`firebase-config.json` holds the public Firebase web config — shared by the
browser and the server (the server needs only `apiKey` for token verification).
To deploy, add your production domain in Firebase Console → Authentication →
Settings → Authorized domains.

`store.js` keeps a `localStorage` copy of the user list so the pages'
synchronous `currentUser()` / `getUsers()` keep working. Cart/wishlist/orders
remain in the browser for now. The old `/api/auth/*` password endpoints still
exist for the tests but are no longer used by the UI.

### Email OTP (signup only)

`POST /api/auth/otp/send` generates a 6-digit code, stores it for 10 minutes and
emails it through Brevo. `POST /api/auth/otp/check` validates and consumes that
code before Firebase creates the account — the code is never returned to the
browser once email delivery is configured. Set these Render environment
variables (Brevo free tier allows 300 emails/day):

```
BREVO_API_KEY=your-brevo-api-key
BREVO_FROM=your-verified-sender@example.com
```

Without them the server logs the code to its console and returns it in the
response for local testing only (`delivery: "dev"`). Verify `BREVO_FROM` as a
sender in Brevo first, otherwise sends fail with a 502.

## Piece 2 — shared catalog (products / stock / orders)

Products and orders now have one server-side copy in `data/shop.json` (gitignored),
so an item added in `admin.html` reaches **every browser and every user** —
including the Styla chatbot, which re-reads the live list before answering and
sends full item info (price, stock, category, occasion, style, description) to
Gemini. No bot-code change is needed for a new cloth.

- `GET /api/catalog` → `{ products, orders }`. A key is `null` until that side has
  ever been written, so a fresh server never wipes an existing browser copy.
- `PUT /api/catalog` with `{ products: [...] }` and/or `{ orders: [...] }` replaces
  that whole array (capped at 1000 products / 5000 orders) — matches the admin
  save pattern. `saveProducts()` / `saveOrders()` in `store.js` and `admin.html`
  push here automatically.
- Every served HTML page gets `window.__CATALOG__` injected before `</head>`.
  `store.js` adopts it synchronously at load and re-polls `/api/catalog` every
  60s, so open customer tabs pick up new items without a reload. `localStorage`
  stays as the fast cache used by the existing synchronous pages.

Note: the collection/home cards are still hardcoded in HTML, so a brand-new item
is answerable by the chatbot (and clickable from its result card) but does not
appear as a new card on `/collection` until that page is made dynamic.

**Security:** `PUT /api/catalog` is currently unauthenticated — anyone who knows
the endpoint can overwrite the catalog or orders. Add admin authorization before
exposing this on a public site with real data.

**Persistence:** Render's free plan has ephemeral disk, so `data/shop.json` (and
`data/auth.json`) are lost on redeploy unless a persistent disk is attached.

## Still to add (one piece at a time)

- Dynamic product cards on `/collection` and `/` from the shared catalog
- Admin authorization for `/api/catalog`
- Cart, messages, reviews, client looks
- Server-side pricing / stock validation at checkout
- AI proxy (keeps the Gemini key on the server)

## File map

- `server.js` — static serving, auth API (incl. Firebase token exchange), catalog API
- `firebase-config.json` — public Firebase web config
- `test-auth.js`, `test-shop.js` — auth and catalog API tests
- `store.js` — client data layer + Firebase Auth calls + catalog sync
- `chat.js` — Styla chat widget (still rule-based / direct Gemini)
- `app.js`, `modern.js` — UI behaviour
- `*.html` — pages; `styles.css` — styles
- `data/auth.json` — local user/session store (created on first run)
- `data/shop.json` — local product/order store (created on first write)
