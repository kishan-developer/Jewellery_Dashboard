import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { DashboardShell } from "@/components/DashboardShell";
import { site } from "@store/lib/site";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: `${site.name} Dashboard`, template: `%s | ${site.name} Dashboard` },
  description: `Jewellery management dashboard for ${site.name}.`,
};

import { StoreProvider } from "@/store/StoreProvider";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} h-full antialiased`}>
      <body suppressHydrationWarning className="flex min-h-full flex-col lg:flex-row">
        <StoreProvider>
          <DashboardShell>{children}</DashboardShell>
        </StoreProvider>
      </body>
    </html>
  );
}
