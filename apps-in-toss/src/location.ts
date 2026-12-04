import {
  Accuracy,
  Device,
  GetCurrentLocationPermissionError,
} from "@apps-in-toss/web-framework";

export type LocationResult =
  | { ok: true; lat: number; lng: number }
  | { ok: false; reason: "denied" | "unavailable" };

const PERMISSION_CODES = new Set([
  "PERMISSION_DENIED",
  "OS_PERMISSION_DENIED",
  "NOT_ALLOWED",
]);

/**
 * 현재 위치를 한 번 가져온다. 토스 앱에서는 SDK 의 Device.getLocation 이 권한
 * 동의 창을 띄운다. 공식 문서 "Device.getLocation" 의 오류 처리를 따른다.
 * 사용자가 거부해도 앱은 계속 쓸 수 있어야 하므로(비게임 출시 가이드) 던지지
 * 않고 결과로 돌려준다.
 */
export async function getCurrentPosition(): Promise<LocationResult> {
  try {
    const location = await Device.getLocation({ accuracy: Accuracy.Balanced });
    return {
      ok: true,
      lat: location.coords.latitude,
      lng: location.coords.longitude,
    };
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (
      error instanceof GetCurrentLocationPermissionError ||
      (typeof code === "string" && PERMISSION_CODES.has(code))
    ) {
      return { ok: false, reason: "denied" };
    }
    return { ok: false, reason: "unavailable" };
  }
}
