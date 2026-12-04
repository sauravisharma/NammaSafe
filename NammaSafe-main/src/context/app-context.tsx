import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { demoContacts, demoNotifications, demoReports, demoUser } from "@/mocks/data";
import {
  apiBlob,
  apiRequest,
  json,
  refreshSession,
  setAccessToken,
  useMockApi,
} from "@/services/api";
import { activateDemoSos, submitDemoReport, updateDemoReportStatus } from "@/services/mock-api";
import type {
  AppNotification,
  ComplaintStatus,
  CreateReportInput,
  DemoUser,
  EmergencyContact,
  EvidenceItem,
  IncidentReport,
  LanguageCode,
  NewContactInput,
  SOSAlert,
} from "@/types";

type Preferences = { theme: "light" | "dark"; language: LanguageCode; privatePreviews: boolean };
const initialPreferences: Preferences = { theme: "dark", language: "en", privatePreviews: true };
const emptyUser: DemoUser = {
  id: "",
  name: "Guest",
  email: "",
  phone: "",
  language: "en",
  role: "citizen",
};
const mockUser: DemoUser = { ...demoUser, role: "citizen" };
const initialSession = useMockApi ? mockUser : null;

const defaultReports: IncidentReport[] = [];
const defaultContacts: EmergencyContact[] = [];
const defaultEvidence: EvidenceItem[] = [];
const defaultNotifications: AppNotification[] = [];

function toEvidence(file: File, associatedReportId?: string): EvidenceItem {
  return {
    id: crypto.randomUUID(),
    name: file.name,
    type: file.type,
    size: file.size,
    addedAt: new Date().toISOString(),
    ...(associatedReportId ? { associatedReportId } : {}),
    file,
  };
}

function useAppState() {
  const client = useQueryClient();
  const [account, setAccount] = useState<DemoUser | null>(initialSession);
  const [sessionReady, setSessionReady] = useState(useMockApi);
  const [sessionError, setSessionError] = useState("");
  const sessionVersion = useRef(0);
  const [mockState, setMock] = useState({
    reports: demoReports,
    contacts: demoContacts,
    evidence: defaultEvidence,
    notifications: demoNotifications,
    activeSos: null as SOSAlert | null,
  });
  const [preferences, setPreferences] = useState(initialPreferences);
  const [preferenceError, setPreferenceError] = useState("");
  const [online, setOnline] = useState(true);
  const starting = useRef(false);
  const [isSosStarting, setIsSosStarting] = useState(false);

  const restoreSession = useCallback(async () => {
    const version = ++sessionVersion.current;
    setSessionReady(false);
    setSessionError("");
    try {
      const user = (await refreshSession()) ? await apiRequest<DemoUser>("/users/me") : null;
      if (version === sessionVersion.current) setAccount(user);
    } catch (error) {
      if (version === sessionVersion.current)
        setSessionError(
          error instanceof Error ? error.message : "The session could not be restored.",
        );
    } finally {
      if (version === sessionVersion.current) setSessionReady(true);
    }
  }, []);

  useEffect(() => {
    if (useMockApi) return;
    function expire() {
      setAccount(null);
      client.removeQueries({ queryKey: ["private"] });
    }
    window.addEventListener("nammasafe:session-expired", expire);
    void restoreSession();
    return () => window.removeEventListener("nammasafe:session-expired", expire);
  }, [client, restoreSession]);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const updateNative = (event: Event) => setOnline((event as CustomEvent<boolean>).detail);
    update();
    window.addEventListener("ns-native-network", updateNative);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => {
      window.removeEventListener("ns-native-network", updateNative);
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const userId = account?.id ?? "";
  const data = useQuery({
    queryKey: ["private", userId, "citizen"],
    enabled: !useMockApi && account?.role === "citizen",
    refetchInterval: 8000,
    queryFn: async ({ signal }) => {
      const [incidents, civic, contacts, evidence, notifications, activeSos] = await Promise.all([
        apiRequest<IncidentReport[]>("/incidents", { signal }),
        apiRequest<IncidentReport[]>("/civic-complaints", { signal }),
        apiRequest<EmergencyContact[]>("/contacts", { signal }),
        apiRequest<EvidenceItem[]>("/evidence", { signal }),
        apiRequest<AppNotification[]>("/notifications", { signal }),
        apiRequest<SOSAlert | null>("/sos/active", { signal }),
      ]);
      return {
        reports: [...incidents, ...civic].sort((a, b) =>
          b.submittedAt.localeCompare(a.submittedAt),
        ),
        contacts,
        evidence,
        notifications,
        activeSos,
      };
    },
  });

  const savedPreferences = useQuery({
    queryKey: ["private", userId, "preferences"],
    enabled: !useMockApi && Boolean(account),
    queryFn: ({ signal }) => apiRequest<Preferences>("/users/preferences", { signal }),
  });
  const { theme, language, privatePreviews } = useMockApi
    ? preferences
    : (savedPreferences.data ?? preferences);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.lang = language;
  }, [theme, language]);

  const { reports, contacts, notifications, evidence, activeSos } = useMockApi
    ? mockState
    : (data.data ?? {
        reports: defaultReports,
        contacts: defaultContacts,
        notifications: defaultNotifications,
        evidence: defaultEvidence,
        activeSos: null,
      });
  const invalidate = () => client.invalidateQueries({ queryKey: ["private", userId, "citizen"] });

  async function signIn(email: string, password: string) {
    if (useMockApi) {
      const user: DemoUser =
        email.toLowerCase() === "reviewer@example.test"
          ? { ...mockUser, name: "Demo Reviewer", email, role: "reviewer" }
          : mockUser;
      setAccount(user);
      return user;
    }
    const result = await apiRequest<{ accessToken: string; user: DemoUser }>(
      "/auth/login",
      json("POST", { email, password }),
    );
    sessionVersion.current++;
    client.removeQueries({ queryKey: ["private"] });
    setAccessToken(result.accessToken);
    setAccount(result.user);
    setSessionError("");
    setSessionReady(true);
    return result.user;
  }

  async function register(name: string, email: string, password: string) {
    if (useMockApi)
      return "Account registration requires API mode. You can explore this demonstration without creating an account.";
    const response = await apiRequest<{ message: string }>(
      "/auth/register",
      json("POST", { name, email, password }),
    );
    return response.message;
  }

  async function accountAction(
    action: string,
    body: { email: string; code: string; password: string },
  ) {
    if (useMockApi) return "Password recovery requires API mode.";
    const response = await apiRequest<{ message: string; developmentCode?: string }>(
      "/auth/" + action,
      json("POST", body),
    );
    return (
      response.message +
      (response.developmentCode ? " Development reset code: " + response.developmentCode : "")
    );
  }

  async function signOut() {
    if (!useMockApi) await apiRequest("/auth/logout", json("POST"));
    sessionVersion.current++;
    setAccessToken("");
    setAccount(null);
    setSessionError("");
    setSessionReady(true);
    client.removeQueries({ queryKey: ["private"] });
  }

  async function updateProfile(name: string, phone: string) {
    if (useMockApi) setAccount({ ...(account ?? mockUser), name, phone });
    else setAccount(await apiRequest<DemoUser>("/users/me", json("PATCH", { name, phone })));
  }

  function updatePreferences(patch: Partial<Preferences>) {
    setPreferenceError("");
    if (useMockApi || !account) setPreferences((current) => ({ ...current, ...patch }));
    else
      void apiRequest<Preferences>("/users/preferences", json("PATCH", patch))
        .then((next) => client.setQueryData(["private", userId, "preferences"], next))
        .catch((cause: unknown) =>
          setPreferenceError(
            cause instanceof Error ? cause.message : "Could not save preferences.",
          ),
        );
  }

  async function upload(files: File[], reportId?: string) {
    const form = new FormData();
    for (const file of files) form.append("files", file);
    if (reportId) form.append("reportId", reportId);
    return apiRequest<EvidenceItem[]>("/evidence", { method: "POST", body: form });
  }

  async function createReport(input: CreateReportInput) {
    const { files, ...details } = input;
    if (!useMockApi) {
      const form = new FormData();
      form.append("report", JSON.stringify({ ...details, consent: true }));
      for (const file of files ?? []) form.append("files", file);
      const report = await apiRequest<IncidentReport>(
        input.kind === "safety" ? "/incidents" : "/civic-complaints",
        { method: "POST", body: form },
      );
      await invalidate();
      return report;
    }
    const response = await submitDemoReport(details);
    const attachments = (files ?? []).map((file) => toEvidence(file, response.id));
    const created: IncidentReport = {
      ...details,
      ...response,
      department:
        details.department ||
        (details.kind === "civic" ? "Municipal public services" : "Safety review team"),
      attachments,
      timeline: [
        {
          status: response.status,
          at: response.submittedAt,
          note: "Received in the NammaSafe demonstration.",
          author: "NammaSafe demo",
        },
      ],
    };
    setMock((state) => ({
      ...state,
      reports: [created, ...state.reports],
      evidence: [...attachments, ...state.evidence],
      notifications: [
        notification(created, "Demonstration report submitted"),
        ...state.notifications,
      ],
    }));
    return created;
  }

  function notification(report: IncidentReport, title: string): AppNotification {
    return {
      id: crypto.randomUUID(),
      category: report.kind === "safety" ? "Safety report" : "Civic report",
      title,
      detail: report.id + " · " + report.status,
      createdAt: new Date().toISOString(),
      read: false,
      sensitive: report.kind === "safety",
    };
  }

  async function addReportInformation(id: string, note: string) {
    if (!useMockApi) {
      const report = reports.find((item) => item.id === id);
      await apiRequest(
        (report?.kind === "civic" ? "/civic-complaints/" : "/incidents/") +
          id +
          "/additional-information",
        json("POST", { note }),
      );
      await invalidate();
    } else {
      setMock((state) => ({
        ...state,
        reports: state.reports.map((report) =>
          report.id === id
            ? {
                ...report,
                timeline: [
                  ...report.timeline,
                  { status: report.status, at: new Date().toISOString(), note, author: "Citizen" },
                ],
              }
            : report,
        ),
      }));
    }
  }

  async function updateReportStatus(id: string, status: ComplaintStatus, reason: string) {
    if (!useMockApi) {
      await apiRequest("/admin/reports/" + id + "/status", json("POST", { status, reason }));
      await client.invalidateQueries({ queryKey: ["private", userId, "admin"] });
      return;
    }
    const next = await updateDemoReportStatus(id, status, reason);
    setMock((state) => {
      const report = state.reports.find((item) => item.id === id);
      if (!report) return state;
      const updated = {
        ...report,
        status,
        timeline: [...report.timeline, { status, at: next.at, note: reason, author: "Reviewer" }],
      };
      return {
        ...state,
        reports: state.reports.map((item) => (item.id === id ? updated : item)),
        notifications: [notification(updated, "Report status updated"), ...state.notifications],
      };
    });
  }

  async function contactAction(method: string, path: string, body?: unknown) {
    await apiRequest("/contacts" + path, json(method, body));
    await invalidate();
  }

  async function addContact(input: NewContactInput) {
    if (!useMockApi) return contactAction("POST", "", input);
    setMock((state) => ({
      ...state,
      contacts: [
        ...state.contacts,
        {
          ...input,
          id: crypto.randomUUID(),
          primary: state.contacts.length === 0,
          verified: false,
        },
      ],
    }));
  }

  async function editContact(id: string, input: NewContactInput) {
    if (!useMockApi) return contactAction("PATCH", "/" + id, input);
    setMock((state) => ({
      ...state,
      contacts: state.contacts.map((contact) =>
        contact.id === id
          ? { ...contact, ...input, verified: contact.phone === input.phone && contact.verified }
          : contact,
      ),
    }));
  }

  async function removeContact(id: string) {
    if (!useMockApi) return contactAction("DELETE", "/" + id);
    setMock((state) => ({ ...state, contacts: state.contacts.filter((item) => item.id !== id) }));
  }

  async function setPrimaryContact(id: string) {
    if (!useMockApi) return contactAction("PATCH", "/" + id, { primary: true });
    setMock((state) => ({
      ...state,
      contacts: state.contacts.map((item) => ({ ...item, primary: item.id === id })),
    }));
  }

  async function verifyContact(id: string) {
    if (!useMockApi) return contactAction("POST", "/" + id + "/verify");
    setMock((state) => ({
      ...state,
      contacts: state.contacts.map((item) => (item.id === id ? { ...item, verified: true } : item)),
    }));
  }

  async function addEvidence(files: File[]) {
    if (!useMockApi) {
      await upload(files);
      await invalidate();
      return;
    }
    setMock((state) => ({
      ...state,
      evidence: [...files.map((file) => toEvidence(file)), ...state.evidence],
    }));
  }

  async function removeEvidence(id: string) {
    if (!useMockApi) {
      await apiRequest("/evidence/" + id, json("DELETE"));
      await invalidate();
      return;
    }
    setMock((state) => ({
      ...state,
      evidence: state.evidence.filter((item) => item.id !== id),
      reports: state.reports.map((report) => ({
        ...report,
        attachments: report.attachments.filter((item) => item.id !== id),
      })),
    }));
  }

  async function associateEvidence(id: string, reportId: string) {
    if (!useMockApi) {
      await apiRequest(
        "/evidence/" + id + "/associate",
        json("POST", { reportId: reportId || null }),
      );
      await invalidate();
      return;
    }
    setMock((state) => {
      const item = state.evidence.find((entry) => entry.id === id);
      if (!item) return state;
      const updated = { ...item, associatedReportId: reportId };
      return {
        ...state,
        evidence: state.evidence.map((entry) => (entry.id === id ? updated : entry)),
        reports: state.reports.map((report) => ({
          ...report,
          attachments: [
            ...report.attachments.filter((entry) => entry.id !== id),
            ...(report.id === reportId ? [updated] : []),
          ],
        })),
      };
    });
  }

  const readEvidence = useCallback(
    (item: EvidenceItem, signal: AbortSignal) =>
      item.file
        ? Promise.resolve(item.file)
        : apiBlob("/evidence/" + item.id + "/download", signal),
    [],
  );

  async function startSos(
    recipients: string[],
    position: unknown,
    requestId: string,
    options?: { gesture: true; signal: AbortSignal },
  ): Promise<SOSAlert | undefined> {
    if (starting.current || activeSos?.status === "active" || activeSos?.status === "acknowledged")
      return undefined;
    starting.current = true;
    setIsSosStarting(true);
    try {
      if (!useMockApi) {
        const result = await apiRequest<SOSAlert>("/sos/activate", {
          ...json("POST", { requestId, recipients, position, gesture: options?.gesture }),
          signal: options?.signal ?? null,
        });
        if (options) {
          client.setQueryData<typeof data.data>(["private", userId, "citizen"], (cached) =>
            cached ? { ...cached, activeSos: result } : cached,
          );
          void invalidate();
          return result;
        }
        await invalidate();
      } else {
        const result = await activateDemoSos();
        setMock((state) => ({
          ...state,
          activeSos: {
            ...result,
            status: "active",
            location: "Demo location unavailable",
            recipients: contacts
              .filter((item) => recipients.includes(item.id) && item.verified)
              .map((item) => item.name),
          },
          notifications: [
            {
              id: result.id,
              category: "SOS",
              title: "Demo SOS session started",
              detail: "Delivery simulated",
              createdAt: result.startedAt,
              read: false,
              sensitive: true,
            },
            ...state.notifications,
          ],
        }));
      }
    } finally {
      starting.current = false;
      setIsSosStarting(false);
    }
    return undefined;
  }

  async function endSos(): Promise<SOSAlert | undefined> {
    if (!activeSos || activeSos.status === "ended") return undefined;
    if (!useMockApi) {
      const result = await apiRequest<SOSAlert>("/sos/" + activeSos.id + "/end", json("POST"));
      client.setQueryData<typeof data.data>(["private", userId, "citizen"], (cached) =>
        cached ? { ...cached, activeSos: result } : cached,
      );
      void invalidate();
      return result;
    }
    setMock((state) => ({
      ...state,
      activeSos: { ...activeSos, status: "ended", endedAt: new Date().toISOString() },
    }));
    return undefined;
  }

  async function markNotificationRead(id?: string) {
    if (!useMockApi) {
      await apiRequest(
        id ? "/notifications/" + id + "/read" : "/notifications/read-all",
        json(id ? "PATCH" : "POST"),
      );
      await invalidate();
      return;
    }
    setMock((state) => ({
      ...state,
      notifications: state.notifications.map((item) =>
        !id || item.id === id ? { ...item, read: true } : item,
      ),
    }));
  }

  return {
    user: account ?? emptyUser,
    account,
    sessionReady,
    sessionError,
    restoreSession,
    reports,
    contacts,
    notifications,
    evidence,
    activeSos,
    theme,
    language,
    privatePreviews,
    online,
    isSosStarting,
    dataError: data.error?.message ?? "",
    reloadData: data.refetch,
    signIn,
    signOut,
    register,
    accountAction,
    updateProfile,
    createReport,
    addReportInformation,
    updateReportStatus,
    addContact,
    editContact,
    removeContact,
    setPrimaryContact,
    verifyContact,
    addEvidence,
    removeEvidence,
    associateEvidence,
    readEvidence,
    startSos,
    endSos,
    markNotificationRead,
    markAllNotificationsRead: () => markNotificationRead(),
    preferenceError,
    setTheme: (theme: Preferences["theme"]) => updatePreferences({ theme }),
    setLanguage: (language: LanguageCode) => updatePreferences({ language }),
    setPrivatePreviews: (privatePreviews: boolean) => updatePreferences({ privatePreviews }),
  };
}

const AppContext = createContext<ReturnType<typeof useAppState> | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  return <AppContext.Provider value={useAppState()}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
