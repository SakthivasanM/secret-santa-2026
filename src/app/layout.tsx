import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Playfair_Display,
  JetBrains_Mono,
} from "next/font/google";
import { Toaster } from "sonner";
import { getAppUrl } from "@/lib/env";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  display: "swap",
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

const APP_TITLE = "Secret Santa 2026 | Dev Team Christmas Portal";
const APP_DESCRIPTION =
  "A secure, festive 5-day Secret Santa game portal for our Development Team — private assignments, daily challenges, anonymous clues, gift tracking, and live automatic reveal.";
const OG_IMAGE_ALT =
  "Secret Santa 2026 — Development Team 5-Day Christmas Exchange Portal";

export const metadata: Metadata = {
  metadataBase: new URL(getAppUrl()),
  title: {
    default: APP_TITLE,
    template: "%s | Secret Santa 2026",
  },
  description: APP_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "Secret Santa 2026",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: OG_IMAGE_ALT,
        type: "image/jpeg",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: APP_TITLE,
    description: APP_DESCRIPTION,
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: OG_IMAGE_ALT,
      },
    ],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${playfair.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#F3F4F6] text-[#101827] selection:bg-[#B91C31]/15 selection:text-[#B91C31]">
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              borderRadius: "12px",
              border: "1px solid rgba(214, 168, 75, 0.3)",
            },
          }}
        />
      </body>
    </html>
  );
}
