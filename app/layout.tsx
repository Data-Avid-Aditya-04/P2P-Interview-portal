import type { Metadata } from "next";
import "./globals.css";
import { auth } from "@/auth";
import { NavBar } from "@/components/NavBar";
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: "Peer Mock Interview — SSB",
  description: "Peer mock interview scheduling, live scoring, and rankings for Scaler School of Business",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-paper text-ink">
        <Providers>
          <NavBar user={session?.user ?? null} />
          <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-5 py-6 pb-16">
            {children}
          </main>
        </Providers>
      </body>
    </html>
  );
}
