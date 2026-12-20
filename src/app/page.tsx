import Link from "next/link";
import { cookies, headers } from "next/headers";
import { displayCurrency } from "@/lib/markets";
import { BrandPricing } from "@/components/landing/BrandPricing";
import { Workflow } from "@/components/landing/Workflow";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { SampleMarks, CampaignSnapshot } from "@/components/landing/Showcase";
import { TierBadge } from "@/components/UiBadges";
import { TIER_SPECS, WEEKLY_CYCLE } from "@/lib/domain";
import styles from "./home.module.css";

function Questions() {
  return (
    <section className={styles.questions} aria-label="Frequently asked questions">
      <details>
        <summary>What counts as an active campaign? <ChevronDown aria-hidden="true" /></summary>
        <p>Each active contract with a creator counts as one campaign. With Basic you can run three contracts at once, even with the same creator. An open listing is a brief that creators can apply to.</p>
      </details>
      <details id="rates">
        <summary>What do creators charge? <ChevronDown aria-hidden="true" /></summary>
        <p>These sample rates are in USD. Classic UGC is priced per video. Canvas adds a bonus for every 1,000 verified views to a monthly base rate.</p>
        <ul className={styles.tiers}>
          {Object.values(TIER_SPECS).map((tier) => (
            <li key={tier.tier}>
              <TierBadge tier={tier.tier} />
              <p><strong>${tier.ugcStandardUsd} / video</strong> ({tier.ugcBandUsd})</p>
              <p>Canvas from ${tier.canvasBaseUsd} / month + ${tier.canvasCpmUsd.toFixed(2)} per 1,000 views</p>
              <p>Creator fee · {tier.creatorFeePct}%</p>
              <p>{tier.requirement}</p>
            </li>
          ))}
        </ul>
      </details>
      <details id="cycle">
        <summary>How would weekly payments work? <ChevronDown aria-hidden="true" /></summary>
        <p>This is an example payment schedule. No funds move in the demo.</p>
        <ol className={styles.schedule}>
          {WEEKLY_CYCLE.map((step) => (
            <li key={step.day}><strong>{step.day}</strong>{step.label}</li>
          ))}
        </ol>
      </details>
      <details>
        <summary>Can I try the creator side? <ChevronDown aria-hidden="true" /></summary>
        <p>Yes. <Link href="/demo/creator">Open the creator demo</Link> to see the brand’s notes, submit a revision and switch roles without an account.</p>
      </details>
    </section>
  );
}

export default async function HomePage() {
  const [requestHeaders, preferences] = await Promise.all([headers(), cookies()]);
  const currency = displayCurrency(
    preferences.get("onset-currency")?.value,
    requestHeaders.get("cloudfront-viewer-country") || requestHeaders.get("x-vercel-ip-country") || requestHeaders.get("cf-ipcountry"),
    requestHeaders.get("accept-language"),
  );
  return (
    <div className={styles.home}>
      <section aria-labelledby="hero-title" className={styles.hero}>
        <h1 id="hero-title">
          Find the right{" "}<br className={styles.compact} />
          creators{" "}<br className={styles.wide} />
          and take{" "}<br className={styles.compact} />
          your campaign{" "}<br />
          from brief to final cut<span>.</span>
        </h1>
        <p className={styles.lede}>
          Create a UGC brief from a product link, find creators who fit your brand,
          and compare video revisions side by side.
        </p>
        <div className={styles.actions}>
          <p>For brands and agencies</p>
          <Link href="/demo/brand" className={styles.primary}>Try as brand <ArrowRight size={21} aria-hidden="true" /></Link>
          <p>No sign-up needed. <Link href="/demo/creator">Try as creator <ArrowUpRight size={16} aria-hidden="true" /></Link></p>
        </div>
        <SampleMarks />
      </section>
      <CampaignSnapshot />
      <div className={styles.content}>
        <Workflow />
        <section id="pricing" className={styles.pricing} aria-labelledby="pricing-title">
          <h2 id="pricing-title">Plans for brands.</h2>
          <BrandPricing initialCurrency={currency} />
        </section>
        <Questions />
        <section className={styles.closer} aria-labelledby="closer-title">
          <h2 id="closer-title">What are you making next?</h2>
          <Link className={styles.primary} href="/brand">Create a brief <ArrowRight size={21} aria-hidden="true" /></Link>
        </section>
      </div>
    </div>
  );
}
