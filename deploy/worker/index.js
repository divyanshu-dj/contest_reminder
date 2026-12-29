// No public fetch handler. Only the scheduled trigger can initiate a refresh.
export default {
  async scheduled(_event, env) {
    if (!env.CRON_SECRET) throw new Error("Missing worker secret");
    const url = new URL("/api/internal/refresh", env.APP_ORIGIN);
    if (url.protocol !== "https:" || !url.hostname.endsWith(".onrender.com")) {
      throw new Error("Expected the HTTPS Render service");
    }
    // A sleeping service might initially return the Render loading page.
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise(resolve => setTimeout(resolve, 35000));
      try {
        const result = await fetch(url, {
          method: "POST", redirect: "error",
          headers: {Authorization: "Bearer " + env.CRON_SECRET, Accept: "application/json"}
        });
        if (result.ok && result.headers.get("content-type")?.includes("application/json")) {
          const status = await result.json();
          if (status.ok === true) return;
        }
        if (result.status === 401 || result.status === 403) break;
      } catch {
        // Never log credentials or request details.
      }
    }
    throw new Error("Contest refresh did not complete");
  }
};
