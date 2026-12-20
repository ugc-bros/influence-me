"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import styles from "./OnsetSelect.module.css";

type SelectProps<T extends string> = {
  id: string;
  label: string;
  value: T;
  options: readonly { value: T; label: string; detail?: string }[];
  onChange: (value: T) => void;
  variant?: "field" | "filter" | "pill";
};

export function OnsetSelect<T extends string>({
  id, label, value, options, onChange, variant = "field",
}: SelectProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef({ text: "", time: 0 });
  const [cursor, setCursor] = useState<number | null>(null);
  const [above, setAbove] = useState(false);
  const open = cursor !== null;
  const selected = Math.max(0, options.findIndex((item) => item.value === value));
  const listId = id + "-options";

  function show(index: number) {
    const bounds = root.current!.getBoundingClientRect();
    const below = window.innerHeight - bounds.bottom;
    setAbove(below < Math.min(270, options.length * 50 + 26) && bounds.top > below);
    setCursor(index);
  }

  function choose(index: number) {
    search.current = { text: "", time: 0 };
    onChange(options[index].value);
    setCursor(null);
  }

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setCursor(null);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);

  useEffect(() => {
    if (cursor === null) return;
    const menu = list.current!;
    const item = menu.children[cursor] as HTMLElement;
    if (item.offsetTop < menu.scrollTop) menu.scrollTop = item.offsetTop;
    const end = item.offsetTop + item.offsetHeight;
    if (end > menu.scrollTop + menu.clientHeight) menu.scrollTop = end - menu.clientHeight;
  }, [cursor]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const last = options.length - 1;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        const delta = event.key === "ArrowDown" ? 1 : -1;
        show(Math.max(0, Math.min(last, (cursor ?? selected) + delta)));
        break;
      }
      case "Home": show(0); break;
      case "End": show(last); break;
      case "Escape":
        if (!open) return;
        setCursor(null);
        break;
      case "Tab":
        if (open) choose(cursor);
        return;
      case " ":
      case "Enter":
        if (open) choose(cursor);
        else show(selected);
        break;
      default: {
        if (event.key.length !== 1 || event.ctrlKey || event.metaKey || event.altKey) return;
        const now = Date.now();
        const key = event.key.toLowerCase();
        const prefix = now - search.current.time < 650 ? search.current.text + key : key;
        search.current = { text: prefix, time: now };
        const match = options.findIndex((item) => item.label.toLowerCase().startsWith(prefix));
        if (match !== -1) show(match);
      }
    }
    event.preventDefault();
  }

  return (
    <div ref={root} className={styles.control} data-variant={variant}>
      <button type="button" id={id} role="combobox" aria-label={label}
        aria-controls={listId} aria-expanded={open} aria-haspopup="listbox"
        aria-activedescendant={open ? listId + "-" + cursor : undefined}
        onKeyDown={navigate} onBlur={() => setCursor(null)}
        onClick={(event) => {
          event.currentTarget.focus({ preventScroll: true });
          if (open) setCursor(null);
          else show(selected);
        }}>
        <span>{options[selected].label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <ul ref={list} id={listId} role="listbox" aria-label={label} hidden={!open} inert={!open}
        data-above={above} onMouseDown={(event) => event.preventDefault()}>
        {options.map((option, index) => (
          <li key={option.value} role="option" id={listId + "-" + index}
            aria-selected={index === selected} data-active={cursor === index}
            onClick={() => choose(index)}>
            <span>{option.label}</span>
            {option.detail && <small>{option.detail}</small>}
            {index === selected && <Check size={16} strokeWidth={2.6} aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
