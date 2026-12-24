import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PropClose AI | Real Estate AI Sales Agent",
  description:
    "Autonomous WhatsApp sales & scheduling agent for real estate brokers",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#090D16] text-[#F8FAFC]">
        {children}
      </body>
    </html>
  );
}
