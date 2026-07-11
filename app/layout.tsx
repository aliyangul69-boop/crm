import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import { ToastProvider } from "@/components/Toast";

export const metadata: Metadata = {
  title: "WhatsApp CRM",
  description: "Personal WhatsApp automation dashboard",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <div className="flex h-screen w-screen overflow-hidden bg-canvas">
            <Sidebar />
            <main className="flex-1 overflow-y-auto scroll-smooth-touch">{children}</main>
          </div>
        </ToastProvider>
      </body>
    </html>
  );
}
