import type { MetadataRoute } from "next";

/** Lets phones and tablets install the admin to the home screen: it opens full screen, without the browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RPS Admin",
    short_name: "RPS",
    description: "Riddhi Production System",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#161514",
    theme_color: "#161514",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
