import { Capacitor } from "@capacitor/core";

export interface PlatformPosition {
  timestamp: number;
  coords: { latitude: number; longitude: number; accuracy: number };
}

export function locationAvailable() {
  return Capacitor.isNativePlatform() || Boolean(navigator.geolocation);
}

export async function getLocation(options?: PositionOptions): Promise<PlatformPosition> {
  if (Capacitor.isNativePlatform()) {
    const { Geolocation } = await import("@capacitor/geolocation");
    return Geolocation.getCurrentPosition(options);
  }
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, options),
  );
}

export function watchLocation(
  success: (position: PlatformPosition) => void,
  fail: () => void,
  overrides?: PositionOptions,
) {
  const options = { timeout: 12000, maximumAge: 5000, ...overrides };
  if (!Capacitor.isNativePlatform()) {
    const id = navigator.geolocation.watchPosition(success, fail, options);
    return () => navigator.geolocation.clearWatch(id);
  }

  let active = true;
  let clearWatch: (() => Promise<void>) | undefined;
  void import("@capacitor/geolocation")
    .then(async ({ Geolocation }) => {
      if (!active) return;
      const id = await Geolocation.watchPosition(options, (position, error) => {
        if (!active) return;
        if (position && !error) success(position);
        else fail();
      });
      clearWatch = () => Geolocation.clearWatch({ id });
      if (!active) await clearWatch();
    })
    .catch(() => {
      if (active) fail();
    });

  return () => {
    active = false;
    void clearWatch?.().catch(() => undefined);
  };
}
