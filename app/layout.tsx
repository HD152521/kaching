import type { Metadata, Viewport } from "next";

import "./globals.css";

const TITLE = "월급 티커 · 월급 실시간 계산기";
const DESCRIPTION =
  "오늘 번 돈이 실시간으로 올라가는 걸 지켜보세요. 연봉·월급·시급으로 계산하는 실시간 수입, 퇴근 카운트다운, 월급날 D-day까지 한눈에.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "월급 티커",
  keywords: ["월급 계산기", "실시간 월급", "퇴근 카운트다운", "연봉 계산기", "시급 계산", "월급날"],
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    locale: "ko_KR",
    siteName: "월급 티커",
  },
  twitter: {
    card: "summary",
    title: TITLE,
    description: DESCRIPTION,
  },
  appleWebApp: {
    capable: true,
    title: "월급 티커",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#060a09",
};

/** 첫 페인트 전에 저장된 테마를 적용해 깜빡임 방지 */
const themeScript = `(function(){try{var s=JSON.parse(localStorage.getItem("salary-ticker:settings")||"null");var t=s&&s.theme;if(t==="light"||t==="neon"||t==="dark"){document.documentElement.dataset.theme=t;}}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
