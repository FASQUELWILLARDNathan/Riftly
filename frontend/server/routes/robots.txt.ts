import { defineEventHandler, setResponseHeader } from "h3";
import { siteOrigin } from "#shared/utils/seo";

export default defineEventHandler((event) => {
  setResponseHeader(event, "Content-Type", "text/plain; charset=utf-8");
  return `User-agent: *\nAllow: /\n\nSitemap: ${siteOrigin}/sitemap.xml\n`;
});
