// Host half of the DSH Remote Ops bundle. The Client half is client.js.

import { createRemoteOpsService } from "./lib/host/service.js";
import { createRemoteOpsTools } from "./lib/host/tools.js";
import { createRemoteOpsHttpHandler } from "./lib/host/http.js";

export const inject = ["tools", "credentials"];

export function apply(ctx, config = {}) {
  const service = createRemoteOpsService({
    ctx,
    dataDir: config && typeof config.dataDir === "string" ? config.dataDir : undefined,
  });

  ctx.effect(() => () => service.dispose());

  for (const tool of createRemoteOpsTools(ctx, service)) {
    ctx.effect(() => ctx.tools.register(tool));
  }

  // Optional services must be read through ctx.get(...); accessing a Cordis
  // service property that was not declared in inject throws.
  const webServer = typeof ctx.get === "function" ? ctx.get("webServer") : undefined;
  if (webServer && typeof webServer.register === "function") {
    ctx.effect(() =>
      webServer.register({
        kind: "exact",
        path: "/api/remote-ops",
        auth: "required",
        handler: createRemoteOpsHttpHandler(service),
      })
    );
  }
}
