# Rise Up 2027 — custom registration, Google Sheets and Resend

The original custom-designed registration form remains on the Rise Up website. It sends JSON to a Vercel serverless endpoint, which validates the registration and appends it to Google Sheets. The endpoint then attempts to send a confirmation email through Resend.

## Registration flow

1. An attendee completes the custom form on https://riseup2027.vercel.app/.
2. The browser posts the form data as JSON to `/api/register`.
3. Vercel validates the fields and appends a row to Google Sheets.
4. After the sheet write succeeds, Vercel attempts to send a confirmation email through Resend.
5. The page displays its success state only after Google Sheets confirms the row was appended.

Tally is not part of this workflow. No Supabase project, database, n8n instance or separate server is required.

## 1. Prepare the Google Sheet

1. Create or open the Google spreadsheet that will store Rise Up registrations.
2. Create a worksheet tab named `Registrations` (or choose a different name and set `GOOGLE_SHEET_TAB`).
3. Add these headers in row 1, in this exact order:

   `Submitted at | Name | Gender | WhatsApp number | Email address | Occupation | Profile category | Other profile category | Breakout session | Question for speakers`

4. Keep the spreadsheet accessible to the Google service account configured below.

## 2. Create Google service account credentials

1. Open Google Cloud Console and create or select a project.
2. Enable the **Google Sheets API** for that project.
3. Create a service account under **IAM & Admin → Service Accounts**.
4. Create a JSON key for the service account and download it securely.
5. Open the target Google Sheet and share it with the service account's `client_email` address, granting **Editor** access.
6. Keep the downloaded JSON key private. Do not commit it to GitHub or put it in browser-side code.

## 3. Configure Vercel environment variables

In Vercel → Project → Settings → Environment Variables, add these server-side variables for Production (and Preview if needed):

- `GOOGLE_SERVICE_ACCOUNT_JSON`: the complete contents of the service account JSON key file, pasted as one JSON value.
- `GOOGLE_SHEET_ID`: the spreadsheet ID from the URL between `/spreadsheets/d/` and `/edit`.
- `GOOGLE_SHEET_TAB`: `Registrations` (or the exact worksheet tab name).
- `RESEND_API_KEY`: your Resend API key.
- `RESEND_FROM_EMAIL`: `Rise Up 2027 <onboarding@resend.dev>` for temporary testing.

Do not prefix these variables with `PUBLIC_`, and never commit their values to GitHub.

## 4. Resend temporary sender limitation

Resend's `onboarding@resend.dev` sender is restricted to the email address associated with your Resend account. It is useful for testing the confirmation email to yourself, but it will not send to arbitrary attendee email addresses. Registration will still be saved to Google Sheets if Resend rejects an attendee email; the API response includes `emailSent: false` and the page still confirms the saved registration.

For attendee-wide confirmation emails, configure a sending domain dedicated to Rise Up and update `RESEND_FROM_EMAIL` after verifying it in Resend.

## 5. Test the registration flow

1. Add the environment variables in Vercel.
2. Redeploy the project after saving them.
3. Submit a test registration using realistic test details.
4. Confirm that a new row appears in the `Registrations` worksheet.
5. To test Resend's temporary sender, use the email address associated with your Resend account.
6. Check Vercel function logs if the sheet write fails. Confirm that the service account has Editor access and that the spreadsheet ID and worksheet name are correct.

## Registration data

The form fields and their required/optional status are documented in [REGISTRATION-FIELDS.md](./REGISTRATION-FIELDS.md).
