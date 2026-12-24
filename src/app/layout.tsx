import type { Metadata, Viewport } from "next";
import { GeistSans } from "geist/font/sans";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/theme";
import { SITE_URL } from "@/lib/mode";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "OrderFold: production paperwork from apparel order spreadsheets",
    template: "%s | OrderFold",
  },
  description:
    "Upload a custom apparel order spreadsheet and get purchasing lists, production worksheets, packing slips and bag labels with matching counts.",
  applicationName: "OrderFold",
  openGraph: { type: "website", siteName: "OrderFold", locale: "en_US" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#121317" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={GeistSans.variable} suppressHydrationWarning>
      <body>
        <a
          href="#main"
          className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:px-3 focus:py-2 focus:text-sm"
        >
          Skip to content
        </a>
        <ThemeProvider>
          {children}
          <Toaster
            position="bottom-right"
            toastOptions={{
              className: "!rounded-md !border-border !bg-card !text-foreground !text-sm",
            }}
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
