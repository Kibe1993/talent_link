"use client";

import { useState, type KeyboardEvent } from "react";
import styles from "./location-input.module.css";

export type LocationInputProps = {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  max?: number;
  label?: string;
};

function tokenize(input: string): string[] {
  return input
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function LocationInput({ values, onChange, placeholder = "Type a location and press Enter or comma", max = 8, label = "Preferred locations" }: LocationInputProps) {
  const [draft, setDraft] = useState("");

  const allTags = values.slice(0, max);

  function commitDraft() {
    const tokens = tokenize(draft);
    if (tokens.length === 0) return;
    const seen = new Set(allTags.map((t) => t.toLowerCase()));
    const merged = [...allTags];
    for (const token of tokens) {
      const key = token.toLowerCase();
      if (!seen.has(key) && merged.length < max) {
        seen.add(key);
        merged.push(token);
      }
    }
    if (merged.length !== allTags.length) {
      onChange(merged);
    }
    setDraft("");
  }

  function removeTag(index: number) {
    onChange(allTags.filter((_, i) => i !== index));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitDraft();
    } else if (event.key === "Backspace" && draft === "" && allTags.length > 0) {
      removeTag(allTags.length - 1);
    }
  }

  function handleBlur() {
    if (draft.trim()) {
      commitDraft();
    }
  }

  return (
    <div className={styles.wrap}>
      <span className={styles.label}>{label}</span>
      <div className={styles.field}>
        {allTags.map((tag, index) => (
          <span key={`${tag}-${index}`} className={styles.tag}>
            {tag}
            <button type="button" className={styles.remove} onClick={() => removeTag(index)} aria-label={`Remove ${tag}`}>×</button>
          </span>
        ))}
        <input
          className={styles.input}
          value={draft}
          placeholder={allTags.length >= max ? "Maximum locations reached" : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
          disabled={allTags.length >= max}
        />
      </div>
    </div>
  );
}