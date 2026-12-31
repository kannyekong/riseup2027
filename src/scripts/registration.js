const form = document.forms["rise-up-registration"];
const done = document.getElementById("done");
const formError = document.getElementById("form-error");
const submit = form.querySelector("[type=submit]");
const otherField = document.getElementById("other-field");
const otherInput = otherField.querySelector("input");

// Public Supabase settings are injected by Astro at build time.
const supabaseUrl = import.meta.env.PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const supabaseAnonKey = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;

// We show our own messages; without JavaScript the browser's built-in checks still apply.
form.noValidate = true;

function syncOther() {
  const isOther = form.elements["describes-you"].value === "Other";
  otherField.hidden = !isOther;
  otherInput.disabled = !isOther;
  otherInput.required = isOther;
}
syncOther();

// Tapping a breakout topic fills it in on the form.
document.querySelectorAll("[data-topic]").forEach((link) => {
  link.addEventListener("click", () => {
    form.elements["breakout-session"].value = link.dataset.topic;
    clearError(form.elements["breakout-session"][0].closest(".field"));
  });
});

function clearError(field) {
  field.classList.remove("has-error");
  field.querySelector(".error")?.remove();
  field.querySelectorAll("[aria-invalid]").forEach((input) => {
    input.removeAttribute("aria-invalid");
    const ids = (input.getAttribute("aria-describedby") || "").split(" ").filter((id) => id && !id.endsWith("-error"));
    if (ids.length) input.setAttribute("aria-describedby", ids.join(" "));
    else input.removeAttribute("aria-describedby");
  });
}

function check(input) {
  const field = input.closest(".field");
  clearError(field);
  if (!input.disabled && input.required && input.type !== "radio") input.value = input.value.trim();
  if (input.checkValidity()) return true;
  const error = document.createElement("p");
  error.className = "error";
  error.id = `${input.name}-error`;
  error.textContent = input.dataset.error;
  field.append(error);
  field.classList.add("has-error");
  input.setAttribute("aria-invalid", "true");
  input.setAttribute("aria-describedby", `${input.getAttribute("aria-describedby") || ""} ${error.id}`.trim());
  return false;
}

form.addEventListener("input", (event) => {
  if (event.target.name === "describes-you") syncOther();
  const field = event.target.closest(".field");
  if (field?.classList.contains("has-error")) clearError(field);
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  formError.hidden = true;

  const invalid = [...form.querySelectorAll("[data-error]")].filter((input) => !check(input));
  if (invalid.length) {
    invalid[0].focus();
    return;
  }

  if (!supabaseUrl || !supabaseAnonKey) {
    formError.textContent = "Registration is not configured yet. Please try again later.";
    formError.hidden = false;
    return;
  }

  const data = new FormData(form);
  const payload = Object.fromEntries(data.entries());
  submit.disabled = true;
  submit.textContent = "Registering…";

  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/register-rise-up`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": supabaseAnonKey,
        "Authorization": `Bearer ${supabaseAnonKey}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) {
      throw new Error(result.error || "Your registration could not be saved. Please try again.");
    }

    // The success state is shown only after the Edge Function confirms the database insert.
    document.getElementById("done-name").textContent = `, ${data.get("name").trim().split(/\s+/)[0]}`;
    document.getElementById("done-topic").textContent = data.get("breakout-session");
    form.reset();
    syncOther();
    form.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
    document.getElementById("register").scrollIntoView();
  } catch (error) {
    console.error("Rise Up registration failed:", error);
    formError.textContent = error.message || "Your registration did not go through. Your answers are still here, so check your connection and try again.";
    formError.hidden = false;
  } finally {
    submit.disabled = false;
    submit.textContent = "Register";
  }
});

document.getElementById("again").addEventListener("click", () => {
  done.hidden = true;
  form.hidden = false;
  form.elements.name.focus();
});
