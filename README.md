# Rise Up 2027 — Astro + Tailwind CSS

This project preserves the deployed Rise Up 2027 page structure, styling,
visual assets, and original registration field definitions, with Netlify-specific
form handling removed. It is prepared for Vercel hosting.

## Local development
```bash
npm install
npm run dev
```

## Build
```bash
npm run build
npm run preview
```

## Registration integrations
- Google Sheets receiver: `google-apps-script/Code.gs`
- Set `PUBLIC_GOOGLE_APPS_SCRIPT_URL` in `.env` / Vercel environment variables.
- See `TALLY-SETUP.md` and `REGISTRATION-FIELDS.md` for the Tally + Sheets route.

**Tally limitation:** Tally does not expose a supported public submission API
for arbitrary custom HTML forms. To send registrations into both Tally and
Google Sheets, use a Tally form with its native Google Sheets integration.
That means embedding Tally's form UI in the registration area. The published
Tally form URL is required to complete that final connection.
