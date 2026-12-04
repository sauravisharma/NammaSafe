import { Capacitor, registerPlugin } from "@capacitor/core";

const feedback = registerPlugin<{ tap: () => Promise<void> }>("NativeFeedback");

export function confirmNativeAction() {
  if (Capacitor.isPluginAvailable("NativeFeedback")) void feedback.tap().catch(() => undefined);
}
