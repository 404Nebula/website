(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const errorEl = $("setup-error");
  const submitBtn = $("setup-submit");

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function clearError() {
    errorEl.hidden = true;
    errorEl.textContent = "";
  }

  async function postJson(url, body) {
    const res = await fetch(url, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    });
    const data = await res.json().catch(() => ({}));
    return { res, data };
  }

  async function startSetup() {
    clearError();
    $("setup-retry").hidden = true;
    $("setup-loading").hidden = false;
    try {
      const meRes = await fetch("/api/auth/me", { credentials: "same-origin" });
      if (meRes.status === 401) {
        location.replace("/");
        return;
      }
      const me = await meRes.json().catch(() => ({}));
      if (!me.user || !me.user.twoFactorSetupRequired) {
        location.replace("/app");
        return;
      }

      const { res, data } = await postJson("/api/account/2fa/setup");
      if (res.status === 401) {
        location.replace("/");
        return;
      }
      if (!res.ok) {
        showError(data.error || "Could not make the QR code. Please try again.");
        $("setup-retry").hidden = false;
        return;
      }

      $("setup-qr").src = data.qrDataUrl || "";
      $("setup-key").textContent = data.secret || "";
      $("setup-link").href = data.otpauthUri || "#";
      $("setup-code").value = "";
      $("setup-card").hidden = false;
    } catch (err) {
      showError("Could not reach the server. Please try again.");
      $("setup-retry").hidden = false;
    } finally {
      $("setup-loading").hidden = true;
    }
  }

  $("setup-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    clearError();
    const code = $("setup-code").value.trim();
    if (!/^\d{6}$/.test(code)) {
      showError("Enter the 6-digit code from your app.");
      $("setup-code").focus();
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Checking code…";
    try {
      const { res, data } = await postJson("/api/account/2fa/enable", { code });
      if (res.status === 401) {
        location.replace("/");
        return;
      }
      if (!res.ok) {
        showError(data.error || "That code did not work. Check the app and try again.");
        $("setup-code").focus();
        return;
      }
      location.replace("/app");
    } catch (err) {
      showError("Could not reach the server. Please try again.");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "Confirm and continue";
    }
  });

  $("setup-retry").addEventListener("click", startSetup);

  $("setup-logout").addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } catch (err) {
      // Go to the login page anyway; the session cookie will just stay until it expires.
    }
    location.replace("/");
  });

  $("setup-code").addEventListener("input", clearError);

  startSetup();
})();
