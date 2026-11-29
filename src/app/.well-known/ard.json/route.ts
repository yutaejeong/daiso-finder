import { NextResponse } from "next/server";
import { ARD_RESPONSE_HEADERS, buildArdManifest } from "@/lib/ardManifest";
import { getBaseUrl } from "@/lib/site";

/**
 * Agentic Resource Discovery 매니페스트(ARD v0.91 §5.1). robots.txt 의 `Agentmap:`
 * 과 `Link: rel="ard"` 헤더가 이 주소를 가리킨다. 내용은 src/lib/ardManifest.ts.
 */
export function GET() {
  return NextResponse.json(buildArdManifest(getBaseUrl()), {
    headers: ARD_RESPONSE_HEADERS,
  });
}
