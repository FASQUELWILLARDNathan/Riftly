import type { Api, Dashboard } from "../../../app/api/esports";
import { entityPath, fixturePath } from "../../../app/utils/esports";

export default defineSitemapEventHandler(async (event) => {
  const base = useRuntimeConfig(event).public.apiBase.replace(/\/$/, "");
  const { data: home } = await $fetch<Api<Dashboard>>(`${base}/esports/home`, {
    timeout: 5000,
    retry: 0,
  });
  const fixtures = [home.today, ...home.next, ...home.results].flatMap(({ matches }) => matches).concat(home.live);
  const paths = new Set(home.leagues.map(({ code }) => entityPath("league", code)));

  for (const match of fixtures) {
    if (match.state === "cancelled" || match.opponents.length !== 2) continue;
    paths.add(fixturePath(match.id));
    for (const opponent of match.opponents) {
      if (opponent.key) paths.add(entityPath("team", opponent.key));
    }
  }

  return [...paths].map((loc) => ({ loc, _encoded: true }));
});
