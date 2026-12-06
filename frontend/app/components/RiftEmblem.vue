<template>
  <span class="rift-emblem" aria-hidden="true">
    <img src="/favicon.ico" alt="" width="256" height="246">
  </span>
</template>

<style scoped>
.rift-emblem {
  display: inline-grid;
  place-items: center;
  inline-size: var(--emblem-size, 42px);
  aspect-ratio: 1;
  flex: none;
  background: var(--emblem-backdrop);
  clip-path: polygon(0 0, 83% 0, 100% 17%, 100% 100%, 17% 100%, 0 83%);
}

.rift-emblem img { width: 82%; height: auto; display: block; }
</style>
