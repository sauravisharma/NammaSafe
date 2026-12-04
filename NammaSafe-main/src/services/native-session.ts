import { Capacitor, registerPlugin } from "@capacitor/core";

interface SecureSession {
  load: () => Promise<{ token?: string }>;
  store: (options: { token: string }) => Promise<void>;
  clear: () => Promise<void>;
}

const vault = registerPlugin<SecureSession>("SessionVault");
export const nativeSession = () => Capacitor.getPlatform() === "android";
export const loadNativeRefresh = async () =>
  nativeSession() ? (await vault.load()).token : undefined;
export const saveNativeRefresh = (token: string) =>
  nativeSession() ? vault.store({ token }) : Promise.resolve();
export const clearNativeRefresh = () => (nativeSession() ? vault.clear() : Promise.resolve());
