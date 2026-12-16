import { Logger } from "@nestjs/common";
import { SwaggerModule } from "@nestjs/swagger";
import { devToolsEnabled, env, isProduction } from "./config/env.js";
import { createApp, openApiDocument } from "./app.js";

const app = await createApp();
/**
 * /docs maps the whole API, so it is not served on a live store: knowing every
 * route and body shape is a head start no outsider needs. Run the `openapi`
 * script for the spec instead of turning this back on.
 */
if (!isProduction()) SwaggerModule.setup("docs", app, () => openApiDocument(app));
await app.listen(env().PORT);
Logger.log(`AltasGoods API on http://localhost:${env().PORT}${isProduction() ? "" : " (docs at /docs)"}`, "Bootstrap");
if (!isProduction()) {
  Logger.warn(`NODE_ENV is "${env().NODE_ENV}", not production. Development endpoints are enabled${devToolsEnabled() ? " and sign-in codes are returned in API responses" : ""}. Never run a live store like this.`, "Bootstrap");
}
