import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { Footer } from "@/presentation/components/Footer";
import { Header } from "@/presentation/components/Header";
import { Providers } from "@/presentation/providers/Providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Khena", template: "%s | Khena" },
  description: "Khena",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${geistSans.variable} antialiased`}>
      <body className="flex min-h-screen flex-col bg-white text-stone-900">
        <Providers>
          <Header />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
