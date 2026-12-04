import { createRoot } from "react-dom/client";
import { focusManager } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Network } from "@capacitor/network";
import { getRouter } from "../src/router";
import "../src/styles.css";

const router = getRouter();
const root = document.getElementById("app");
if (!root) throw new Error("Mobile root element is missing.");
createRoot(root).render(<RouterProvider router={router} />);

if (Capacitor.isNativePlatform()) {
  const html = document.documentElement;
  const updateBars = () =>
    SystemBars.setStyle({
      style:
        html.classList.contains("dark") || Boolean(document.querySelector(".ns-onboarding"))
          ? SystemBarsStyle.Dark
          : SystemBarsStyle.Light,
    }).catch(() => undefined);
  const publishNetwork = ({ connected }: { connected: boolean }) =>
    window.dispatchEvent(new CustomEvent<boolean>("ns-native-network", { detail: connected }));
  let viewportWidth = window.innerWidth;
  let fullHeight = window.visualViewport?.height ?? window.innerHeight;
  const updateKeyboard = () => {
    const height = window.visualViewport?.height ?? window.innerHeight;
    if (window.innerWidth !== viewportWidth) {
      viewportWidth = window.innerWidth;
      fullHeight = height;
    }
    const editing = document.activeElement?.matches(
      "textarea, input:not([type=checkbox], [type=radio], [type=file])",
    );
    fullHeight = Math.max(fullHeight, height);
    const open =
      fullHeight - height > 120 && (editing || html.hasAttribute("data-ns-keyboard-open"));
    html.toggleAttribute("data-ns-keyboard-open", Boolean(open));
  };

  new MutationObserver(() => void updateBars()).observe(html, { attributeFilter: ["class"] });
  router.subscribe("onResolved", () => void updateBars());
  window.visualViewport?.addEventListener("resize", updateKeyboard);
  window.addEventListener("resize", updateKeyboard);
  void updateBars();
  void Network.getStatus()
    .then(publishNetwork)
    .catch(() => undefined);
  void Network.addListener("networkStatusChange", publishNetwork);
  void App.addListener("appStateChange", ({ isActive }) => {
    focusManager.setFocused(isActive);
    if (isActive)
      void Network.getStatus()
        .then(publishNetwork)
        .catch(() => undefined);
  });
  void App.addListener("backButton", () => {
    if (router.history.canGoBack()) router.history.back();
    else if (router.state.location.pathname !== "/")
      void router.navigate({ to: "/", replace: true });
    else void App.exitApp();
  });
}
