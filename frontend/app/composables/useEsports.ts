import { toValue, type MaybeRefOrGetter } from "vue";

export type Query = Record<string, string | number | undefined>;

export function useEsports<T>(path: MaybeRefOrGetter<string>, query: MaybeRefOrGetter<Query> = {}) {
  const base = String(useRuntimeConfig().public.apiBase).replace(/\/$/, "");
  const url = computed(() => `${base}/esports${toValue(path)}`);
  return useFetch<T>(url, { query: computed(() => toValue(query)), lazy: true });
}

export function useEsportsFilters() {
  const route = useRoute();
  const router = useRouter();

  function value(key: string) {
    const current = route.query[key];
    return typeof current === "string" && current ? current : undefined;
  }

  function query(keys: string[]): Query {
    return Object.fromEntries(keys.flatMap((key) => {
      const current = value(key);
      return current === undefined ? [] : [[key, current]];
    }));
  }

  function to(values: Query) {
    const next = { ...route.query };
    if (!Object.hasOwn(values, "page")) delete next.page;
    for (const [key, current] of Object.entries(values)) {
      if (current === undefined || current === "") delete next[key];
      else next[key] = String(current);
    }
    return { path: route.path, query: next };
  }

  return { value, query, to, set: (values: Query) => router.push(to(values)) };
}
