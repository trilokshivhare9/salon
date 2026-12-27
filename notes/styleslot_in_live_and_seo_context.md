# StyleSlot (`styleslot.in`) Deployment & SEO Checkpoint Context

**Date Saved:** 2026-12-26 (IST)  
**Follow-Up Target:** Review in **2–3 days (2026-12-28 / 2026-12-29)** in Google Search Console & live search results.  
**Active Dev Branch During This Session:** `feature/whatsapp-web-session-booking` (`production` branch was intentionally **NOT** modified or merged).

---

## 1. Where We Are (Architecture & Live Servers)

Everything lives inside **one monorepo**, with each "room" isolated so deploying `landing/` never touches the old live app or unfinished `salon-admin/` / `backend/` work:

| Room / Folder | Live Location | VPS Path | Current Status |
| :--- | :--- | :--- | :--- |
| **`landing/`** | `https://styleslot.in` & `https://www.styleslot.in` | `/var/www/styleslot-landing` | **Live (`200`)** with Let's Encrypt HTTPS, `gzip`, asset caching |
| **`apps/web/`** *(old frontend)* | `https://129.121.133.105.sslip.io` | `/var/www/styleslot/apps/web/dist` | **Live (`200`)**, untouched on `production` |
| **`backend/`** *(old API + WhatsApp bot)* | `https://129.121.133.105.sslip.io/api/v1/health` | `/var/www/styleslot/backend` (`:3000`) | **Live (`200`)**, untouched on `production` |
| **`salon-admin/`** *(new React Admin v2)* | Local dev only (`localhost:8082`) | *(Not deployed yet)* | Stays on `feature/whatsapp-web-session-booking` until ready for `app.styleslot.in` |

> **Important Deployment Rule:** Do **not** push unfinished work to `production` until `salon-admin/` and `backend/` are ready. Future landing-only CI deploys can use [deploy-landing.yml](file:///Users/trilokshivhare/Documents/New%20project/sall/.github/workflows/deploy-landing.yml) (watches `landing-live` branch and uploads only `landing/out/*` to `/var/www/styleslot-landing/`).

---

## 2. Hosting, DNS & VPS Configuration Completed on 2026-12-26

- **Domain Registrar / DNS:** Hostinger (`hpanel.hostinger.com/domain/styleslot.in`)
  - `A | @ | 129.121.133.105 | 60`
  - `CNAME | www | styleslot.in | 300`
  - `TXT | @ | "v=spf1 -all" | 300` *(preserved untouched)*
  - `TXT | @ | "google-site-verification=uOLlbfOjZMQGY5qRgPIfh0Td7K9_BpILTH2_Ki1lqp0" | 300` *(for Google Search Console — **do not delete**)*
- **VPS:** Bluehost `Standard VPS - NVMe 4` (`129.121.133.105`, Ubuntu 24.04)
  - Mac SSH public key (`~/.ssh/id_ed25519_trilokshivhare9.pub`) authorized on `root@129.121.133.105`.
  - Isolated Nginx site at `/etc/nginx/sites-available/styleslot.in` (repo reference: [styleslot.in.conf](file:///Users/trilokshivhare/Documents/New%20project/sall/infrastructure/nginx/styleslot.in.conf)) with:
    - Certbot HTTPS SSL for `styleslot.in` & `www.styleslot.in` (expires `2027-03-26`, auto-renewal configured).
    - `gzip` compression, `Strict-Transport-Security`, 1-year immutable cache on `/_next/static/`, and 7-day cache on PNG/SVG/ICO/WebP.
- **Build & Env Rules for `landing/`:**
  - Because `landing/.env.local` points to `localhost`, **always** override with production `NEXT_PUBLIC_*` env vars during `npm run build` (matching [landing/.env.production](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/.env.production)).
  - Currently `NEXT_PUBLIC_SELF_REGISTRATION_ENABLED="true"` (links go to `/register`; note that actual `POST /api/v1/public/salons/register` submission waits until the new backend module is deployed to production, while Login points to `https://129.121.133.105.sslip.io/#login`).

---

## 3. Technical & On-Page SEO Implemented (All Verified HTTP `200`)

1. **Crawl Files & Social Preview:**
   - [sitemap.ts](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/app/sitemap.ts) → `/sitemap.xml` (lists 10 URLs)
   - [manifest.ts](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/app/manifest.ts) → `/manifest.webmanifest`
   - [robots.txt](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/public/robots.txt) (`Sitemap: https://styleslot.in/sitemap.xml`)
   - [og-image.png](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/public/og-image.png) (1200×630 branded Open Graph image)
   - [favicon.png](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/public/favicon.png) (512×512 StyleSlot S + Scissors badge; replaced the old `%`-shaped `favicon.svg` and bust-cached via `/favicon.png?v=2`)
   - Direct Product Info Contact added across [CtaBanner.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/sections/CtaBanner.tsx), [Footer.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/layout/Footer.tsx), and `Organization` JSON-LD: **Trilok Shivhare**, Call & WhatsApp `+91 77470 32315` (`wa.me/917747032315`), Email `trilokshivhare9@gmail.com`.
2. **Metadata, Canonicals & Schema.org JSON-LD:**
   - [seo.ts](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/lib/seo.ts) & [JsonLd.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/seo/JsonLd.tsx)
   - Emits `Organization`, `WebSite`, `SoftwareApplication`, `FAQPage` (10 FAQs in [site.ts](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/config/site.ts)), and `BreadcrumbList`.
   - Updated [layout.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/app/layout.tsx), [page.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/app/page.tsx), [HeroSection.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/sections/HeroSection.tsx) (`<h1>WhatsApp Salon Appointment Booking Software</h1>`), [Footer.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/layout/Footer.tsx), and canonical metadata on `/register`, `/privacy`, `/terms`, `/data-deletion`.
3. **5 SEO Pillar & Comparison Pages** ([seo-pages.ts](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/config/seo-pages.ts), [PillarPageTemplate.tsx](file:///Users/trilokshivhare/Documents/New%20project/sall/landing/src/components/seo/PillarPageTemplate.tsx)):
   - `/salon-appointment-booking-software`
   - `/whatsapp-salon-booking-software`
   - `/free-salon-booking-software`
   - `/barbershop-and-mens-grooming-software`
   - `/compare/styleslot-vs-commission-apps`

---

## 4. Google Search Console & Expected Timeline (Important Reality Check)

- **What was completed in Google Search Console on 2026-12-26:**
  - Verified `styleslot.in` as a Domain property via DNS TXT record.
  - Submitted `https://styleslot.in/sitemap.xml` (`Sitemap submitted successfully`).
  - Ran Live Test on `https://styleslot.in/` → **`URL is available to Google` / `Page can be indexed`**.
  - Initiated **`REQUEST INDEXING`** on key URLs.
- **What we actually expect in 2–3 days (and what takes longer):**
  - **2–3 Days (Crawl & Brand Indexing Checkpoint):** Googlebot finishes crawling `styleslot.in` so **`site:styleslot.in` begins showing our indexed pages** instead of 0, and branded searches like `"styleslot.in"` or `"StyleSlot WhatsApp salon"` can start appearing.
  - **Important Honesty Note on Ranking #1:** Showing up at **#1 on top** for competitive searches (including outranking older brands like `getstyleslot.com` / `styleslot.luminexbrands.com` on `"styleslot"`, and ranking Top 1–3 on `"salon appointment booking software"`) is **not guaranteed in 3 days** by code alone — it takes **3–12+ weeks** of external trust signals (backlinks, directory listings, real traffic, and regular fresh pages).

---

## 5. Checklist When We Resume in 2–3 Days

1. Run Google search checks for:
   - `site:styleslot.in`
   - `"styleslot" India`
   - `"salon appointment booking software" styleslot`
2. Open **Google Search Console → Pages & Sitemaps & Performance** to inspect:
   - How many of the 10 sitemap URLs are marked **Indexed** vs **Discovered - currently not indexed**.
   - Any structured data (`FAQ`, `SoftwareApplication`) or Core Web Vitals reports.
   - Any queries/impressions starting to appear.
3. Verify **Bing Webmaster Tools** import from Google Search Console is completed.
4. Review off-page backlink & directory progress (**SoftwareSuggest, G2, Capterra, SaaSHub, AlternativeTo, Product Hunt, LinkedIn Company Page**), and plan Phase 2 content/city pages (e.g., India city landing pages or blog guides) based on real Search Console impressions.
