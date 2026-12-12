import Link from "next/link";
import { Workflow } from "@/components/landing/Workflow";
import { ArrowRight, ArrowUpRight, ChevronDown } from "lucide-react";
import { SampleMarks, CampaignSnapshot } from "@/components/landing/Showcase";
import { TierBadge } from "@/components/UiBadges";
import { BRAND_PLANS, TIER_SPECS, WEEKLY_CYCLE } from "@/lib/domain";
import styles from "./home.module.css";

function Pricing() {
  return (
    <section id="pricing" className={styles.pricing} aria-labelledby="pricing-title">
      <h2 id="pricing-title">Plans for brands.</h2>
      <p>Sample monthly pricing in USD, plus a {TIER_SPECS.bronze.brandFeePct}% campaign fee. The demo takes no payments.</p>
      <ul className={styles.plans}>
        {BRAND_PLANS.map((plan) => (
          <li key={plan.name} className={plan.featured ? styles.featured : undefined}>
            <h3>{plan.name}</h3>
            <p><strong>{plan.priceUsd}</strong> {plan.cadence}</p>
            <p>{plan.summary}</p>
          </li>
        ))}
      </ul>
      <div className={styles.questions}>
        <details id="rates">
          <summary>What do creators charge? <ChevronDown aria-hidden="true" /></summary>
          <p>Classic UGC is priced per video. Canvas adds a bonus for every 1,000 verified views to a monthly base rate.</p>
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
      </div>
    </section>
  );
}

export default function HomePage() {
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
        <Pricing />
        <section className={styles.closer} aria-labelledby="closer-title">
          <h2 id="closer-title">What are you making next?</h2>
          <Link className={styles.primary} href="/brand">Create a brief <ArrowRight size={21} aria-hidden="true" /></Link>
        </section>
      </div>
    </div>
  );
}
