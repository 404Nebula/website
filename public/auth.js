(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // ---------- theme ----------
  function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }
  function applyTheme(theme) {
    const next = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("theme", next);
    } catch (e) {}
  }
  const themeToggle = $("theme-toggle");
  if (themeToggle) {
    themeToggle.addEventListener("click", () => applyTheme(currentTheme() === "dark" ? "light" : "dark"));
  }

  // If the user already has a session, go straight to the app.
  fetch("/api/auth/me", { credentials: "same-origin" })
    .then((res) => {
      if (res.ok) location.replace("/app");
    })
    .catch(() => {});

  // ---------- tabs ----------
  const tabLogin = $("tab-login");
  const tabRegister = $("tab-register");
  const loginForm = $("login-form");
  const registerForm = $("register-form");

  function showTab(which) {
    const isLogin = which === "login";
    tabLogin.classList.toggle("active", isLogin);
    tabRegister.classList.toggle("active", !isLogin);
    tabLogin.setAttribute("aria-selected", String(isLogin));
    tabRegister.setAttribute("aria-selected", String(!isLogin));
    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;
    hideError($("login-error"));
    hideError($("register-error"));
  }
  tabLogin.addEventListener("click", () => showTab("login"));
  tabRegister.addEventListener("click", () => showTab("register"));

  // ---------- helpers ----------
  function showError(el, message, fieldEl) {
    el.textContent = message;
    el.hidden = false;
    document.querySelectorAll(".field input.invalid").forEach((i) => i.classList.remove("invalid"));
    if (fieldEl) {
      fieldEl.classList.add("invalid");
      fieldEl.focus();
    }
  }
  function hideError(el) {
    el.hidden = true;
    el.textContent = "";
    document.querySelectorAll(".field input.invalid").forEach((i) => i.classList.remove("invalid"));
  }

  const fieldByInputId = (id) => $(id) && $(id).closest(".field");

  async function postJson(url, body) {
    const res = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  // ---------- login ----------
  const loginError = $("login-error");
  const loginCodeField = $("login-code-field");
  const loginCode = $("login-code");
  const loginSubmit = $("login-submit");

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError(loginError);

    const username = $("login-username").value.trim();
    const password = $("login-password").value;
    if (!username) return showError(loginError, "Enter your username.", $("login-username"));
    if (!password) return showError(loginError, "Enter your password.", $("login-password"));

    const body = { username, password };
    if (!loginCodeField.hidden && loginCode.value.trim()) body.code = loginCode.value.trim();

    loginSubmit.disabled = true;
    loginSubmit.textContent = "Logging in…";
    try {
      const { res, data } = await postJson("/api/auth/login", body);
      if (res.ok) {
        location.replace("/app");
        return;
      }
      if (data.twoFactorRequired) {
        loginCodeField.hidden = false;
        loginCode.focus();
      }
      showError(loginError, data.error || "Could not log in. Please try again.");
    } catch (err) {
      showError(loginError, "Could not reach the server. Please try again.");
    } finally {
      loginSubmit.disabled = false;
      loginSubmit.textContent = "Log in";
    }
  });

  // ---------- register ----------
  const registerError = $("register-error");
  const registerSubmit = $("register-submit");

  registerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideError(registerError);

    const username = $("reg-username").value.trim();
    const firstName = $("reg-first").value.trim();
    const lastName = $("reg-last").value.trim();
    const password = $("reg-password").value;

    if (!username) return showError(registerError, "Enter a username.", $("reg-username"));
    if (!firstName) return showError(registerError, "Enter your first name.", $("reg-first"));
    if (!lastName) return showError(registerError, "Enter your last name.", $("reg-last"));
    if (password.length < 8) {
      return showError(registerError, "Use a password with at least 8 characters.", $("reg-password"));
    }

    registerSubmit.disabled = true;
    registerSubmit.textContent = "Creating account…";
    try {
      const { res, data } = await postJson("/api/auth/register", { username, firstName, lastName, password });
      if (res.ok) {
        location.replace("/app");
        return;
      }
      const fieldMap = {
        username: "reg-username",
        firstName: "reg-first",
        lastName: "reg-last",
        password: "reg-password"
      };
      const fieldEl = data.field ? $(fieldMap[data.field]) : null;
      showError(registerError, data.error || "Could not create the account. Please try again.", fieldEl);
    } catch (err) {
      showError(registerError, "Could not reach the server. Please try again.");
    } finally {
      registerSubmit.disabled = false;
      registerSubmit.textContent = "Create account";
    }
  });

  // Clear the red border when the user types again.
  document.querySelectorAll(".auth-form input").forEach((input) => {
    input.addEventListener("input", () => input.classList.remove("invalid"));
  });
})();
