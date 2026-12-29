import Image from "next/image";
import styles from "./ui.module.css";

type LogoSize = "sm" | "md" | "lg";

const ICON_PX: Record<LogoSize, number> = {
  sm: 26,
  md: 32,
  lg: 37,
};

export function OnsetLogo({
  size = "md",
  className = "",
}: {
  size?: LogoSize;
  className?: string;
}) {
  const sizeClass =
    size === "sm" ? styles.logoSm : size === "lg" ? styles.logoLg : "";
  const px = ICON_PX[size];

  return (
    <span className={`${styles.logo} ${sizeClass} ${className}`.trim()}>
      <Image src="/onset.svg" width={px} height={px} alt="" />
      <span>Onset</span>
    </span>
  );
}
