export const dynamic = "force-static";
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "월급 티커 · 월급 실시간 계산기",
    short_name: "월급 티커",
    description: "오늘 번 돈을 실시간으로 확인하고 퇴근까지 카운트다운하세요.",
    lang: "ko",
    start_url: "/",
    display: "standalone",
    background_color: "#060a09",
    theme_color: "#060a09",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
