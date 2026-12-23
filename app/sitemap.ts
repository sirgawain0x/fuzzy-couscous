import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://finance.creativeplatform.xyz/",
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: "https://finance.creativeplatform.xyz/strategies",
      changeFrequency: "daily",
      priority: 0.9,
    },
  ];
}
