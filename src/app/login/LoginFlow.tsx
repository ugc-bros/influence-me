"use client";

import {
  addTransitionType,
  startTransition,
  useEffect,
  useState,
  useSyncExternalStore,
  ViewTransition,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Alert, Badge, OtpInput } from "@/components/ui";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";
import {
  getAmplifyBrowserClient,
  isAmplifyBackendConfigured,
} from "@/lib/amplify-client";
import { useAccount } from "@/lib/use-account";
import { AccountOptions } from "./AccountOptions";
import styles from "./login.module.css";

const RESEND_SECONDS = 60;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_PATTERN = /^\d{6}$/;

function noopSubscribe() {
  return () => {};
}

function readRedirectError(): string | null {
  if (!isAmplifyBackendConfigured()) return null;
  return (
    getAmplifyBrowserClient()?.auth.getRedirectResult?.()?.error?.message ??
    null
  );
}

function AppleIcon() {
  return (
    <svg
      className={styles.providerIcon}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M16.37 12.5c-.02-2.25 1.84-3.33 1.92-3.38-1.05-1.53-2.67-1.74-3.25-1.76-1.38-.14-2.7.81-3.4.81-.7 0-1.78-.79-2.93-.77-1.5.02-2.89.88-3.67 2.22-1.57 2.72-.4 6.74 1.13 8.95.75 1.08 1.64 2.29 2.8 2.25 1.13-.05 1.55-.73 2.91-.73 1.36 0 1.74.73 2.93.7 1.21-.02 1.98-1.1 2.72-2.18.86-1.25 1.21-2.46 1.23-2.53-.03-.01-2.36-.9-2.39-3.58ZM14.14 5.88c.62-.75 1.04-1.8.93-2.84-.9.04-1.98.6-2.62 1.35-.58.66-1.08 1.72-.95 2.74 1 .08 2.02-.5 2.64-1.25Z" />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg
      className={styles.providerIcon}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.18 7.18 0 0 1-10.69-3.77H1.38v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.37 14.33a7.2 7.2 0 0 1 0-4.66v-3.1H1.38a12 12 0 0 0 0 10.86l3.99-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.38 6.57l3.99 3.1A7.16 7.16 0 0 1 12 4.75Z"
      />
    </svg>
  );
}

function readableAuthError(
  message: string | undefined,
  fallback: string,
): string {
  if (!message) return fallback;
  const lower = message.toLowerCase();
  if (lower.includes("not enabled") || lower.includes("not configured")) {
    return "This sign-in method is not enabled on the current backend yet.";
  }
  if (lower.includes("too many") || lower.includes("rate")) {
    return "Too many attempts. Wait a moment and request a new code.";
  }
  if (lower.includes("expired")) {
    return "That code expired. Request a new 6-digit code to continue.";
  }
  if (lower.includes("invalid") && lower.includes("otp")) {
    return "That code does not match. Check the digits and try again (up to 3 attempts).";
  }
  return message;
}

export function LoginFlow({
  returnTo,
  sessionEnded,
  initialError,
}: {
  returnTo: string | null;
  sessionEnded: boolean;
  initialError: string | null;
}) {
  const router = useRouter();
  const account = useAccount();
  const [locale] = useLocale();
  const es = locale === "es";

  const [step, setStep] = useState<"email" | "code">("email");
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activeProvider, setActiveProvider] = useState<
    "google" | "apple" | null
  >(null);
  const [error, setError] = useState<string | null>(initialError);
  const [interacted, setInteracted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  // The local preview has no backend to ask, so it offers Google.
  const [providers, setProviders] = useState<string[]>(() =>
    isAmplifyBackendConfigured() ? [] : ["google"],
  );

  const redirectErrorRaw = useSyncExternalStore(
    noopSubscribe,
    readRedirectError,
    () => null,
  );
  const visibleError =
    error ??
    (!interacted && redirectErrorRaw
      ? readableAuthError(
          redirectErrorRaw,
          "Sign-in could not be completed. Please try again.",
        )
      : null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setInterval(() => {
      setResendIn((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendIn]);

  useEffect(() => {
    let current = true;
    // Only enable the providers this backend has credentials for.
    getAmplifyBrowserClient()
      ?.auth.getMethods()
      .then(
        ({ data }) => {
          if (current) setProviders(data?.social.map(({ id }) => id) ?? []);
        },
        () => {},
      );
    return () => {
      current = false;
    };
  }, []);

  // /app only opens by the type of the account, which this page also knows, or asks for.
  const opensApp = returnTo === "/app" || (justSignedIn && !returnTo);
  const leaving = account.kind === "signed-in" && returnTo !== null && !opensApp;
  useEffect(() => {
    if (leaving && returnTo) router.replace(returnTo);
  }, [leaving, returnTo, router]);

  const signedInEmail =
    account.kind === "signed-in" ? (account.email ?? "member") : null;

  function validateEmail(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return "Enter your email address.";
    if (!EMAIL_PATTERN.test(trimmed)) {
      return "Enter a valid email address.";
    }
    return null;
  }

  async function handleSocial(provider: "google" | "apple") {
    if (busy) return;
    setInteracted(true);
    setError(null);
    setNotice(null);

    const client = getAmplifyBrowserClient();
    if (!client) {
      const label = provider === "google" ? "Google" : "Apple";
      setNotice(
        `Local preview: ${label} activates once Amplify Auth is running locally. You can test the 6-digit email code flow below.`,
      );
      return;
    }

    setBusy(true);
    setActiveProvider(provider);
    try {
      // It comes back here, also with an error, which this page shows.
      const callbackURL = `${window.location.origin}/login?next=${encodeURIComponent(returnTo ?? "/app")}`;
      const res = await client.auth.signIn.social({ provider, callbackURL });
      // The backend translates the message, so only the code is stable.
      if (res.error?.code === "PROVIDER_NOT_FOUND") {
        const label = provider === "google" ? "Google" : "Apple";
        setError(
          es
            ? `El acceso con ${label} no está disponible. Usa tu correo electrónico.`
            : `${label} sign-in is not available. Use your email instead.`,
        );
        return;
      }
      if (res.error) {
        setError(
          readableAuthError(
            res.error.message,
            `Could not start ${provider === "google" ? "Google" : "Apple"} sign-in.`,
          ),
        );
        return;
      }
      if (res.data?.url) {
        window.location.assign(res.data.url);
        return;
      }
      setError("The sign-in provider did not return a redirect URL.");
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
      setActiveProvider(null);
    }
  }

  async function requestCode(targetEmail: string) {
    setInteracted(true);
    setError(null);
    setNotice(null);
    setCodeError(null);

    const client = getAmplifyBrowserClient();
    if (!client) {
      startTransition(() => {
        addTransitionType("step-forward");
        setStep("code");
        setCode("");
        setResendIn(RESEND_SECONDS);
        setNotice(
          "Local preview: Amplify Auth is offline, so no email was sent. Enter any 6 digits to test this step.",
        );
      });
      return;
    }

    setBusy(true);
    try {
      const res = await client.auth.emailOtp.sendVerificationOtp({
        email: targetEmail,
      });
      if (res.error) {
        setError(
          readableAuthError(
            res.error.message,
            "Could not send the code. Please try again.",
          ),
        );
        return;
      }
      startTransition(() => {
        addTransitionType("step-forward");
        setStep("code");
        setCode("");
        setResendIn(RESEND_SECONDS);
      });
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || resendIn > 0) return;

    const trimmed = email.trim();
    const validation = validateEmail(trimmed);
    setEmailError(validation);
    if (validation) return;

    setEmail(trimmed);
    await requestCode(trimmed);
  }

  async function submitCode(otpValue: string) {
    if (busy) return;
    setInteracted(true);
    setError(null);
    setNotice(null);

    if (!CODE_PATTERN.test(otpValue)) {
      setCodeError("Enter all 6 digits.");
      return;
    }
    setCodeError(null);

    const client = getAmplifyBrowserClient();
    if (!client) {
      setCode("");
      router.push(returnTo ?? "/onboarding");
      return;
    }

    setBusy(true);
    try {
      const res = await client.auth.signIn.emailOtp({
        email: email.trim(),
        otp: otpValue,
      });
      if (res.error) {
        setError(
          readableAuthError(
            res.error.message,
            "Could not verify that code. Try again.",
          ),
        );
        return;
      }
      setCode("");
      setJustSignedIn(true);
    } catch {
      setError("Could not reach the sign-in service. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerify(event: React.FormEvent) {
    event.preventDefault();
    await submitCode(code);
  }

  async function handleResend() {
    if (busy || resendIn > 0) return;
    setCode("");
    await requestCode(email.trim());
  }

  function handleChangeEmail() {
    startTransition(() => {
      addTransitionType("step-back");
      setInteracted(true);
      setStep("email");
      setCode("");
      setCodeError(null);
      setError(null);
      setNotice(null);
      setResendIn(0);
    });
  }

  async function handleSignOut() {
    const client = getAmplifyBrowserClient();
    if (!client || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setJustSignedIn(false);
      const { error: signOutError } = await client.auth.signOut();
      if (signOutError) {
        setError("Could not confirm sign-out. Please try again.");
      } else {
        startTransition(() => {
          addTransitionType("step-back");
          setStep("email");
          setEmail("");
          setCode("");
          setNotice("Signed out.");
        });
      }
    } finally {
      setBusy(false);
    }
  }

  const activeViewKey =
    account.kind === "loading" || leaving
      ? "loading"
      : account.kind === "error"
        ? "error"
        : signedInEmail
          ? "account"
          : step;

  return (
    <div className={styles.shell}>
      <header className={styles.topBar}>
        <Link
          href="/"
          transitionTypes={["nav-back"]}
          className={styles.backButton}
        >
          <ArrowLeft size={18} strokeWidth={2.2} aria-hidden="true" />
          <span className={styles.backLabelFull}>
            {es ? "Volver al inicio" : "Back to home"}
          </span>
          <span className={styles.backLabelShort}>
            {es ? "Inicio" : "Home"}
          </span>
        </Link>
        <ViewTransition name="onset-brand" share="brand-morph" default="none">
          <Link
            href="/"
            transitionTypes={["nav-back"]}
            aria-label="Onset home"
            className={styles.brandLink}
          >
            <Image src="/onset.svg" width={36} height={36} alt="" />
            <span>Onset</span>
          </Link>
        </ViewTransition>
        <div style={{ justifySelf: "end" }}>
          <LanguageSwitcher compact />
        </div>
      </header>

      <div className={styles.center}>
        <ViewTransition
          name="auth-card"
          share={{ "setup-back": "card-open", default: "card-morph" }}
          update="card-morph"
          default="none"
        >
          <section className={styles.card} aria-label="Sign in">
            <ViewTransition
              key={activeViewKey}
              enter={{
                "step-forward": "step-forward",
                "step-back": "step-back",
                default: "step-fade",
              }}
              exit={{
                "step-forward": "step-forward",
                "step-back": "step-back",
                default: "step-fade",
              }}
              default="none"
            >
              <div className={styles.stepContent}>
                {account.kind === "loading" || leaving ? (
                  <div className={styles.heading}>
                    <h1>Log in</h1>
                    <p className={styles.subtitle}>Checking your session...</p>
                  </div>
                ) : account.kind === "error" ? (
                  <>
                    <div className={styles.heading}>
                      <h1>Log in</h1>
                      <p className={styles.subtitle}>
                        Session check failed. Reload to try again.
                      </p>
                    </div>
                    <Alert tone="error">
                      Unable to check your current session.
                    </Alert>
                  </>
                ) : signedInEmail ? (
                  <>
                    <div className={styles.heading}>
                      <h1>Your account</h1>
                      <p className={styles.subtitle}>
                        Signed in with Amplify Auth.
                      </p>
                    </div>

                    <div className={styles.accountEmail}>
                      <strong>{signedInEmail}</strong>
                      <Badge tone="success">Active</Badge>
                    </div>

                    {visibleError && <Alert tone="error">{visibleError}</Alert>}

                    <div className={styles.accountActions}>
                      {account.kind === "signed-in" && (
                        <AccountOptions key={account.id} userId={account.id} opensApp={opensApp} />
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleSignOut}
                        className={styles.signOutAction}
                      >
                        {busy ? "Signing out..." : "Sign out"}
                      </button>
                    </div>
                  </>
                ) : step === "email" ? (
                  <>
                    <div className={styles.heading}>
                      <h1>{es ? "Iniciar sesión" : "Log in"}</h1>
                      <p className={styles.subtitle}>
                        {es
                          ? "Sin contraseñas. Las cuentas nuevas se crean automáticamente."
                          : "No passwords. New accounts are created automatically."}
                      </p>
                    </div>

                    {sessionEnded && (
                      <Alert tone="warning">
                        {es
                          ? "Tu sesión terminó. Inicia sesión de nuevo para continuar."
                          : "Your session ended. Sign in again to continue."}
                      </Alert>
                    )}

                    {visibleError && <Alert tone="error">{visibleError}</Alert>}
                    {notice && <Alert tone="info">{notice}</Alert>}

                    <div className={styles.socialStack}>
                      <button
                        type="button"
                        disabled={busy || !providers.includes("apple")}
                        onClick={() => handleSocial("apple")}
                        className={styles.socialButton}
                      >
                        <AppleIcon />
                        <span>
                          {activeProvider === "apple"
                            ? es
                              ? "Conectando..."
                              : "Connecting..."
                            : es
                              ? "Continuar con Apple"
                              : "Continue with Apple"}
                        </span>
                      </button>
                      {providers.includes("google") && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSocial("google")}
                          className={styles.socialButton}
                        >
                          <GoogleIcon />
                          <span>
                            {activeProvider === "google"
                              ? es
                                ? "Conectando..."
                                : "Connecting..."
                              : es
                                ? "Continuar con Google"
                                : "Continue with Google"}
                          </span>
                        </button>
                      )}
                    </div>

                    <p className={styles.orDivider} aria-hidden="true">
                      {es ? "o" : "or"}
                    </p>

                    <form
                      onSubmit={handleEmailSubmit}
                      noValidate
                      className={styles.form}
                    >
                      <div className={styles.field}>
                        <label htmlFor="login-email">
                          {es ? "Correo electrónico" : "Email Address"}
                        </label>
                        <input
                          id="login-email"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          placeholder={
                            es ? "tu@empresa.com" : "you@company.com"
                          }
                          value={email}
                          disabled={busy}
                          aria-invalid={emailError ? true : undefined}
                          aria-describedby={
                            emailError ? "login-email-error" : undefined
                          }
                          onChange={(event) => {
                            setEmail(event.target.value);
                            if (emailError) setEmailError(null);
                          }}
                        />
                        {emailError && (
                          <p
                            id="login-email-error"
                            role="alert"
                            className={styles.fieldError}
                          >
                            {emailError}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={busy || resendIn > 0}
                        className={styles.submitButton}
                      >
                        {busy && !activeProvider
                          ? es
                            ? "Enviando código..."
                            : "Sending code..."
                          : resendIn > 0
                            ? es
                              ? `Espera ${resendIn}s`
                              : `Wait ${resendIn}s`
                            : es
                              ? "Iniciar sesión"
                              : "Log In"}
                      </button>
                    </form>

                    <p className={styles.legalNote}>
                      {es
                        ? "Al iniciar sesión, aceptas los "
                        : "By logging in, you agree to Onset’s "}
                      <Link href="/terms" transitionTypes={["nav-forward"]}>
                        {es ? "Términos y Condiciones" : "Terms & Conditions"}
                      </Link>
                      .
                    </p>
                  </>
                ) : (
                  <>
                    <div className={styles.heading}>
                      <h1>
                        {es ? "Ingresa tu código" : "Enter your code"}
                      </h1>
                      <p className={styles.subtitle}>
                        {es
                          ? "Enviamos un código de 6 dígitos a "
                          : "Sent a 6-digit code to "}
                        <strong>{email}</strong>.{" "}
                        <button
                          type="button"
                          onClick={handleChangeEmail}
                          className={styles.inlineLink}
                        >
                          {es ? "Cambiar" : "Change"}
                        </button>
                      </p>
                    </div>

                    {visibleError && <Alert tone="error">{visibleError}</Alert>}
                    {notice && <Alert tone="info">{notice}</Alert>}

                    <form
                      onSubmit={handleVerify}
                      noValidate
                      className={styles.form}
                    >
                      <OtpInput
                        id="login-otp"
                        label="6-digit code"
                        hideLabel
                        value={code}
                        disabled={busy}
                        error={codeError}
                        autoFocus
                        onChange={(next) => {
                          setCode(next);
                          if (codeError) setCodeError(null);
                        }}
                        onComplete={(filled) => {
                          void submitCode(filled);
                        }}
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className={styles.submitButton}
                      >
                        {busy ? "Verifying..." : "Verify & Log In"}
                      </button>
                    </form>

                    <div className={styles.codeMeta}>
                      <span>Expires in 10 min · 3 attempts</span>
                      {resendIn > 0 ? (
                        <span className={styles.countdown} aria-live="polite">
                          Resend in {resendIn}s
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleResend}
                          className={styles.inlineLink}
                        >
                          Resend code
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            </ViewTransition>
          </section>
        </ViewTransition>
      </div>

      <footer className={styles.footer}>
        <p>© 2026 Onset</p>
        <nav className={styles.footerLinks} aria-label="Footer links">
          <Link href="/onboarding" transitionTypes={["nav-forward"]}>
            Preview app
          </Link>
          <Link href="/demo/brand" transitionTypes={["nav-forward"]}>
            Try as brand
          </Link>
          <Link href="/demo/creator" transitionTypes={["nav-forward"]}>
            Try as creator
          </Link>
        </nav>
      </footer>
    </div>
  );
}
