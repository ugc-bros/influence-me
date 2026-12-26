import Link from "next/link";
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  ReactNode,
} from "react";
import styles from "./ui.module.css";

export type ButtonVariant = "primary" | "secondary" | "ghost";
export type ButtonSize = "md" | "lg";
export type ButtonShape = "pill" | "rounded";

function buttonClasses(
  variant: ButtonVariant,
  size: ButtonSize,
  shape: ButtonShape = "pill",
  fullWidth?: boolean,
  className?: string,
) {
  const variantClass =
    variant === "primary"
      ? styles.buttonPrimary
      : variant === "secondary"
        ? styles.buttonSecondary
        : styles.buttonGhost;
  const sizeClass = size === "lg" ? styles.buttonLg : styles.buttonMd;
  const shapeClass = shape === "rounded" ? styles.buttonRounded : "";

  return [
    styles.button,
    variantClass,
    sizeClass,
    shapeClass,
    fullWidth ? styles.fullWidth : "",
    className ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function OnsetButton({
  variant = "primary",
  size = "md",
  shape = "pill",
  fullWidth,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  fullWidth?: boolean;
}) {
  return (
    <button
      {...props}
      className={buttonClasses(variant, size, shape, fullWidth, className)}
    >
      {children}
    </button>
  );
}

export function OnsetButtonLink({
  href,
  variant = "primary",
  size = "md",
  shape = "pill",
  fullWidth,
  className,
  children,
  ...props
}: Omit<ComponentProps<typeof Link>, "href" | "className"> & {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      {...props}
      className={buttonClasses(variant, size, shape, fullWidth, className)}
    >
      {children}
    </Link>
  );
}

export function ButtonAccentIcon({ children }: { children: ReactNode }) {
  return (
    <span className={styles.accentIcon} aria-hidden="true">
      {children}
    </span>
  );
}
