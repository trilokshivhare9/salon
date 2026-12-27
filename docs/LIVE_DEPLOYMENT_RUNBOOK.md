# StyleSlot Live Production Deployment Runbook (5 Subdomains)

This guide covers the **one-time DNS + SSL setup** on your Mumbai VPS (`129.121.133.105`) before pushing `production` to trigger the isolated folder-based GitHub Actions deploys.

---

## 1. Domain Map

| Subdomain | App Folder | Target Folder / Process | Purpose |
| :--- | :--- | :--- | :--- |
| `styleslot.in` (+ `www`) | `landing/` | `/var/www/styleslot-landing` | Marketing website & self-registration |
| `app.styleslot.in` | `salon-admin/` | `/var/www/styleslot-admin` | New Salon Admin portal (`/login`, `/admin/:slug/*`) |
| `api.styleslot.in` | `backend/` | `pm2` `styleslot-api` (`:3000`) | Shared NestJS API, SSE stream & WhatsApp webhook |
| `book.styleslot.in` | `apps/web/` | `/var/www/styleslot-book` | Customer WhatsApp Web-Flow (`/book/:slug/:token`), `#book/:slug` & legacy `#login` |
| `super.styleslot.in` | `apps/web/` | `/var/www/styleslot-super` | Isolated Super Admin portal (`#superadmin-login`) |

---

## 2. One-Time DNS Records (Domain Registrar / Cloudflare)

Create **A records** pointing all hosts to `129.121.133.105`:
- `@` (`styleslot.in`) -> `129.121.133.105`
- `www` -> `129.121.133.105`
- `app` -> `129.121.133.105`
- `api` -> `129.121.133.105`
- `book` -> `129.121.133.105`
- `super` -> `129.121.133.105`

---

## 3. One-Time VPS Folders & SSL Certificate Setup

SSH into `129.121.133.105`:

```bash
# 1. Create clean static site directories
sudo mkdir -p /var/www/styleslot-landing /var/www/styleslot-admin /var/www/styleslot-book /var/www/styleslot-super
sudo chown -R $USER:$USER /var/www/styleslot-landing /var/www/styleslot-admin /var/www/styleslot-book /var/www/styleslot-super

# 2. Issue one unified Let's Encrypt certificate covering all 6 domains
sudo certbot certonly --nginx \
  --cert-name styleslot.in \
  --expand \
  -d styleslot.in \
  -d www.styleslot.in \
  -d app.styleslot.in \
  -d api.styleslot.in \
  -d book.styleslot.in \
  -d super.styleslot.in
```

After running `certbot`, verify `/etc/letsencrypt/live/styleslot.in/fullchain.pem` exists, then run:

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 4. Meta WhatsApp Webhook Update

In Meta Business Manager -> WhatsApp -> Configuration -> Webhook:
- **Callback URL:** `https://api.styleslot.in/api/v1/whatsapp/webhook`
- **Verify Token:** matches `WHATSAPP_VERIFY_TOKEN` in `/var/www/styleslot/backend/.env`

---

## 5. Folder-Isolated Push-to-Deploy Behavior (`production` Branch)

Each workflow listens strictly to its own folder on `production`:
- Edit `landing/**` -> deploys **only** `styleslot.in` (`.github/workflows/deploy-landing.yml`)
- Edit `salon-admin/**` -> deploys **only** `app.styleslot.in` (`.github/workflows/deploy-salon-admin.yml`)
- Edit `apps/web/**` -> deploys **only** `book.styleslot.in` + `super.styleslot.in` (`.github/workflows/deploy-web-and-super.yml`)
- Edit `backend/**` -> deploys **only** `api.styleslot.in` (`.github/workflows/deploy.yml`)
- Edit `nginx.conf` -> reloads **only** Nginx (`.github/workflows/deploy-nginx.yml`)

*(First push to `production` can trigger each workflow once via GitHub Actions `Run workflow` / `workflow_dispatch` so all 5 VPS folders get populated initially.)*
