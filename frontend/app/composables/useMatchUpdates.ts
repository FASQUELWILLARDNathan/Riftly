export function useMatchUpdates(refresh: () => unknown, enabled?: Readonly<Ref<boolean>>) {
  const config = useRuntimeConfig();
  let connection: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let update: ReturnType<typeof setTimeout> | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let mounted = false;

  function connect() {
    const url = new URL("/ws/matches", String(config.public.apiBase));
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(String(config.public.wsMatchesUrl || url.href));
    connection = socket;
    socket.addEventListener("message", () => {
      if (connection !== socket) return;
      if (update) clearTimeout(update);
      update = setTimeout(() => { if (mounted && document.visibilityState === "visible") void refresh(); }, 1000);
    });
    socket.addEventListener("close", () => {
      if (mounted && connection === socket) retry = setTimeout(connect, 30_000);
    });
  }

  function start() {
    mounted = true;
    connect();
    timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 90_000);
  }

  function stop() {
    mounted = false;
    if (retry) clearTimeout(retry);
    if (update) clearTimeout(update);
    if (timer) clearInterval(timer);
    connection?.close();
    connection = undefined;
  }

  let stopWatching: (() => void) | undefined;
  onMounted(() => {
    if (enabled) stopWatching = watch(enabled, (active) => active ? start() : stop(), { immediate: true });
    else start();
  });
  onBeforeUnmount(() => {
    stopWatching?.();
    stop();
  });
}
