import { ArrowRight } from "lucide-react";
import { ButtonAccentIcon, OnsetButtonLink } from "@/components/ui";
import styles from "./portfolio.module.css";

export default function ProfileNotFound() {
  return (
    <div className={styles.notFoundWrap}>
      <section className={styles.notFoundCard}>
        <h1>Profile unavailable</h1>
        <p>This link doesn’t lead to a public portfolio.</p>
        <div>
          <OnsetButtonLink
            href="/creators"
            variant="primary"
            transitionTypes={["nav-back"]}
          >
            <span>Browse creators</span>
            <ButtonAccentIcon>
              <ArrowRight size={16} />
            </ButtonAccentIcon>
          </OnsetButtonLink>
        </div>
      </section>
    </div>
  );
}
