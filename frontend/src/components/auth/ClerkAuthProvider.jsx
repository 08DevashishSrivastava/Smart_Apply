import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClerkProvider } from "@clerk/react";
import { dark } from "@clerk/ui/themes";

const appearance = {
  theme: dark,
  captcha: { theme: "dark" },
  variables: {
    colorPrimary: "#3B82F6",
    colorPrimaryForeground: "#FFFFFF",
    colorBackground: "#111317",
    colorForeground: "#F3F5F7",
    colorInput: "#090A0C",
    colorInputForeground: "#F3F5F7",
    colorBorder: "#222631",
    fontFamily: "IBM Plex Sans, sans-serif",
    borderRadius: "0.5rem",
  },
};

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;

export default function ClerkAuthProvider({ children }) {
  const navigate = useNavigate();
  const [config, setConfig] = useState(null);
  const [status, setStatus] = useState("loading");
  const [retryKey, setRetryKey] = useState(0);

  const loadConfig = useCallback(() => {
    setStatus("loading");
    setRetryKey((k) => k + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const res = await fetch(`${BACKEND_URL}/api/clerk/config`);
        if (res.ok) {
          const cfg = await res.json();
          if (cancelled) return;
          if (cfg.enabled && cfg.publishable_key) {
            setConfig(cfg);
            setStatus("ready");
            return;
          }
          setStatus("disabled");
          return;
        }
      } catch {}
      if (cancelled) return;
      if (attempt >= 5) {
        setStatus("unavailable");
        return;
      }
      setTimeout(() => load(attempt + 1), 1000);
    };
    load();
    return () => { cancelled = true; };
  }, [retryKey]);

  if (status === "disabled") {
    return (
      <div style={{ padding: 24, maxWidth: 520, margin: "40px auto", color: "#F3F5F7" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Authentication is not configured</h2>
        <p style={{ color: "#9CA3AF", fontSize: 14 }}>
          Set <code>CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code> in <code>backend/.env</code>, then restart the backend and refresh.
        </p>
      </div>
    );
  }

  if (status === "unavailable") {
    return (
      <div style={{ padding: 24, maxWidth: 520, margin: "40px auto", color: "#F3F5F7" }}>
        <h2 style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>Cannot reach SmartApply backend</h2>
        <p style={{ color: "#9CA3AF", fontSize: 14, marginBottom: 16 }}>
          Make sure the FastAPI server is running at <code>{BACKEND_URL}</code> and try again.
        </p>
        <button
          onClick={loadConfig}
          style={{ padding: "8px 14px", borderRadius: 6, background: "#3B82F6", color: "#fff", border: 0, cursor: "pointer", fontSize: 14 }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (status !== "ready" || !config) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "#9CA3AF", fontSize: 13 }}>
        Connecting to SmartApply…
      </div>
    );
  }

  return (
    <ClerkProvider
      publishableKey={config.publishable_key}
      proxyUrl={config.proxy_url || undefined}
      appearance={appearance}
      routerPush={(to) => navigate(to)}
      routerReplace={(to) => navigate(to, { replace: true })}
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      afterSignOutUrl="/"
    >
      {children}
    </ClerkProvider>
  );
}
