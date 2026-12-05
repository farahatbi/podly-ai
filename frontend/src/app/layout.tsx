import type { Metadata } from "next";
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Podly AI — Assistant Podcasts & Musique",
  description:
    "Assistant IA conversationnel pour trouver des podcasts et de la musique adaptés à vos envies.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr" className="dark">
      <body className="bg-midnight text-softwhite font-sans antialiased selection:bg-cyan-electric/25 selection:text-softwhite overflow-x-hidden">
        <div
          className="pointer-events-none fixed inset-0 overflow-hidden z-0"
          aria-hidden="true"
        >
          <div className="absolute -top-40 left-1/4 h-[460px] w-[460px] rounded-full bg-cyan-electric/[0.06] blur-[130px]" />
          <div className="absolute bottom-0 right-1/4 h-[420px] w-[420px] rounded-full bg-mint/[0.04] blur-[130px]" />
        </div>
        <div className="relative z-10 min-h-screen">{children}</div>
      </body>
    </html>
  );
}
