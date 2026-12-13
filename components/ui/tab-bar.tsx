"use client";

import styles from "./tab-bar.module.css";

export type Tab = {
  id: string;
  label: string;
  count?: number;
};

export type TabBarProps = {
  tabs: Tab[];
  active: string;
  onChange: (id: string) => void;
};

export function TabBar({ tabs, active, onChange }: TabBarProps) {
  return (
    <div className={styles.container} role="tablist">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={tab.id === active}
          className={[styles.tab, tab.id === active ? styles.active : ""].filter(Boolean).join(" ")}
          onClick={() => onChange(tab.id)}
        >
          <span>{tab.label}</span>
          {tab.count !== undefined ? <span className={styles.count}>{tab.count}</span> : null}
        </button>
      ))}
    </div>
  );
}