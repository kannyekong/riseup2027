# Rise Up 2027 — Supabase + Resend registration

The existing Rise Up registration form remains custom and keeps its current design.

## Architecture

1. Astro posts the form to the `register-rise-up` Supabase Edge Function.
2. The function validates the payload and inserts it into `public.rise_up_registrations`.
3. After the database insert succeeds, the function sends the attendee confirmation using Resend.
4. If `ORGANISER_EMAIL` is configured, Resend also sends an organiser notification.
5. Email delivery is best-effort: a Resend outage does not undo a saved registration.

## 1. Apply the database migration

In the Supabase Dashboard for project `smbyqcoojhgazfwffitf`, open **SQL Editor** and run:

`supabase/migrations/202612310001_create_rise_up_registrations.sql`

The table has Row Level Security enabled and no public read/write policies. The Edge Function uses the server-side service role to insert registrations.

## 2. Deploy the Edge Function

Install the Supabase CLI, authenticate, then from the repository root run:

```bash
supabase login
supabase link --project-ref smbyqcoojhgazfwffitf
supabase functions deploy register-rise-up --no-verify-jwt
```

The function reads the Supabase project URL and service-role key from the Edge Function runtime. Do not put the service-role key in the browser or Vercel.

## 3. Configure Resend secrets

In Resend, create an API key. For production delivery to attendees, verify a sending domain and configure its DNS records in Resend.

In Supabase Dashboard → Edge Functions → Secrets, add:

- `RESEND_API_KEY`: the Resend API key.
- `RESEND_FROM_EMAIL`: e.g. `Rise Up 2027 <registrations@your-verified-domain.com>`.
- `ORGANISER_EMAIL`: optional organiser notification address.

Do not commit these values to GitHub. The Resend test sender `onboarding@resend.dev` is only suitable for initial testing and has recipient restrictions.

## 4. Configure Vercel environment variables

In Vercel → Project → Settings → Environment Variables, add:

- `PUBLIC_SUPABASE_URL` = `https://smbyqcoojhgazfwffitf.supabase.co`
- `PUBLIC_SUPABASE_ANON_KEY` = your project's publishable key (or legacy anon key).

These are public client values. Never use the Supabase service-role/secret key here.

Redeploy the site after adding the variables.

## 5. Test before opening registration

1. Submit one test registration using an email address you control.
2. Confirm a row appears in `rise_up_registrations`.
3. Confirm the attendee email arrives.
4. If configured, confirm the organiser notification arrives.
5. Test invalid fields and a failed network request.
6. Confirm the browser only shows the success screen after the database confirms the insert.

## Data fields

The table stores name, gender, WhatsApp number, email, occupation, profile category, optional other description, selected breakout session, optional speaker question and creation timestamp.

## Notes

- The function allows the production site origin and local Astro development origins.
- No public SELECT policy is created; registrations are not readable from the browser.
- The attendee email is sent after the database insert. If email delivery fails, the registration remains saved and the function still returns success with `emailSent: false`.
- Resend's free plan has sending limits; check the current plan and daily allowance before the event.
