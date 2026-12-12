"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Pause, RotateCw } from "lucide-react";
import styles from "./Showcase.module.css";

export function Motion({ label, children }: { label: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!root.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div className={styles.motion} ref={root} data-running={visible && !paused}>
      {children}
      <button className={styles.pause} type="button" onClick={() => setPaused(!paused)}
        aria-label={`${paused ? "Resume" : "Pause"} ${label} animation`}>
        {paused ? <RotateCw size={15} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
      </button>
    </div>
  );
}
