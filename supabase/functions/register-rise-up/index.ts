const allowedOrigins = new Set([
  "https://riseup2027.vercel.app",
  "http://localhost:4321",
  "http://127.0.0.1:4321",
]);

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && allowedOrigins.has(origin)
    ? origin
    : "https://riseup2027.vercel.app";

  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

function jsonResponse(body: Record<string, unknown>, status: number, headers: HeadersInit) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, "Content-Type": "application/json" },
  });
}

function escapeHtml(value: string) {
  const entities: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return value.replace(/[&<>"']/g, (character) => entities[character] ?? character);
}

Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = corsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new Response("ok", { headers });
  }

  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed." }, 405, headers);
  }

  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse({ ok: false, error: "Origin not allowed." }, 403, headers);
  }

  try {
    const payload = await request.json();

    // Honeypot: silently accept automated submissions without storing them.
    if (typeof payload.website === "string" && payload.website.trim()) {
      return jsonResponse({ ok: true }, 200, headers);
    }

    const name = String(payload.name ?? "").trim();
    const gender = String(payload.gender ?? "").trim();
    const whatsapp = String(payload.whatsapp ?? "").trim();
    const email = String(payload.email ?? "").trim().toLowerCase();
    const occupation = String(payload.occupation ?? "").trim();
    const describesYou = String(payload["describes-you"] ?? "").trim();
    const describesYouOther = String(payload["describes-you-other"] ?? "").trim();
    const breakoutSession = String(payload["breakout-session"] ?? "").trim();
    const question = String(payload.question ?? "").trim();

    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    const validGender = ["Female", "Male"].includes(gender);
    const validDescription = ["Career person", "Entrepreneur", "Student", "Other"].includes(describesYou);
    const validBreakout = [
      "Financial Management",
      "CV Review",
      "Business Plan",
      "LinkedIn Optimization",
    ].includes(breakoutSession);

    if (
      name.length < 2 || name.length > 120 ||
      !validGender ||
      whatsapp.length < 7 || whatsapp.length > 30 ||
      !validEmail || email.length > 254 ||
      occupation.length < 1 || occupation.length > 120 ||
      !validDescription ||
      (describesYou === "Other" && !describesYouOther) ||
      describesYouOther.length > 120 ||
      !validBreakout ||
      question.length > 2000
    ) {
      return jsonResponse({ ok: false, error: "Please check your details and try again." }, 400, headers);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ??
      (() => {
        try {
          return JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
        } catch {
          return undefined;
        }
      })();

    if (!supabaseUrl || !serviceRoleKey) {
      console.error("Supabase server configuration is missing.");
      return jsonResponse({ ok: false, error: "Registration service is not configured." }, 500, headers);
    }

    // Persist the registration before attempting email delivery.
    const databaseResponse = await fetch(
      `${supabaseUrl}/rest/v1/rise_up_registrations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": serviceRoleKey,
          "Authorization": `Bearer ${serviceRoleKey}`,
          "Prefer": "return=representation",
        },
        body: JSON.stringify({
          name,
          gender,
          whatsapp,
          email,
          occupation,
          describes_you: describesYou,
          describes_you_other: describesYouOther,
          breakout_session: breakoutSession,
          question,
        }),
      },
    );

    if (!databaseResponse.ok) {
      const databaseError = await databaseResponse.text();
      console.error("Registration insert failed:", databaseResponse.status, databaseError);
      return jsonResponse({ ok: false, error: "We could not save your registration. Please try again." }, 502, headers);
    }

    const savedRows = await databaseResponse.json();
    const registrationId = savedRows?.[0]?.id ?? null;

    // Email is best-effort: a mail-provider issue must not lose a saved registration.
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    const organiserEmail = Deno.env.get("ORGANISER_EMAIL");
    let emailSent = false;

    if (resendApiKey && fromEmail) {
      try {
      const safeName = escapeHtml(name);
      const safeTopic = escapeHtml(breakoutSession);
      const attendeeEmail = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: "Your Rise Up 2027 registration is confirmed",
          html: `
            <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#21145f;line-height:1.6">
              <h1 style="color:#180C62">You're registered, ${safeName}!</h1>
              <p>Thank you for registering for <strong>Rise Up 2027</strong>.</p>
              <p><strong>Saturday, 23 January 2027</strong><br>9:45am<br>Church Auditorium</p>
              <p>Your selected breakout session: <strong>${safeTopic}</strong>.</p>
              <p>We look forward to seeing you.</p>
              <p>Rise Up 2027<br>RCCG Region 53 HQ Youth and Young Adults</p>
            </div>
          `,
        }),
      });

      if (attendeeEmail.ok) {
        emailSent = true;
      } else {
        console.error("Attendee confirmation email failed:", attendeeEmail.status, await attendeeEmail.text());
      }

      if (organiserEmail) {
        const safeEmail = escapeHtml(email);
        const safePhone = escapeHtml(whatsapp);
        const safeOccupation = escapeHtml(occupation);
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "Authorization": `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [organiserEmail],
            subject: `New Rise Up 2027 registration: ${name}`,
            html: `
              <h2>New Rise Up 2027 registration</h2>
              <p><strong>Name:</strong> ${safeName}</p>
              <p><strong>Email:</strong> ${safeEmail}</p>
              <p><strong>WhatsApp:</strong> ${safePhone}</p>
              <p><strong>Gender:</strong> ${escapeHtml(gender)}</p>
              <p><strong>Occupation:</strong> ${safeOccupation}</p>
              <p><strong>Profile:</strong> ${escapeHtml(describesYou)}</p>
              <p><strong>Breakout:</strong> ${safeTopic}</p>
              <p><strong>Question:</strong> ${escapeHtml(question || "None")}</p>
              <p><strong>Registration ID:</strong> ${escapeHtml(String(registrationId ?? ""))}</p>
            `,
          }),
        });
      }
      } catch (emailError) {
        // Keep the saved registration successful even if the Resend API is unavailable.
        console.error("Registration saved, but email delivery failed:", emailError);
      }
    } else {
      console.warn("Registration saved, but Resend is not configured yet.");
    }

    return jsonResponse({ ok: true, registrationId, emailSent }, 200, headers);
  } catch (error) {
    console.error("Registration function error:", error);
    return jsonResponse({ ok: false, error: "Something went wrong. Please try again." }, 500, headers);
  }
});
