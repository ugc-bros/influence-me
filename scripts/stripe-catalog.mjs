// Offline preview only. A Stripe product must be matched before creating a price.
import { pathToFileURL } from "node:url";
import { BRAND_PLANS, planPrice } from "../src/lib/domain.ts";

export function stripeCatalog() {
  return BRAND_PLANS.flatMap(plan => [1, 6, 12].map(months => {
    function minorUnits(currency) {
      const { total } = planPrice(plan, currency, months);
      if (!Number.isSafeInteger(total) || total <= 0) throw new Error("Expected a whole subscription price");
      return total * 100;
    }
    return {
      plan: plan.name,
      price: {
        lookup_key: `onset_${plan.name.toLowerCase()}_${months}m`,
        recurring: { interval: "month", interval_count: months },
        currency: "usd",
        unit_amount: minorUnits("USD"),
        currency_options: { mxn: { unit_amount: minorUnits("MXN"), tax_behavior: "inclusive" } },
      },
    };
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(stripeCatalog(), null, 2));
}
