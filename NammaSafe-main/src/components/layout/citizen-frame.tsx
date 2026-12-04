import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, ClipboardPenLine, House, Map, MapPin, Shield, Siren, UserRound } from "lucide-react";
import { useMockApi } from "@/services/api";
import { useApp } from "@/context/app-context";
import { messages } from "@/i18n/messages";
import type { LanguageCode } from "@/types";

const navItems = [
  { to: "/home", key: "home", icon: House },
  { to: "/report", key: "report", icon: ClipboardPenLine },
  { to: "/sos", key: "sos", icon: Siren },
  { to: "/map", key: "map", icon: Map },
  { to: "/profile", key: "profile", icon: UserRound },
] as const;

export function BrandMark() {
  return (
    <span className="ns-brand-mark" aria-hidden="true">
      <Shield size={22} />
      <MapPin size={10} />
    </span>
  );
}

export function CitizenFrame({ children, active }: { children: ReactNode; active?: string }) {
  const { user, language, online, notifications, activeSos } = useApp();
  const t = messages[language];
  const unread = notifications.filter((item) => !item.read).length;
  const inSession = activeSos?.status === "active" || activeSos?.status === "acknowledged";

  return (
    <div className="ns-citizen" data-screen={active}>
      <header className="ns-topbar">
        <Link to="/home" className="ns-brand" aria-label="NammaSafe home">
          <BrandMark />
          <span>NammaSafe</span>
        </Link>
        <nav className="ns-desktop-nav" aria-label="Main navigation">
          {navItems.map(({ to, key }) => (
            <Link key={key} to={to} aria-current={active === key ? "page" : undefined}>
              {t[key]}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-1.5">
          <Link className="ns-review-link" to="/admin">
            Reviewer portal
          </Link>
          <Link
            className="ns-icon-button relative"
            to="/notifications"
            aria-label={`${t["notifications"] ?? "Notifications"} (${unread} unread)`}
          >
            <Bell size={18} />
            {unread > 0 && <span className="ns-notice-dot" />}
          </Link>
          <Link className="ns-icon-button" to="/profile" aria-label={`Profile for ${user.name}`}>
            <UserRound size={18} />
          </Link>
        </div>
      </header>
      {!online && (
        <div className="ns-offline" role="status">
          Offline · Reconnect to submit reports or start an in-app SOS session.
        </div>
      )}
      <main className="ns-content">{children}</main>
      {useMockApi && (
        <footer className="ns-disclosure">
          Mock mode · Changes reset when the app is closed or refreshed.
        </footer>
      )}
      <nav className="ns-dock" aria-label="Primary navigation">
        {navItems.map(({ to, key, icon: Icon }) => (
          <Link
            key={key}
            to={key === "sos" && inSession ? "/sos/active" : to}
            className={"ns-dock-link" + (key === "sos" ? " ns-dock-sos" : "")}
            aria-current={active === key ? "page" : undefined}
            aria-label={key === "sos" && inSession ? "Active SOS session" : (t[key] ?? key)}
          >
            <span className={key === "sos" ? "ns-sos-orb ns-sos-mini" : "ns-nav-face"}>
              <Icon size={19} strokeWidth={1.8} />
            </span>
            <span>{t[key]}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function DemoNotice({ children }: { children?: ReactNode }) {
  const { language } = useApp();
  return <p className="ns-disclosure">{children ?? messages[language]["demonstration"]}</p>;
}

export function languageLabel(code: LanguageCode) {
  return code === "kn" ? "ಕನ್ನಡ" : code === "hi" ? "हिन्दी" : "English";
}
