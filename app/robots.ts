import type { MetadataRoute } from "next";

/** Required for `output: "export"`. Private research site — block polite crawlers. */
export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      disallow: "/",
    },
  };
}
