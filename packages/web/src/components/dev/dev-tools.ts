/** Dev tools are shown in dev builds, or in production with ?dev in the URL. */
export const DEV_TOOLS_ENABLED =
  import.meta.env.DEV || new URLSearchParams(window.location.search).has("dev");
