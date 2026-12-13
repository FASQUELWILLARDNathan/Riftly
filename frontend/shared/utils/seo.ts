export const siteOrigin = "https://riftdata.eu";

export function canonicalUrl(path: string) {
  const url = new URL(siteOrigin);
  url.pathname = path.replace(/\/+$/, "") || "/";
  return url.href;
}
