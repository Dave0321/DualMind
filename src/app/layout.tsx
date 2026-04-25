import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "AML Shield | Compliance OS",
  description: "Advanced Anti-Money Laundering Detection System",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div style={{ display: 'flex' }}>
          <Sidebar />
          <main style={{ 
            flex: 1, 
            marginLeft: '260px', 
            minHeight: '100vh',
            padding: '40px'
          }}>
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
