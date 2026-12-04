import type { LatLngTuple } from "leaflet";

interface Resource {
  name: string;
  category: string;
  position: LatLngTuple;
  color: string;
}

export const safetyResources: Resource[] = [
  {
    name: "Cubbon Park Police Station",
    category: "Police station",
    position: [12.9757, 77.5994],
    color: "var(--primary)",
  },
  {
    name: "Bowring and Lady Curzon Hospital",
    category: "Hospital",
    position: [12.9824, 77.6042],
    color: "var(--color-success)",
  },
  {
    name: "Women Assistance Centre",
    category: "Women assistance",
    position: [12.9687, 77.61],
    color: "var(--color-warning)",
  },
  {
    name: "Public lighting issue",
    category: "Civic resource",
    position: [12.9668, 77.589],
    color: "var(--destructive)",
  },
];
