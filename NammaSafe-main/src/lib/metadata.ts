export function pageMetadata(title: string, description: string) {
  return [
    { title: `${title} | NammaSafe` },
    { name: "description", content: description },
    { property: "og:title", content: `${title} | NammaSafe` },
    { property: "og:description", content: description },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ];
}
