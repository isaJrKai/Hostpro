export default {
  async scheduled(controller, env) {
    if (!env.HOSTPRO_CRON_SECRET) {
      throw new Error("HOSTPRO_CRON_SECRET is not configured");
    }

    const response = await fetch("https://hostpro-beta.vercel.app/api/cron/short-stay-sync", {
      method: "GET",
      headers: {
        authorization: "Bearer " + env.HOSTPRO_CRON_SECRET,
        accept: "application/json",
      },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    });

    const raw = await response.text();
    if (!response.ok) {
      throw new Error("HostPro calendar sync returned HTTP " + response.status + ": " + raw.slice(0, 300));
    }

    let result;
    try {
      result = JSON.parse(raw);
    } catch {
      throw new Error("HostPro calendar sync did not return valid JSON");
    }

    const summary = {
      scheduledTime: new Date(controller.scheduledTime).toISOString(),
      cron: controller.cron,
      scanned: Number(result.scanned || 0),
      synced: Number(result.synced || 0),
      failed: Number(result.failed || 0),
      skipped: Number(result.skipped || 0),
      imported: Number(result.imported || 0),
      conflicts: Number(result.conflicts || 0),
    };

    console.log("HostPro calendar sync", JSON.stringify(summary));
    if (summary.failed > 0) {
      throw new Error(summary.failed + " calendar feed(s) failed; inspect HostPro feed status");
    }
  },

  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return Response.json(
        { worker: "hostpro-short-stay-sync", status: "ready", schedule: "*/10 * * * *" },
        { headers: { "cache-control": "no-store" } },
      );
    }
    return new Response("Not found", { status: 404 });
  },
};
