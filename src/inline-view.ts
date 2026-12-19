import { readFile } from "node:fs/promises";
import type { McpTypedMiddlewareFn } from "skybridge/server";

export const inlineView: McpTypedMiddlewareFn<"resources/read"> = async (
  request,
  _extra,
  next,
) => {
  const result = await next();
  const view = result.contents[0];
  const name = /^ui:\/\/views\/ext-apps\/([a-z0-9-]+\.html)(?:\?.*)?$/.exec(
    request.params.uri,
  )?.[1];
  if (process.env.NODE_ENV === "production" && name && view && "text" in view) {
    view.text = await readFile(
      new URL(`./assets/${name}`, import.meta.url),
      "utf8",
    );
    view._meta = {
      ...view._meta,
      ui: { csp: { resourceDomains: [], connectDomains: [] } },
    };
  }
  return result;
};
