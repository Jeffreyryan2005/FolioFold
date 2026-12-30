import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FolioFold — Zine, Booklet & Risograph Imposition Studio",
  description:
    "Design, prove, fold in 3D, and export print-ready duplex zines and booklets with exact creep compensation and two-ink plate separation. Built on AWS Amplify Gen 3.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;1,400&family=IBM+Plex+Sans:wght@400;500;600;700&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400;1,6..72,600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased selection:bg-[#C94322] selection:text-[#FBF8F1]">
        {children}
      </body>
    </html>
  );
}
