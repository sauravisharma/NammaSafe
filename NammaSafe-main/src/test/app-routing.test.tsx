import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";
import { routeTree } from "@/routeTree.gen";

const requiredRoutes = [
  "/",
  "/onboarding",
  "/login",
  "/register",
  "/forgot-password",
  "/home",
  "/report",
  "/report/voice",
  "/report/incident",
  "/report/civic",
  "/reports",
  "/reports/NS-SF-TEST",
  "/sos",
  "/sos/active",
  "/sos/gesture",
  "/evidence",
  "/map",
  "/safety-network",
  "/contacts",
  "/location-share",
  "/notifications",
  "/profile",
  "/settings",
  "/help",
  "/admin",
  "/admin/login",
  "/admin/incidents",
  "/admin/incidents/NS-SF-TEST",
  "/admin/civic",
  "/admin/civic/NS-CV-TEST",
  "/admin/sos",
  "/admin/evidence",
  "/admin/departments",
  "/admin/analytics",
  "/admin/audit-logs",
  "/admin/settings",
];

describe("File-based navigation", () => {
  it.each(requiredRoutes)("matches %s", (path) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const route = router.matchRoutes(path).at(-1);
    expect(route?.routeId).toBeTruthy();
    expect(route?.routeId).not.toBe(rootRouteId);
  });
});
