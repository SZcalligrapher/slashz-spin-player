import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://inhau.co/tes"),
  title: "滔搏陀螺",
  description: "一个干净影棚里的互动 3D 陀螺，挥一下就开转。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
  openGraph: {
    title: "滔搏陀螺",
    description: "按住、甩动、开转。一个玩梗的互动 3D 陀螺网站。",
    images: ["/og.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "滔搏陀螺",
    description: "按住、甩动、开转。一个玩梗的互动 3D 陀螺网站。",
    images: ["/og.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
