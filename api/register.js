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
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#21145f;line-height:1.65"><h1>You're registered, ${firstName}!</h1><p>Thank you for registering for Rise Up 2027.</p><p><strong>Saturday, 23 January 2027</strong><br>9:45am<br>Church Auditorium</p><p>Your selected breakout session: <strong>${breakout}</strong>.</p><p>We look forward to seeing you.</p><p>Rise Up 2027<br>RCCG Region 53 HQ Youth and Young Adults</p></div>`,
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
