import { createSign } from "node:crypto";

// Escape attendee-provided text before including it in an HTML email.
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

// Exchange a signed service-account assertion for a short-lived Google access token.
async function getGoogleAccessToken() {
  const serviceAccount = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || "{}");
  const email = serviceAccount.client_email;
  const privateKey = String(serviceAccount.private_key || "").replace(/\\n/g, "\n");
  if (!email || !privateKey || !serviceAccount.token_uri) {
    throw new Error("Google service account credentials are incomplete.");
  }

  const now = Math.floor(Date.now() / 1000);
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: serviceAccount.token_uri,
    iat: now,
    exp: now + 3600,
  })}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${signer.sign(privateKey, "base64url")}`;

  const tokenResponse = await fetch(serviceAccount.token_uri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const tokenData = await tokenResponse.json();
  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error("Google did not issue an access token.");
  }
  return tokenData.access_token;
}

// Validate the form payload before writing any registration data.
function validateRegistration(data) {
  const required = ["name", "gender", "whatsapp", "email", "occupation", "describes-you", "breakout-session"];
  for (const key of required) {
    if (!String(data[key] ?? "").trim()) return `Please provide ${key.replaceAll("-", " ")}.`;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(data.email).trim())) {
    return "Please provide a valid email address.";
  }
  if (!["Female", "Male"].includes(data.gender)) return "Please select a valid gender.";
  if (!["Career person", "Entrepreneur", "Student", "Other"].includes(data["describes-you"])) {
    return "Please select a valid profile category.";
  }
  if (data["describes-you"] === "Other" && !String(data["describes-you-other"] ?? "").trim()) {
    return "Please specify your profile category.";
  }
  if (!["Financial Management", "CV Review", "Business Plan", "LinkedIn Optimization"].includes(data["breakout-session"])) {
    return "Please select a valid breakout session.";
  }
  if (!/^[+]?[0-9 ()-]{7,20}$/.test(String(data.whatsapp).trim())) {
    return "Please provide a valid WhatsApp number, including your country code.";
  }
  return null;
}

// Append one attendee row to the configured Google Sheet.
async function saveRegistration(data) {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  const sheetTab = process.env.GOOGLE_SHEET_TAB || "Registrations";
  if (!spreadsheetId) throw new Error("GOOGLE_SHEET_ID is not configured.");

  const accessToken = await getGoogleAccessToken();
  // Quote the worksheet name because the configured tab contains spaces and punctuation.
  const quotedTab = "'" + sheetTab.replace(/'/g, "''") + "'";
  // Keep the first two legacy Tally columns blank; write registration data from column C onward.
  const range = `${quotedTab}!A:K`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
  const values = [[
    "",
    "",
    new Date().toISOString(),
    String(data.name).trim(),
    data.gender,
    String(data.whatsapp).trim(),
    String(data.email).trim().toLowerCase(),
    String(data.occupation).trim(),
    data["describes-you"] === "Other"
      ? `Other: ${String(data["describes-you-other"] ?? "").trim()}`
      : data["describes-you"],
    data["breakout-session"],
    String(data.question ?? "").trim(),
  ]];

  const sheetResponse = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values }),
  });
  const result = await sheetResponse.json();
  if (!sheetResponse.ok) {
    console.error("Google Sheets append failed:", result);
    throw new Error("We couldn't save your registration. Please try again.");
  }
}

// Send a confirmation email when Resend is configured. Email failure must not undo a saved registration.
async function sendConfirmation(data) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "Rise Up 2027 <onboarding@resend.dev>";
  if (!apiKey) return false;

  const firstName = escapeHtml(String(data.name).trim().split(/\s+/)[0]);
  const breakout = escapeHtml(data["breakout-session"]);
  const emailResponse = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [String(data.email).trim()],
      subject: "Your Rise Up 2027 registration",
      html: `<div style="margin:0;padding:32px 12px;background:#f3f1f8;font-family:Arial,Helvetica,sans-serif;color:#211b3b;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:18px;overflow:hidden;">
          <tr><td style="padding:26px 30px 20px;text-align:center;border-bottom:1px solid #eeeaf4;">
            <img src="https://riseup2027.vercel.app/logo.svg" alt="RCCG Region 53 HQ Youth and Young Adults — Vibrant Youth" width="360" style="display:block;width:100%;max-width:360px;height:auto;margin:0 auto;border:0;">
          </td></tr>
          <tr><td style="padding:34px;background:#21145f;color:#ffffff;">
            <p style="margin:0 0 10px;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#f5c7d0;font-weight:bold;">Registration confirmed</p>
            <h1 style="margin:0;font-size:30px;line-height:1.2;color:#ffffff;">You're on the list, ${firstName}!</h1>
            <p style="margin:14px 0 0;font-size:16px;line-height:1.6;color:#f3efff;">Get ready to rise beyond potential and step into influence.</p>
          </td></tr>
          <tr><td style="padding:28px 34px 8px;">
            <p style="margin:0 0 20px;font-size:16px;line-height:1.65;color:#4b465c;">Thank you for registering for <strong style="color:#21145f;">Rise Up 2027</strong>. We're looking forward to welcoming you.</p>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background:#f7f5fb;border:1px solid #e9e4f2;border-radius:12px;"><tr><td style="padding:20px 22px;">
              <p style="margin:0 0 14px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#766d8d;font-weight:bold;">Event details</p>
              <p style="margin:0 0 12px;font-size:16px;line-height:1.5;color:#21145f;"><strong>Saturday, 23 January 2027</strong><br><span style="color:#514b65;">9:45am</span></p>
              <p style="margin:0;font-size:15px;line-height:1.5;color:#514b65;"><strong style="color:#21145f;">Venue</strong><br>Church Auditorium</p>
            </td></tr></table>
          </td></tr>
          <tr><td style="padding:22px 34px 30px;">
            <p style="margin:0 0 8px;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#766d8d;font-weight:bold;">Your breakout session</p>
            <p style="margin:0;padding:14px 16px;border-left:4px solid #d7193f;background:#fff7f8;font-size:16px;font-weight:bold;color:#21145f;">${breakout}</p>
            <p style="margin:24px 0 0;font-size:15px;line-height:1.65;color:#514b65;">Come expectant. Come ready to learn, connect and take action.</p>
            <p style="margin:20px 0 0;font-size:15px;line-height:1.6;color:#21145f;font-weight:bold;">See you there!<br><span style="font-weight:normal;color:#514b65;">Rise Up 2027 Team</span></p>
          </td></tr>
          <tr><td style="padding:18px 30px;background:#171044;text-align:center;"><p style="margin:0;font-size:12px;line-height:1.6;color:#d9d3eb;">RCCG Region 53 HQ Youth and Young Adults<br><strong style="color:#ffffff;letter-spacing:1px;">VIBRANT YOUTH</strong></p></td></tr>
        </table></div>`,
    }),
  });
  if (!emailResponse.ok) {
    console.error("Resend confirmation failed:", emailResponse.status, await emailResponse.text());
    return false;
  }
  return true;
}

export default async function handler(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ ok: false, error: "Method not allowed." });
  }

  try {
    const data = typeof request.body === "string" ? JSON.parse(request.body) : request.body;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return response.status(400).json({ ok: false, error: "Invalid registration data." });
    }
    if (String(data.website ?? "").trim()) {
      return response.status(200).json({ ok: true });
    }

    const validationError = validateRegistration(data);
    if (validationError) return response.status(400).json({ ok: false, error: validationError });

    await saveRegistration(data);
    let emailSent = false;
    try {
      emailSent = await sendConfirmation(data);
    } catch (emailError) {
      console.error("Rise Up confirmation email failed:", emailError);
    }

    return response.status(200).json({ ok: true, emailSent });
  } catch (error) {
    console.error("Rise Up registration failed:", error);
    return response.status(500).json({
      ok: false,
      error: "We couldn't complete your registration. Please try again.",
    });
  }
}
