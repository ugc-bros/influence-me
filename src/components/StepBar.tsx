import styles from "./steps.module.css";

/** How far along the steps are. */
export function StepBar({ names, index }: { names: string[]; index: number }) {
  return (
    <ol className="flex gap-1.5" aria-label="Steps">
      {names.map((name, i) => (
        <li
          key={name}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
          aria-current={i === index ? "step" : undefined}
        >
          <span className="sr-only">{name}</span>
          <span
            className={`block h-full origin-left rounded-full bg-action ${styles.fill}`}
            style={{ transform: `scaleX(${i < index ? 1 : i === index ? 0.5 : 0})` }}
          />
        </li>
      ))}
    </ol>
  );
}
