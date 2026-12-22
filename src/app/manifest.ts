import type { MetadataRoute } from "next";

/**
 * Makes the app installable: "Add to Home Screen" or "Install app" puts a
 * Bright Path icon on the phone, and the app then opens full screen like the apps the
 * students already use. Next.js serves this at /manifest.webmanifest.
 *
 * Icons are simple generated marks (an indigo square with a white "BP"):
 *  - icon-192.png and icon-512.png
 *  - icon-maskable-512.png: smaller letters with extra margin, so phones that trim icons to a
 *    circle or rounded square never cut them off
 * (The iPhone icon is src/app/apple-icon.png; the browser tab icon is src/app/icon.png.)
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Bright Path",
    short_name: "Bright Path",
    description: "Your Bright Path schedule, news, mentors and community.",
    start_url: "/", // sends each person to their own home page, or to log in
    scope: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#4338CA", // the brand color
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
