import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/app-context";
import { apiRequest, json, useMockApi } from "@/services/api";
import { ErrorNotice, Field } from "./shared";

export function DeleteAccount() {
  const { signOut } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (useMockApi) return null;
  return (
    <section className="ns-panel mt-4 grid max-w-lg gap-3">
      <h2 className="font-bold">Account deletion</h2>
      <p className="text-sm text-muted-foreground">
        Deleting your account removes your reports, contacts, location sessions and attachments.
      </p>
      {!open ? (
        <Button variant="outline" className="w-fit" onClick={() => setOpen(true)}>
          Open deletion controls
        </Button>
      ) : (
        <form
          className="grid gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || confirmation !== "DELETE") return;
            setBusy(true);
            setError("");
            try {
              await apiRequest("/users/me", json("DELETE", { confirmation, password }));
              await signOut();
              await navigate({ to: "/" });
            } catch (cause) {
              setError(
                cause instanceof Error ? cause.message : "Account deletion could not be completed.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <Field label="Type DELETE to confirm">
            <Input
              required
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
            />
          </Field>
          <Field label="Current password">
            <Input
              required
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <ErrorNotice message={error} />
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setOpen(false);
                setConfirmation("");
                setPassword("");
                setError("");
              }}
            >
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy || confirmation !== "DELETE"}>
              Delete account
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
