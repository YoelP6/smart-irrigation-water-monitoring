import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Smart Irrigation Water Monitoring",
    short_name: "Smart Irrigation",
    description: "Monitoring ketinggian air, debit air, dan volume air irigasi berbasis IoT.",
    start_url: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#071b2b",
    theme_color: "#071b2b",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }
    ]
  };
}
