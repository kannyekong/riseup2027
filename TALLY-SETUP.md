# Rise Up 2027 — Tally, Google Sheets and Resend

The website embeds the published Tally registration form. Tally stores the submissions and can sync them directly to Google Sheets. A Vercel serverless webhook sends the attendee a confirmation email through Resend after a successful submission.

## Registration flow

1. A visitor completes the embedded Tally form on the Rise Up website.
2. Tally records the submission.
3. Tally's Google Sheets integration adds the submission to the connected spreadsheet.
4. Tally sends a signed webhook to `/api/tally-webhook`.
5. The Vercel function verifies the signature and sends the attendee confirmation email through Resend.

No Supabase project, database, n8n instance or separate server is required.

## 1. Connect Tally to Google Sheets

1. Open the published Rise Up form in Tally: https://tally.so/r/yXxg98
2. Open **Integrations** and connect **Google Sheets**.
3. Authorize the Google account that should own the registration spreadsheet.
4. Create a new spreadsheet or select an existing spreadsheet and worksheet.
5. Enable **Export existing submissions** if you want earlier registrations copied over.
6. Save the integration and confirm that it appears as connected in Tally.

Tally adds a row to the connected spreadsheet for each completed submission. Check the integration's delivery log if a row does not appear.

## 2. Configure Resend

1. Create an API key in Resend.
2. Verify the sending domain in Resend and add the DNS records it provides.
3. Choose a sender address on that verified domain, for example `Rise Up 2027 <registrations@your-domain.com>`.

The Resend test sender `onboarding@resend.dev` is restricted and is not suitable for general attendee confirmations.

## 3. Add Vercel environment variables

In Vercel → Project → Settings → Environment Variables, add these server-side variables for Production (and Preview if you want to test there):

- `TALLY_SIGNING_SECRET`: a secret string you create for the Tally webhook.
- `RESEND_API_KEY`: your Resend API key.
- `RESEND_FROM_EMAIL`: the sender address on your verified domain, e.g. `Rise Up 2027 <registrations@your-domain.com>`.

Do not prefix these variables with `PUBLIC_`, and do not commit their values to GitHub.

## 4. Connect the Tally webhook

1. Open the published form in Tally and go to **Integrations**.
2. Connect **Webhooks**.
3. Set the endpoint URL to `https://riseup2027.vercel.app/api/tally-webhook`.
4. Set the signing secret to exactly the same value as Vercel's `TALLY_SIGNING_SECRET`.
5. Save the webhook.

Tally sends a signed `FORM_RESPONSE` event when a completed form is submitted. The Vercel endpoint verifies the `Tally-Signature` header before sending email. It uses the Tally event ID as a Resend idempotency key to avoid duplicate confirmation emails if Tally retries a delivery.

## 5. Deploy and test

1. Merge/deploy the repository changes to Vercel.
2. Add the three environment variables in Vercel and redeploy after adding them.
3. Connect the Google Sheets integration and webhook in Tally.
4. Submit a test registration using an email address you can access.
5. Confirm that the submission appears in Google Sheets and that the confirmation email arrives.
6. In Tally's Integrations tab, check the delivery logs for both integrations if anything is missing.

Tally expects webhook endpoints to return a 2xx response within 10 seconds. Failed deliveries are retried automatically. The endpoint returns an error if Resend rejects the email so Tally can retry; Resend idempotency prevents the same event from sending duplicate messages.

## Registration fields

The Tally form should collect the fields listed in [REGISTRATION-FIELDS.md](./REGISTRATION-FIELDS.md). The webhook locates the attendee email by its email field type and uses the labels for the attendee name and breakout session.
