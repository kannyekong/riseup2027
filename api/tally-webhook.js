import { createHmac, timingSafeEqual } from "node:crypto";

// Escape user-provided values before inserting them into the confirmation email.
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

// Convert Tally option IDs into their visible labels when option metadata is present.
function getFieldValue(field) {
  if (Array.isArray(field.value)) {
    const selected = new Set(field.value.map(String));
    const labels = (field.options ?? [])
      .filter((option) => selected.has(String(option.id)))
      .map((option) => option.text);
    return labels.length ? labels.join(", ") : field.value.join(", ");
  }

  return field.value ?? "";
}

// Match field labels without depending on Tally's generated question IDs.
function normalizeLabel(label) {
  return String(label ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

// Find a field by its label, using a small list of common label variants.
function findField(fields, labels) {
  const wanted = new Set(labels.map(normalizeLabel));
  return fields.find((field) => wanted.has(normalizeLabel(field.label)));
}

// Verify the Tally-Signature header using the official SHA-256 HMAC/base64 format.
function isValidTallySignature(payload, receivedSignature, secret) {
  if (!receivedSignature || !secret) return false;

  const expected = createHmac("sha256", secret)
    .update(JSON.stringify(payload))
    .digest("base64");

  const received = Buffer.from(receivedSignature);
  const calculated = Buffer.from(expected);

  return received.length === calculated.length && timingSafeEqual(received, calculated);
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ ok: false, error: "Method not allowed." });
  }

  const signingSecret = process.env.TALLY_SIGNING_SECRET;
  const resendApiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.RESEND_FROM_EMAIL;

  if (!signingSecret || !resendApiKey || !fromEmail) {
    console.error("Tally webhook environment variables are incomplete.");
    return response.status(500).json({ ok: false, error: "Webhook is not configured." });
  }

  const payload = typeof request.body === "string"
    ? JSON.parse(request.body)
    : request.body;

  if (!payload || !isValidTallySignature(
    payload,
    request.headers["tally-signature"],
    signingSecret,
  )) {
    return response.status(401).json({ ok: false, error: "Invalid Tally signature." });
  }

  if (payload.eventType !== "FORM_RESPONSE") {
    return response.status(200).json({ ok: true, ignored: true });
  }

  const fields = Array.isArray(payload.data?.fields) ? payload.data.fields : [];
  const emailField = fields.find((field) =>
    field.type === "INPUT_EMAIL" || normalizeLabel(field.label) === "email"
  );
  const nameField = findField(fields, ["Name", "Full name", "Your name"]);
  const breakoutField = findField(fields, [
    "Which breakout session meets your need?",
    "Breakout session",
    "Breakout session preference",
  ]);

  const attendeeEmail = String(emailField ? getFieldValue(emailField) : "").trim();
  const attendeeName = String(nameField ? getFieldValue(nameField) : "").trim();
  const breakoutSession = String(breakoutField ? getFieldValue(breakoutField) : "").trim();

  if (!attendeeEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(attendeeEmail)) {
    console.error("Tally submission did not contain a valid email field.", {
      formId: payload.data?.formId,
      fieldLabels: fields.map((field) => field.label),
    });
    return response.status(400).json({ ok: false, error: "A valid attendee email was not found." });
  }

  const safeName = escapeHtml(attendeeName || "there");
  const safeBreakout = escapeHtml(breakoutSession || "Your selected breakout session");
  const emailPayload = {
    from: fromEmail,
    to: [attendeeEmail],
    subject: "Your Rise Up 2027 registration is confirmed",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#21145f;line-height:1.65">
        <h1 style="color:#180C62;margin-bottom:12px">You're registered, ${safeName}!</h1>
        <p>Thank you for registering for <strong>Rise Up 2027</strong>.</p>
        <p><strong>Saturday, 23 January 2027</strong><br>9:45am<br>Church Auditorium</p>
        <p>Your selected breakout session: <strong>${safeBreakout}</strong>.</p>
        <p>We look forward to seeing you.</p>
        <p>Rise Up 2027<br>RCCG Region 53 HQ Youth and Young Adults</p>
      </div>
    `,
  };

  try {
    const emailResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
        // Tally retries failed webhook deliveries; this prevents duplicate confirmation emails.
        "Idempotency-Key": `rise-up-registration/${payload.eventId || payload.data?.submissionId}`,
      },
      body: JSON.stringify(emailPayload),
    });

    if (!emailResponse.ok) {
      const errorBody = await emailResponse.text();
      console.error("Resend rejected the confirmation email:", emailResponse.status, errorBody);
      return response.status(502).json({ ok: false, error: "Confirmation email could not be sent." });
    }

    return response.status(200).json({ ok: true });
  } catch (error) {
    console.error("Could not send Rise Up confirmation email:", error);
    return response.status(502).json({ ok: false, error: "Confirmation email could not be sent." });
  }
}
