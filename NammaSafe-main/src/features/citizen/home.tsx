import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  AudioLines,
  Building2,
  ChevronRight,
  FileWarning,
  Files,
  MapPin,
  Navigation,
  Phone,
  Siren,
  Users,
} from "lucide-react";
import { useApp } from "@/context/app-context";
import { emergencyHelplines } from "@/lib/safety-constants";
import { CityMap } from "./city-map";
import { Screen, formatDate } from "./shared";

const actions = [
  { to: "/report/incident", icon: FileWarning, title: "Report an incident" },
  { to: "/report/civic", icon: Building2, title: "Report a civic issue" },
  { to: "/location-share", icon: Navigation, title: "Share location" },
  { to: "/safety-network", icon: Users, title: "Safety network" },
  { to: "/evidence", icon: Files, title: "Evidence vault" },
] as const;

export function Home() {
  const { user, reports, contacts, activeSos } = useApp();
  const inSession = activeSos?.status === "active" || activeSos?.status === "acknowledged";
  return (
    <Screen active="home">
      <div className="ns-home">
        <section className="min-w-0">
          <div className="ns-home-heading">
            <div>
              <p>
                <MapPin size={13} /> Bengaluru
              </p>
              <h1>Hello, {user.name.split(" ")[0]}</h1>
            </div>
            <Link
              to={inSession ? "/sos/active" : "/sos"}
              className={inSession ? "ns-session-link" : "ns-home-emergency"}
            >
              <Siren size={15} /> {inSession ? "Active session" : "Emergency"}
            </Link>
          </div>
          <CityMap compact />
          <div className="ns-home-map-foot">
            <Link to="/contacts" className="ns-map-contact" aria-label="Manage contacts">
              <span className="ns-icon-button">
                <Users size={18} />
              </span>
              <span>
                <strong>Trusted contacts</strong>
                <small>{contacts.length} saved</small>
              </span>
            </Link>
            <Link to="/map" className="ns-text-link">
              Explore map <ArrowRight size={15} />
            </Link>
          </div>
        </section>
        <section className="ns-home-actions">
          <Link to="/report/voice" className="ns-voice-link">
            <span className="ns-icon-button">
              <AudioLines size={22} />
            </span>
            <span>
              <strong>Voice report</strong>
              <small>Record what happened</small>
            </span>
            <ArrowRight size={17} />
          </Link>
          <div className="ns-list">
            {actions.map(({ to, icon: Icon, title }) => (
              <Link key={to} to={to} className="ns-list-row">
                <Icon size={17} />
                <span>{title}</span>
                <ChevronRight size={16} />
              </Link>
            ))}
          </div>
          <section className="ns-panel ns-home-recent">
            <div className="flex items-center justify-between gap-3">
              <h2>Recent reports</h2>
              <Link to="/reports" className="ns-text-link">
                View all <ArrowRight size={14} />
              </Link>
            </div>
            {reports.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">
                Submitted reports will appear here.
              </p>
            ) : (
              <div className="mt-2 divide-y divide-border">
                {reports.slice(0, 3).map((report) => (
                  <Link
                    className="block py-3"
                    key={report.id}
                    to="/reports/$id"
                    params={{ id: report.id }}
                  >
                    <strong className="block text-sm">{report.title}</strong>
                    <small className="text-muted-foreground">
                      {report.status} · {formatDate(report.submittedAt)}
                    </small>
                  </Link>
                ))}
              </div>
            )}
          </section>
          <div className="flex flex-wrap gap-2">
            {emergencyHelplines.map(({ name, number }) => (
              <a
                key={number}
                href={"tel:" + number}
                aria-label={name + " " + number}
                className="ns-dial-link"
              >
                <Phone size={15} /> {number}
              </a>
            ))}
          </div>
        </section>
      </div>
    </Screen>
  );
}
