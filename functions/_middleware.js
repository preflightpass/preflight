// Send visitors on the backup address (preflightpass.pages.dev) or www to https://preflightpass.dev.
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (url.hostname === "preflightpass.pages.dev" || url.hostname === "www.preflightpass.dev") {
    url.hostname = "preflightpass.dev";
    return Response.redirect(url.toString(), 301);
  }
  return next();
}
