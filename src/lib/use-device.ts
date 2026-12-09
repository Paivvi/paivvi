"use client";

import { useEffect, useState } from "react";

export type DeviceKind = "ios" | "android" | "desktop" | "unknown";

export function detectDevice(): DeviceKind {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent;
  const platform = navigator.platform;
  const touchPoints = navigator.maxTouchPoints ?? 0;

  if (/iPad|iPhone|iPod/i.test(ua) || (platform === "MacIntel" && touchPoints > 1)) {
    return "ios";
  }
  if (/Android/i.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return "desktop";
  return "unknown";
}

export function useDevice(): DeviceKind {
  const [device, setDevice] = useState<DeviceKind>("unknown");

  useEffect(() => {
    setDevice(detectDevice());
  }, []);

  return device;
}
