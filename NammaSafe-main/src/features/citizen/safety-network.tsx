import { Link } from "@tanstack/react-router";
import { ArrowRight, Map, MapPin, Phone, Radar, UsersRound } from "lucide-react";
import { useApp } from "@/context/app-context";
import { emergencyHelplines } from "@/lib/safety-constants";
import { Screen } from "./shared";

export function SafetyNetwork() {
  const { contacts } = useApp();
  const verified = contacts.filter((contact) => contact.verified).length;
  return (
    <Screen active="map" title="Safety network">
      <div className="ns-network">
        <section className="ns-panel ns-network-lead">
          <div className="flex items-center gap-3">
            <span className="ns-icon-button" aria-hidden="true">
              <UsersRound size={19} />
            </span>
            <div>
              <h2>Trusted contacts</h2>
              <p className="ns-disclosure">
                {contacts.length} saved · {verified} demo verified
              </p>
            </div>
          </div>
          {contacts.length ? (
            <ul className="ns-network-people">
              {contacts.slice(0, 4).map((contact) => (
                <li key={contact.id}>
                  <span className="ns-network-avatar" aria-hidden="true">
                    {contact.name.trim().slice(0, 1).toUpperCase()}
                  </span>
                  <span>{contact.name}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">
              Add someone you trust to your contact list.
            </p>
          )}
          <Link className="ns-text-link" to="/contacts">
            Manage trusted contacts <ArrowRight size={15} />
          </Link>
        </section>
        <div className="ns-list" aria-label="Safety tools">
          <Link to="/location-share" className="ns-list-row">
            <Radar size={17} />
            <span>Share location</span>
            <ArrowRight size={15} />
          </Link>
          <Link to="/map" className="ns-list-row">
            <MapPin size={17} />
            <span>Bengaluru map</span>
            <ArrowRight size={15} />
          </Link>
        </div>
        <section className="ns-panel">
          <h2 className="flex items-center gap-2 font-semibold">
            <Map size={17} /> Emergency helplines
          </h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {emergencyHelplines.map(({ name, number }) => (
              <a
                key={number}
                className="ns-dial-link"
                href={"tel:" + number}
                aria-label={name + " " + number}
              >
                <Phone size={15} /> {number}
              </a>
            ))}
          </div>
        </section>
        <p className="ns-disclosure">
          In-app SOS delivery is simulated. The helpline buttons open your phone dialer.
        </p>
      </div>
    </Screen>
  );
}
