import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Special_Gothic } from "next/font/google";
import Footer from "@/components/site/Footer";
import Header from "@/components/site/Header";
import Stage from "@/components/site/stage/Stage";
import { photo } from "@/content/photo";
import "./main.css";

const gothic = Special_Gothic({ subsets: ["latin"], variable: "--font-gothic" });
const plex = IBM_Plex_Mono({ subsets: ["latin"], weight: "400", variable: "--font-plex" });

const title = "Will Chung | Former Army aviator turned product manager";
const description = "Former Army aviator turned product manager at Microsoft.";
const image = {
  url: "/og-home.jpg",
  width: 1200,
  height: 630,
  alt: `Former Army aviator turned product manager. Will Chung, Microsoft. ${photo.subject} at sunset. Photo by ${photo.by}.`,
};

export const metadata: Metadata = {
  metadataBase: new URL("https://www.willchung.io"),
  title,
  description,
  openGraph: {
    title,
    description,
    url: "https://www.willchung.io",
    siteName: "Will Chung",
    images: [image],
    locale: "en_US",
    type: "website",
  },
  twitter: { card: "summary_large_image", title, description, images: [image] },
};

export const viewport: Viewport = { themeColor: "#07090d", colorScheme: "dark" };

// Pages start in the static version. This runs before the first paint and turns motion on unless the visitor opted out.
const allowMotion = `matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.removeAttribute("data-still")`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-still="" className={`${gothic.variable} ${plex.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: allowMotion }} />
      </head>
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <Header />
        <Stage />
        <span id="main" className="anchor" tabIndex={-1} />
        {children}
        <Footer />
      </body>
    </html>
  );
}
