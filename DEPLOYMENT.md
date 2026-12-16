# AvSocial Website Deployment Guide

## 1. Environment Variables
Set these environment variables in your hosting provider (or `.env.local` for local preview):
- `VITE_SUPABASE_URL` — Supabase project URL
- `VITE_SUPABASE_KEY` — Supabase anon/publishable key (`VITE_SUPABASE_ANON_KEY` also works)

## 2. Build Command & Output
```bash
npm ci
npm run build
```
Output directory: `dist/`

## 3. Hosting Options (SPA Fallback Configured)
- **Cloudflare Pages / Netlify**: Uses `public/_redirects` (copied into `dist/_redirects`). Build command: `npm run build`, output folder: `dist`.
- **Vercel**: Uses `vercel.json` (rewrites SPA routes to `/index.html` while keeping `/.well-known/assetlinks.json` accessible as JSON).
- **Nginx VPS**: Copy `dist/` to `/var/www/avsocial-website/dist` and adapt `nginx.conf.example`.

## 4. Android App Links Verification (`avsocial.app`)
`public/.well-known/assetlinks.json` is pre-configured for package `com.avsocial.app` (`/@`, `/post/`, `/video/`, `/reel/`, `/join`).
Before publishing to production, replace `REPLACE_WITH_RELEASE_SIGNING_SHA256_FINGERPRINT` in `public/.well-known/assetlinks.json` with your Play App Signing / release keystore SHA-256 fingerprint:
```bash
keytool -list -v -keystore your-release-key.jks -alias your-alias
```
