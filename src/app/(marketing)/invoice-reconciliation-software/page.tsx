import { landingPages } from "@/content/seo/landing-pages";
import { canonicalMetadata, SeoLandingPage } from "@/content/seo/seo-components";

const basePage = landingPages["invoice-reconciliation-software"];
const page = {
  ...basePage,
  audience:
    "Bookkeepers, accounting firms, and small finance teams that reconcile incoming customer payments every week or month.",
  cta: "Upload invoice and payment files free",
};

export const metadata = canonicalMetadata(page.metaTitle, page.description, `/${page.slug}`);
export default function Page() { return <SeoLandingPage page={page} />; }
