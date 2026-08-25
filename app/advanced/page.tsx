import { MarketScanApp } from "../components/market-scan-app";
import { SiteHeader } from "../components/site-header";
import { runMarketScan } from "../services/scan-service";

export default async function AdvancedPage() {
  const initialResult = await runMarketScan({ company: "Northstar Commerce", keywords: "", days: 3 });
  return <div className="advanced-page"><SiteHeader /><MarketScanApp initialResult={initialResult} /></div>;
}
