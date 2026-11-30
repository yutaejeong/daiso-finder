import assert from "node:assert/strict";
import { test } from "node:test";

const { classifyInstallPlatform } = await import("@/lib/pwaInstall.ts");

const UA = {
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneKakao:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0",
  ipadDesktopMode:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  android:
    "Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  windowsChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

test("classifies install platforms from the user agent", () => {
  assert.equal(classifyInstallPlatform(UA.iphoneSafari, 5), "ios-safari");
  assert.equal(classifyInstallPlatform(UA.iphoneChrome, 5), "ios-other");
  assert.equal(classifyInstallPlatform(UA.iphoneKakao, 5), "ios-other");
  assert.equal(classifyInstallPlatform(UA.android, 5), "android");
  assert.equal(classifyInstallPlatform(UA.windowsChrome, 0), "desktop");
});

test("iPadOS Safari reporting a Mac user agent still counts as iOS", () => {
  assert.equal(classifyInstallPlatform(UA.ipadDesktopMode, 5), "ios-safari");
  // 진짜 맥(터치 없음)은 데스크톱이다.
  assert.equal(classifyInstallPlatform(UA.ipadDesktopMode, 0), "desktop");
});
