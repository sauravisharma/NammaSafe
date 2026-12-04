import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps, ReactNode } from "react";
import { AppProvider } from "@/context/app-context";
import { Contacts, Notifications } from "@/features/citizen/resources";
import { ReportForm } from "@/features/citizen/reports";
import { Voice } from "@/features/citizen/voice";

vi.mock("@/services/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/api")>()),
  useMockApi: true,
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children, to, ...props }: ComponentProps<"a"> & { to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

function mount(children: ReactNode) {
  const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={query}>
      <AppProvider>{children}</AppProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Citizen demonstrations", () => {
  it("validates safety reports and waits for consent", () => {
    mount(<ReportForm kind="safety" />);
    const button = screen.getByRole("button", { name: "Review report" });
    fireEvent.submit(button.closest("form")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a title");
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Harassment" } });
    fireEvent.change(screen.getByLabelText("Title"), { target: { value: "Synthetic report" } });
    fireEvent.change(screen.getByLabelText("Description"), {
      target: { value: "Synthetic example for classroom use" },
    });
    fireEvent.change(screen.getByLabelText("Location"), { target: { value: "Bengaluru" } });
    fireEvent.click(button);
    const submit = screen.getByRole("button", { name: "Submit report" });
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /consent to submitting/ }));
    expect(submit).toBeEnabled();
  });

  it("keeps manual voice reporting available when microphone permission is denied", async () => {
    vi.stubGlobal("MediaRecorder", class {});
    const descriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn().mockRejectedValue(new DOMException("Denied", "NotAllowedError")),
      },
    });
    try {
      mount(<Voice />);
      fireEvent.click(screen.getByRole("button", { name: "Start recording" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Microphone access was denied");
      fireEvent.change(screen.getByLabelText("Editable transcript"), {
        target: { value: "Synthetic voice report text" },
      });
      expect(screen.getByRole("button", { name: "Continue to report" })).toBeEnabled();
    } finally {
      if (descriptor) Object.defineProperty(navigator, "mediaDevices", descriptor);
      else Reflect.deleteProperty(navigator, "mediaDevices");
      vi.unstubAllGlobals();
    }
  });

  it("creates, verifies, edits and removes a demo contact", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    mount(<Contacts />);
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Synthetic Contact" } });
    fireEvent.change(screen.getByLabelText("Phone number"), { target: { value: "+910000000000" } });
    fireEvent.change(screen.getByLabelText("Relationship"), { target: { value: "Friend" } });
    fireEvent.click(screen.getByRole("button", { name: /^Add contact$/ }));
    expect(await screen.findByText("Synthetic Contact")).toBeVisible();
    await screen.findByRole("button", { name: "Verify in demo" });
    fireEvent.click(screen.getByRole("button", { name: "Verify in demo" }));
    const contact = screen.getByText("Synthetic Contact").closest("article")!;
    expect(contact).toHaveTextContent("Demo verification recorded");
    const remove = within(contact).getByRole("button", { name: "Remove" });
    await waitFor(() => expect(remove).toBeEnabled());
    const edit = within(contact).getByRole("button", { name: "Edit" });
    fireEvent.click(edit);
    fireEvent.change(screen.getByLabelText("Relationship"), { target: { value: "Colleague" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(contact).toHaveTextContent("Colleague"));
    await waitFor(() => expect(remove).toBeEnabled());
    fireEvent.click(remove);
    await waitFor(() => expect(screen.queryByText("Synthetic Contact")).toBeNull());
  });

  it("hides notification details and marks the demo updates as read", async () => {
    mount(<Notifications />);
    expect(screen.getByText("Private update")).toBeVisible();
    expect(screen.queryByText(/NS-SF-2408/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mark all as read" }));
    expect(await screen.findByRole("link", { name: "Notifications (0 unread)" })).toBeVisible();
  });
});
