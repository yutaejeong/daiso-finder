import { SimplifiedBranch } from "@/app/api/branches/types";
import { formatDaisoBranchName } from "@/lib/branchNames";
import { fetchBranchByCode } from "@/lib/daisoBranches";
import { branchSearchKeywords, popularBranches } from "@/lib/seoBranches";
import { getBaseUrl } from "@/lib/site";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { BranchClient } from "./BranchClient";

/**
 * 매장 페이지는 ISR 이다. 사이트맵에 매장이 1,800개쯤 있어 크롤러 하나가 훑고
 * 가면 그 수만큼 함수가 돌았다(2026-12-29 Vercel 호출 급증 경보). 매장 이름·주소·
 * 영업시간은 거의 바뀌지 않으므로 일주일 동안 CDN 캐시가 답하게 한다.
 */
export const revalidate = 604800;

/**
 * 빌드 때는 하나도 만들지 않고 첫 요청 때 만든다. 이 함수가 없으면 Next 14 는
 * 동적 경로를 캐시하지 않고 요청마다 렌더링한다.
 */
export function generateStaticParams() {
  return [];
}

/**
 * 메타데이터와 본문이 같은 조회 결과를 쓴다. 따로 부르면 메타데이터 쪽만 실패했을
 * 때 이름 없는 제목과 noindex 가 캐시에 남는다. 함께 실패하면 렌더링이 오류로
 * 끝나고, 오류는 캐시되지 않는다.
 */
const getBranch = cache(
  (code: string): Promise<SimplifiedBranch | null> => fetchBranchByCode(code),
);

function getBranchSeo(code: string, branch: SimplifiedBranch | null) {
  const popularBranch = popularBranches.find((item) => item.code === code);
  const branchName = branch?.name ?? popularBranch?.name;
  const branchLabel = branchName
    ? formatDaisoBranchName(branchName)
    : "다이소 지점";
  const localKeywords = popularBranch?.keywords ?? [
    ...(branch
      ? [
          `다이소 ${branch.name}`,
          `${branch.name} 다이소`,
          `${branch.name} 재고 확인`,
        ]
      : [
          "다이소 지점 상품 찾기",
          "다이소 매장 상품 검색",
          `다이소 매장 ${code}`,
        ]),
  ];
  const title = `${branchLabel} 상품 찾기`;
  const description = `${branchLabel}에서 상품 재고, 가격, 진열 위치를 확인하세요.`;
  const url = `${getBaseUrl()}/branch/${code}`;
  const imageUrl = `${url}/opengraph-image`;

  return {
    branchLabel,
    localKeywords,
    title,
    description,
    url,
    imageUrl,
    hasKnownBranch: Boolean(branch || popularBranch),
  };
}

export async function generateMetadata({
  params,
}: {
  params: { code: string };
}): Promise<Metadata> {
  const branch = await getBranch(params.code).catch((error) => {
    console.error("매장 메타데이터 조회 오류:", error);
    return null;
  });

  const seo = getBranchSeo(params.code, branch);

  return {
    title: seo.title,
    description: seo.description,
    keywords: [
      ...seo.localKeywords,
      ...branchSearchKeywords,
      ...(branch
        ? [
            `${branch.name} 상품 찾기`,
            `${branch.name} 상품 위치`,
            `${branch.name} 영업시간`,
          ]
        : []),
    ],
    alternates: { canonical: seo.url },
    robots: seo.hasKnownBranch
      ? undefined
      : {
          index: false,
          follow: true,
          googleBot: { index: false, follow: true },
        },
    openGraph: {
      title: seo.title,
      description: seo.description,
      type: "website",
      siteName: "다이소 파인더",
      locale: "ko_KR",
      url: seo.url,
      images: [
        {
          url: seo.imageUrl,
          width: 1200,
          height: 630,
          alt: `${seo.branchLabel} 상품 찾기`,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: seo.title,
      description: seo.description,
      images: [seo.imageUrl],
    },
  };
}

export default async function BranchPage({
  params,
}: {
  params: { code: string };
}) {
  const branch = await getBranch(params.code);

  if (!branch) {
    notFound();
  }

  const seo = getBranchSeo(params.code, branch);

  const jsonLd = branch
    ? {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Store",
            "@id": `${seo.url}#store`,
            name: seo.branchLabel,
            description: `${seo.branchLabel}에서 상품 재고, 가격, 진열 위치를 확인할 수 있습니다.`,
            address: {
              "@type": "PostalAddress",
              streetAddress: branch.address,
              addressCountry: "KR",
            },
            openingHours: `Mo-Su ${branch.openTime}-${branch.closeTime}`,
            geo: {
              "@type": "GeoCoordinates",
              latitude: branch.lat,
              longitude: branch.lng,
            },
            url: seo.url,
            keywords: [...seo.localKeywords, ...branchSearchKeywords].join(
              ", ",
            ),
            parentOrganization: {
              "@type": "Organization",
              name: "다이소",
              url: "https://www.daisomall.co.kr",
            },
          },
          {
            "@type": "WebPage",
            "@id": `${seo.url}#webpage`,
            url: seo.url,
            name: `${seo.branchLabel} 상품 찾기`,
            description: `${seo.branchLabel}에서 상품 재고, 가격, 진열 위치를 확인할 수 있습니다.`,
            inLanguage: "ko-KR",
            about: { "@id": `${seo.url}#store` },
            keywords: [...seo.localKeywords, ...branchSearchKeywords].join(
              ", ",
            ),
          },
          {
            "@type": "BreadcrumbList",
            "@id": `${seo.url}#breadcrumb`,
            itemListElement: [
              {
                "@type": "ListItem",
                position: 1,
                name: "다이소 파인더",
                item: getBaseUrl(),
              },
              {
                "@type": "ListItem",
                position: 2,
                name: seo.branchLabel,
                item: seo.url,
              },
            ],
          },
        ],
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      <BranchClient code={params.code} initialBranch={branch} />
    </>
  );
}
