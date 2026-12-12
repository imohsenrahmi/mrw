import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "MR Workspace | مدیریت هوشمند کار و تیم",
  description: "فضای یکپارچه برای برنامه‌ریزی پروژه‌ها، مدیریت وظایف، همکاری تیمی و گزارش‌گیری.",
  applicationName: "MR Workspace",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
