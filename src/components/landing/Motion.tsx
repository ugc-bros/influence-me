"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import styles from "./Showcase.module.css";

// Observe each graphic separately so stacked cards start as they scroll into view.
export function Motion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.motion} ref={root} data-running={visible}>
      {children}
    </div>
  );
}
