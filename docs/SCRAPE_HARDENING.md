# Stock Context — scrape hardening

**Goal:** Keep the site open to anyone with the link (no sign-up), but raise the cost of bulk harvest.

This is **not** Cloudflare Access. A determined person with a real browser can still copy pages slowly. Casual `curl` / script dumps should get challenged or throttled.

## What ships in this repo

| Control | Where | Effect |
|---------|--------|--------|
| `robots.txt` `Disallow: /` | [`app/robots.ts`](../app/robots.ts) | Polite crawlers stay out |
| `noindex, nofollow` | [`app/layout.tsx`](../app/layout.tsx) | Search engines should not index |
| Public JSON rate limit | `storage.stockthemes.ai/stockcontext/*` via stockthemes CF zone | Burst harvest → managed challenge |

Prod browsers already use same-origin baked `/chart-data/…` (CDN CORS is not required for `stockcontext.info`). CI sync prefers R2 credentials.

## Cloudflare checklist — zone `stockcontext.info`

`stockcontext.info` NS are Cloudflare, but **not** the same account as `stockthemes.ai`. Do this in the account that owns the zone:

### 1. Orange-cloud DNS (required for Bot Fight / WAF)

In **DNS → Records**:

- Set apex `A` records (GitHub Pages `185.199.108–111.153`) to **Proxied** (orange cloud), **or**
- Prefer a proxied `CNAME`/`www` setup if apex proxy + GitHub SSL misbehaves

SSL/TLS: **Full** (or Full strict once GitHub Pages cert is valid). If you get redirect loops / SSL errors, temporarily grey-cloud, fix cert, then re-proxy.

Update [CUSTOM_DOMAIN.md](./CUSTOM_DOMAIN.md) once proxy is stable (today it recommends DNS-only).

### 2. Bot Fight Mode

**Security → Bots → Bot Fight Mode** → On  
(Super Bot Fight if on Pro+: block definitely automated, challenge likely automated.)

### 3. Rate limit (HTML + baked JSON)

**Security → Rate limiting** (or WAF rate-limit ruleset). Free/Pro often allow **1** rule, period **10s**:

| Field | Suggested value |
|-------|-----------------|
| Match | `stockcontext.info` — all paths, or at least `/theme/*`, `/ticker/*`, `/chart-data/*` |
| Then | Managed Challenge when **> 60 requests / 10 seconds** per IP |
| Mitigation | 10s |

Do **not** set this so low that normal browsing + Next asset loads 1015. Start at 60/10s; raise if real users get challenged.

### 4. Optional WAF custom rule

Challenge requests that look non-browser (examples — tune carefully):

- Missing `Accept-Language`, **and**
- `User-Agent` contains `curl` / `python-requests` / `Scrapy` / `Go-http-client`

Keep allow for your own monitoring IPs if needed.

## Verify

```bash
# Polite crawl block (after Pages deploy with robots.ts)
curl -s https://stockcontext.info/robots.txt
# expect: Disallow: /

# CDN burst guard (stockthemes zone — after apply:corpus-rate-limits)
# for i in $(seq 1 150); do
#   curl -s -o /dev/null -w "%{http_code}\n" \
#     "https://storage.stockthemes.ai/stockcontext/manifest.v0.json"
# done
# expect: mostly 200, then 429 / challenge pages under load

# Site still open in a normal browser (no login wall)
open https://stockcontext.info/
```

## Apply CDN rule (stockthemes.ai account)

The Pages/purge `CLOUDFLARE_API_TOKEN` in MosaicBot `.env` **cannot** edit WAF (403). Either:

**A — Dashboard (fastest)**  
Cloudflare → zone **stockthemes.ai** → **Security** → rate-limit / WAF rules → edit **`stockthemes corpus scrape guard`**. Inside the `storage.stockthemes.ai` group, add:

```text
or starts_with(http.request.uri.path, "/stockcontext/")
```

Keep action **Managed Challenge**, ~**120 requests / 10 seconds** per IP.

**B — API**  
Create a token with **Zone WAF → Edit** on `stockthemes.ai`, then from `mosaicbot_stockthemes`:

```bash
CLOUDFLARE_WAF_API_TOKEN=… CLOUDFLARE_ZONE_ID=… npm run apply:corpus-rate-limits
```

(The apply script already includes `/stockcontext/` in the combined expression.)

## Related

- [CUSTOM_DOMAIN.md](./CUSTOM_DOMAIN.md) — DNS / Pages / Supabase redirects
- stockthemes [`docs/CORPUS_SCRAPE_HARDENING.md`](../../mosaicbot_stockthemes/docs/CORPUS_SCRAPE_HARDENING.md) — shared CDN rate-limit rule
