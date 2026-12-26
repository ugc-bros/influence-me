export function OnsetMark({
  size = 28,
  tone = "light",
  className,
}: {
  size?: number;
  tone?: "light" | "dark";
  className?: string;
}) {
  const topArc = tone === "dark" ? "#4E72FF" : "#2948E8";
  const bottomArc = tone === "dark" ? "#FFFFFF" : "#171C37";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g transform="rotate(-35 24 24)">
        <path
          d="M1.1 22a23 23 0 0 1 45.8 0H35a11.18 11.18 0 0 0-22 0Z"
          fill={topArc}
        />
        <path
          d="M46.9 26a23 23 0 0 1-45.8 0H13a11.18 11.18 0 0 0 22 0Z"
          fill={bottomArc}
        />
      </g>
    </svg>
  );
}
