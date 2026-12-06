export function useMatchUpdates(refresh: () => unknown) {
  const config = useRuntimeConfig();
  let connection: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let update: ReturnType<typeof setTimeout> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let mounted = false;

  function connect() {
    const url = new URL("/ws/matches", String(config.public.apiBase));
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    connection = new WebSocket(String(config.public.wsMatchesUrl || url.href));
    connection.addEventListener("message", () => {
      if (update) clearTimeout(update);
      update = setTimeout(() => { if (mounted && document.visibilityState === "visible") void refresh(); }, 1000);
    });
    connection.addEventListener("close", () => {
      if (mounted) retry = setTimeout(connect, 30_000);
    });
  }

  onMounted(() => {
    mounted = true;
    connect();
    timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 90_000);
  });

  onBeforeUnmount(() => {
    mounted = false;
    if (retry) clearTimeout(retry);
    if (update) clearTimeout(update);
    if (timer) clearInterval(timer);
    connection?.close();
  });
}
