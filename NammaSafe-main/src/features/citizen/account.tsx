import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, CircleHelp, Fingerprint, Settings2, Users } from "lucide-react";
import { BrandMark, languageLabel, DemoNotice } from "@/components/layout/citizen-frame";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/app-context";
import { ApiConnectionError, useMockApi } from "@/services/api";
import type { LanguageCode } from "@/types";
import { emergencyHelplines } from "@/lib/safety-constants";
import { DeleteAccount } from "./delete-account";
import { ErrorNotice, Field, LinkCard, Screen } from "./shared";

export function Onboarding() {
  const { language, setLanguage } = useApp();
  return (
    <main className="ns-onboarding">
      <img
        className="ns-onboarding-photo"
        src="/media/bengaluru-at-night.jpg"
        alt=""
        fetchPriority="high"
      />
      <header className="ns-glass ns-onboarding-top">
        <Link to="/" className="ns-brand">
          <BrandMark />
          <span>NammaSafe</span>
        </Link>
        <select
          aria-label="Navigation language"
          value={language}
          onChange={(event) => setLanguage(event.target.value as LanguageCode)}
        >
          {(["en", "kn", "hi"] as const).map((code) => (
            <option key={code} value={code}>
              {languageLabel(code)}
            </option>
          ))}
        </select>
      </header>
      <section className="ns-onboarding-copy">
        <h1>Your city. Your peace of mind.</h1>
        <p>Report an incident, keep evidence, and reach the people you trust.</p>
        <div className="ns-onboarding-actions">
          <Button asChild>
            <Link to={useMockApi ? "/home" : "/register"}>
              {useMockApi ? "Explore demo" : "Create account"} <ArrowRight size={16} />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/login">Sign in</Link>
          </Button>
        </div>
        <div className="ns-onboarding-footer ns-disclosure">
          <Link to="/help">Emergency helplines</Link>
          <span>In-app SOS delivery is simulated.</span>
        </div>
        <a
          className="ns-disclosure underline"
          href="https://commons.wikimedia.org/wiki/File:Bangalore_Skyline_(UB_City)_(8082053923).jpg"
          target="_blank"
          rel="noreferrer"
        >
          Bengaluru photo by Ashwin Kumar · CC BY-SA 2.0
        </a>
      </section>
    </main>
  );
}

type AuthMode = "login" | "register" | "forgot" | "admin";

export function Auth({ mode }: { mode: AuthMode }) {
  const { signIn, register, accountAction } = useApp();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState<Error>();
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const title = {
    login: "Sign in",
    register: "Create account",
    forgot: reset ? "Set a new password" : "Reset password",
    admin: "Reviewer sign in",
  }[mode];

  return (
    <main
      className={
        mode === "admin"
          ? "mx-auto grid min-h-svh max-w-md content-center gap-5 p-5"
          : "ns-auth-shell"
      }
    >
      <Link to="/" className="ns-brand">
        <BrandMark /> NammaSafe
      </Link>
      <form
        className="ns-panel ns-form"
        aria-busy={busy}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!hydrated || submitting.current) return;
          submitting.current = true;
          setBusy(true);
          setError(undefined);
          setMessage("");
          try {
            if (mode === "login" || mode === "admin") {
              const user = await signIn(email, password);
              if (mode === "admin" && user.role === "citizen")
                throw new Error("This account does not have reviewer access.");
              await navigate({ to: mode === "admin" ? "/admin" : "/home" });
            } else if (mode === "register") {
              const result = await register(name, email, password);
              setMessage(result);
            } else {
              const action = reset ? "reset-password" : "forgot-password";
              setMessage(await accountAction(action, { email, code, password }));
            }
          } catch (cause) {
            setError(cause instanceof Error ? cause : new Error("The request failed."));
          } finally {
            submitting.current = false;
            setBusy(false);
          }
        }}
      >
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {useMockApi && <DemoNotice>Demo mode · use synthetic details</DemoNotice>}
        <fieldset disabled={!hydrated || busy} className="grid gap-4">
          {mode === "register" && (
            <Field label="Name">
              <Input
                autoComplete="name"
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
          )}
          <Field label="Email">
            <Input
              autoComplete="email"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          {reset && (
            <Field label="Password reset code">
              <Input
                autoComplete="one-time-code"
                required
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </Field>
          )}
          {(mode !== "forgot" || reset) && (
            <Field label={reset ? "New password" : "Password"}>
              <Input
                type="password"
                required
                minLength={mode === "register" || reset ? 10 : 1}
                maxLength={128}
                autoComplete={mode === "register" || reset ? "new-password" : "current-password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
          )}
          <ErrorNotice message={error?.message ?? ""} />
          {message && (
            <p role="status" className="text-sm text-primary">
              {message}
            </p>
          )}
          <Button type="submit" disabled={!hydrated || busy}>
            {busy ? "Working…" : error instanceof ApiConnectionError ? "Try again" : title}
          </Button>
        </fieldset>
        <div className="flex flex-wrap gap-3 text-sm font-semibold text-primary">
          {mode !== "login" && <Link to="/login">Citizen sign in</Link>}
          {mode === "login" && (
            <>
              <Link to="/register">Create account</Link>
              <Link to="/forgot-password">Forgot password</Link>
            </>
          )}
          {mode === "forgot" && !reset && (
            <button type="button" onClick={() => setReset(true)}>
              I have a reset code
            </button>
          )}
        </div>
      </form>
      <Link to="/help" className="text-sm font-semibold text-primary">
        Emergency helplines
      </Link>
    </main>
  );
}

export function Profile() {
  const { user, signOut, updateProfile } = useApp();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  useEffect(() => {
    setName(user.name);
    setPhone(user.phone);
  }, [user.id, user.name, user.phone]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const navigate = useNavigate();
  return (
    <Screen active="profile" title="My profile">
      <section className="ns-panel ns-profile-identity">
        <span className="ns-network-avatar" aria-hidden="true">
          {user.name.trim().slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h2>{user.name}</h2>
          <p className="ns-disclosure wrap-break-word">{user.email}</p>
        </div>
      </section>
      <form
        className="ns-panel ns-form mt-3 max-w-lg"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          setMessage("");
          try {
            await updateProfile(name, phone);
            setMessage("Profile saved.");
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not save.");
          }
        }}
      >
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <Field label="Name">
          <Input
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="Phone">
          <Input
            type="tel"
            maxLength={24}
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
        </Field>
        <ErrorNotice message={error} />
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        <Button className="w-fit">Save profile</Button>
      </form>
      <div className="my-4 grid gap-2 sm:grid-cols-2 lg:max-w-3xl">
        <LinkCard
          to="/contacts"
          icon={Users}
          title="Trusted contacts"
          detail="Manage emergency contacts"
        />
        <LinkCard
          to="/evidence"
          icon={Fingerprint}
          title="Evidence Vault"
          detail="Review your attachments"
        />
        <LinkCard to="/settings" icon={Settings2} title="Settings" detail="Language and privacy" />
        <LinkCard to="/help" icon={CircleHelp} title="Help" detail="Helplines and app guidance" />
      </div>
      <Button
        variant="outline"
        onClick={async () => {
          try {
            await signOut();
            await navigate({ to: "/login" });
          } catch (cause) {
            setError(cause instanceof Error ? cause.message : "Could not sign out.");
          }
        }}
      >
        Sign out
      </Button>
    </Screen>
  );
}

export function Settings() {
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    privatePreviews,
    setPrivatePreviews,
    preferenceError,
  } = useApp();
  return (
    <Screen active="profile" title="Settings">
      <div className="ns-panel ns-form max-w-lg">
        <h2 className="font-semibold">Appearance and language</h2>
        <Field label="Appearance">
          <select
            className="ns-select"
            value={theme}
            onChange={(event) => setTheme(event.target.value === "dark" ? "dark" : "light")}
          >
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </select>
        </Field>
        <Field label="Navigation language">
          <select
            className="ns-select"
            value={language}
            onChange={(event) => setLanguage(event.target.value as LanguageCode)}
          >
            {(["en", "kn", "hi"] as const).map((code) => (
              <option key={code} value={code}>
                {languageLabel(code)}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={privatePreviews}
            onChange={(event) => setPrivatePreviews(event.target.checked)}
          />{" "}
          Hide sensitive notification previews
        </label>
        <p className="text-sm text-muted-foreground">
          Manage microphone and location permissions in your browser or device settings.
        </p>
        <Link to="/contacts" className="flex items-center gap-2 text-sm font-semibold text-primary">
          Emergency contacts <ChevronRight size={16} />
        </Link>
        <ErrorNotice message={preferenceError} />
      </div>
      <DeleteAccount />
    </Screen>
  );
}

export function Help() {
  return (
    <Screen
      active="profile"
      title="Help and emergency numbers"
      allowGuest
      subtitle="The links below open your phone’s dialer."
    >
      <section className="ns-panel ns-form mt-3 max-w-lg">
        {emergencyHelplines.map(({ name, number, availability }) => (
          <a
            key={number}
            href={"tel:" + number}
            className="flex min-h-12 items-center justify-between gap-3 rounded-lg bg-secondary p-3 text-sm"
          >
            <span>
              <strong>{name}</strong>
              <small className="block text-muted-foreground">{availability}</small>
            </span>
            <strong className="text-lg text-primary">{number}</strong>
          </a>
        ))}
        <p className="text-sm text-muted-foreground">
          NammaSafe SOS and report tracking are demonstration workflows. For urgent help, use the
          emergency number above.
        </p>
      </section>
    </Screen>
  );
}
