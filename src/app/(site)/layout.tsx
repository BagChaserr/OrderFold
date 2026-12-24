import { SiteFooter, SiteHeader } from "@/components/site/chrome";
import { PageView } from "@/components/site/page-view";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter />
      <PageView />
    </>
  );
}
