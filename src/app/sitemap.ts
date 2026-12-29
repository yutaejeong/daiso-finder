import { MetadataRoute } from "next";
import { sitemapBranchCodes } from "@/lib/sitemapBranchCodes";
import { getBaseUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getBaseUrl().replace(/\/$/, "");
  const lastModified = new Date();

  return [
    {
      url: base,
      lastModified,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/developers`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.9,
    },
    {
      url: `${base}/about`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.6,
    },
    {
      url: `${base}/install`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${base}/contact`,
      lastModified,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${base}/privacy`,
      lastModified,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    // 매장 페이지에는 lastModified 를 넣지 않는다. 빌드 시각을 넣으면 배포할 때마다
    // 매장 1,800개가 모두 바뀐 것으로 보여 크롤러가 전부 다시 가져간다.
    ...sitemapBranchCodes.map((code) => ({
      url: `${base}/branch/${code}`,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
  ];
}
