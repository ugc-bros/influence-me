import { useId } from "react";

export type SocialPlatform = "tiktok" | "instagram" | "youtube" | "facebook";

/**
 * Official-proportion vector brand marks for TikTok, Instagram, YouTube, and Facebook.
 * Uses unique SVG gradient IDs so multiple instances render cleanly on the same page.
 */
export function PlatformMark({
  platform,
  size = 20,
}: {
  platform: SocialPlatform;
  size?: number;
}) {
  const uid = useId().replace(/:/g, "");

  if (platform === "tiktok") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect width="24" height="24" rx="6.5" fill="#11131C" />
        {/* Cyan left offset layer */}
        <path
          d="M15.4 5.4c.7.9 1.6 1.5 2.7 1.7v2.4a6.4 6.4 0 0 1-3.3-1v5.6a4.7 4.7 0 1 1-4-4.6v2.5a2.2 2.2 0 1 0 1.6 2.1V5.4h3Z"
          fill="#25F4EE"
          transform="translate(-0.7 -0.45)"
        />
        {/* Magenta right offset layer */}
        <path
          d="M15.4 5.4c.7.9 1.6 1.5 2.7 1.7v2.4a6.4 6.4 0 0 1-3.3-1v5.6a4.7 4.7 0 1 1-4-4.6v2.5a2.2 2.2 0 1 0 1.6 2.1V5.4h3Z"
          fill="#FE2C55"
          transform="translate(0.7 0.45)"
        />
        {/* Crisp white main note */}
        <path
          d="M15.4 5.4c.7.9 1.6 1.5 2.7 1.7v2.4a6.4 6.4 0 0 1-3.3-1v5.6a4.7 4.7 0 1 1-4-4.6v2.5a2.2 2.2 0 1 0 1.6 2.1V5.4h3Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (platform === "instagram") {
    const gradId = `ig-${uid}`;
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient
            id={gradId}
            cx="26%"
            cy="104%"
            r="128%"
            fx="26%"
            fy="104%"
          >
            <stop offset="0%" stopColor="#FED373" />
            <stop offset="22%" stopColor="#F15245" />
            <stop offset="56%" stopColor="#D92E7F" />
            <stop offset="86%" stopColor="#9B36B7" />
            <stop offset="100%" stopColor="#515ECF" />
          </radialGradient>
        </defs>
        <rect width="24" height="24" rx="6.5" fill={`url(#${gradId})`} />
        <rect
          x="5.3"
          y="5.3"
          width="13.4"
          height="13.4"
          rx="4"
          stroke="#FFFFFF"
          strokeWidth="1.85"
        />
        <circle
          cx="12"
          cy="12"
          r="3.2"
          stroke="#FFFFFF"
          strokeWidth="1.85"
        />
        <circle cx="15.8" cy="8.2" r="1.05" fill="#FFFFFF" />
      </svg>
    );
  }

  if (platform === "youtube") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
      >
        <rect width="24" height="24" rx="6.5" fill="#FF0033" />
        <path
          d="M19.2 9.1c-.18-.68-.72-1.22-1.4-1.4C16.56 7.36 12 7.36 12 7.36s-4.56 0-5.8.34c-.68.18-1.22.72-1.4 1.4-.34 1.24-.34 3.84-.34 3.84s0 2.6.34 3.84c.18.68.72 1.22 1.4 1.4 1.24.34 5.8.34 5.8.34s4.56 0 5.8-.34c.68-.18 1.22-.72 1.4-1.4.34-1.24.34-3.84.34-3.84s0-2.6-.34-3.84Z"
          fill="#FF0033"
        />
        <path d="M9.8 15.2V8.8L15.6 12l-5.8 3.2Z" fill="#FFFFFF" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="6.5" fill="#1877F2" />
      <path
        d="M15.4 15.3l.45-2.95h-2.83v-1.92c0-.81.4-1.6 1.66-1.6H16V6.32s-1.17-.2-2.29-.2c-2.34 0-3.87 1.42-3.87 3.98v2.25H7.24v2.95h2.6V22h3.18v-6.7h2.38Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
