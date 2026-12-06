export interface Logos {
  logourl: string | null;
  logodarkurl: string | null;
  textlesslogourl: string | null;
  textlesslogodarkurl: string | null;
}

const proxyPrefix = "/api/assets";
const teamAsset = /^\/assets\/teams\/team_\d+_(?:logo|logodark|textlesslogo|textlesslogodark)\.(?:png|webp|svg|jpe?g|avif)$/i;

export function publicTeamLogo(value: string | null) {
  const raw = value?.trim();
  if (!raw) return null;
  let pathname: string;
  try {
    const catalogUrl = new URL(raw, "https://riftdata.invalid");
    if (catalogUrl.protocol !== "http:" && catalogUrl.protocol !== "https:") return null;
    pathname = catalogUrl.pathname;
  } catch {
    return null;
  }
  const localPath = pathname.startsWith(proxyPrefix + "/") ? pathname.slice(proxyPrefix.length) : pathname;
  return teamAsset.test(localPath) ? proxyPrefix + localPath : null;
}

export function publicTeam<T extends Logos>(team: T) {
  return {
    ...team,
    logourl: publicTeamLogo(team.logourl),
    logodarkurl: publicTeamLogo(team.logodarkurl),
    textlesslogourl: publicTeamLogo(team.textlesslogourl),
    textlesslogodarkurl: publicTeamLogo(team.textlesslogodarkurl),
  };
}
