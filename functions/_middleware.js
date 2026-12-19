// Addresses people and crawlers guess. Pricing is a section of the home page for now, so that one stays temporary.
const MOVED = {
  "/pricing": ["/#pricing", 302],
  "/guides/app-store-rejection": ["/app-store-rejection", 301],
  "/guides/google-play-rejection": ["/google-play-rejection", 301],
  "/guides/react-native-app-store-rejection": ["/react-native-app-store-rejection", 301],
};

// Send visitors on the backup address (preflightpass.pages.dev) or www to https://preflightpass.dev.
export async function onRequest({ request, next }) {
  const url = new URL(request.url);
  const moved = MOVED[url.pathname.replace(/\/$/, "")];
  if (moved) return Response.redirect("https://preflightpass.dev" + moved[0], moved[1]);
  if (url.hostname === "preflightpass.pages.dev" || url.hostname === "www.preflightpass.dev") {
    url.hostname = "preflightpass.dev";
    return Response.redirect(url.toString(), 301);
  }
  return next();
}
