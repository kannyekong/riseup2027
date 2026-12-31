const form = document.forms["rise-up-registration"];
const done = document.getElementById("done");
const formError = document.getElementById("form-error");
const submit = form.querySelector("[type=submit]");
const otherField = document.getElementById("other-field");
const otherInput = otherField.querySelector("input");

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

  const data = new FormData(form);
  submit.disabled = true;
  submit.textContent = "Registering…";
  try {
    const endpoint = import.meta.env.PUBLIC_GOOGLE_APPS_SCRIPT_URL;
    if (!endpoint) {
      throw new Error("Registration endpoint is not configured. Set PUBLIC_GOOGLE_APPS_SCRIPT_URL.");
    }

    const payload = Object.fromEntries(data.entries());
    const response = await fetch(endpoint, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });
    // Apps Script responses in no-cors mode are opaque; successful dispatch is the
    // strongest confirmation available to a static browser form without a proxy.

    document.getElementById("done-name").textContent = `, ${data.get("name").trim().split(/\s+/)[0]}`;
    document.getElementById("done-topic").textContent = data.get("breakout-session");
    form.reset();
    syncOther();
    form.hidden = true;
    done.hidden = false;
    done.focus({ preventScroll: true });
    document.getElementById("register").scrollIntoView();
  } catch (error) {
    console.error(error);
    formError.textContent = "Your registration did not go through. Your answers are still here, so check your connection and try again.";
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
