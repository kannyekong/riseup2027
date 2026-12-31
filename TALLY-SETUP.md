# Tally + Google Sheets setup

The original custom registration form and all its fields are preserved in
`src/pages/index.astro`. The Google Apps Script receiver in
`google-apps-script/Code.gs` writes those fields to a Google Sheet.

## Important Tally integration note

Tally does not provide a supported public endpoint for an external custom HTML
form to submit entries into an existing Tally form. Tally forms are designed to
collect submissions through Tally's own hosted/embedded form UI. To have the
same registrations appear in both Tally and Google Sheets, create a Tally form
with the same fields and enable Tally's Google Sheets integration, then embed
that Tally form on the site. This replaces the custom HTML form UI, although
the surrounding Rise Up page design remains unchanged.

To finish that option, provide the published Tally form URL (or form ID). The
fields to recreate are listed in `REGISTRATION-FIELDS.md`.
