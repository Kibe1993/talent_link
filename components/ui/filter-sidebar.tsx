"use client";

import { useState } from "react";
import { Filter, X } from "lucide-react";
import { availabilities } from "@/lib/marketplace/types";
import { categories, counties, fieldsFor, qualifications } from "@/lib/marketplace/catalog";
import { Button } from "./button";
import { Input } from "./input";
import { Select } from "./select";
import styles from "./filter-sidebar.module.css";

export type FilterValues = {
  q: string;
  category: string;
  field: string;
  qualification: string;
  county: string;
  availability: string;
};

export type FilterSidebarProps = {
  values: FilterValues;
  action: string;
};

export function FilterSidebar({ values, action }: FilterSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [category, setCategory] = useState(values.category);
  const fields = category ? fieldsFor(category) : categories.flatMap((item) => item.fields);

  const filterContent = (
    <form className={styles.form} action={action}>
      <Input
        label="Keyword search"
        name="q"
        defaultValue={values.q}
        placeholder="Search by name, skill, or role"
      />
      <Select
        label="Category"
        name="category"
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        options={[{ value: "", label: "Any category" }, ...categories.map((item) => ({ value: item.id, label: item.title }))]}
      />
      <Select
        label="Field"
        name="field"
        key={`${category}-${values.field}`}
        defaultValue={fields.some((item) => item.name === values.field) ? values.field : ""}
        options={[{ value: "", label: "Any field" }, ...fields.map((item) => ({ value: item.name, label: item.name }))]}
      />
      <Select
        label="Education level"
        name="qualification"
        defaultValue={values.qualification}
        options={[{ value: "", label: "Any education" }, ...qualifications.map((item) => ({ value: item, label: item }))]}
      />
      <Select
        label="County"
        name="county"
        defaultValue={values.county}
        options={[{ value: "", label: "Any county" }, ...counties.map((item) => ({ value: item, label: item }))]}
      />
      <Select
        label="Availability"
        name="availability"
        defaultValue={values.availability}
        options={[{ value: "", label: "Any availability" }, ...availabilities.map((item) => ({ value: item, label: item }))]}
      />
      <div className={styles.actions}>
        <Button type="submit" fullWidth>
          Apply filters
        </Button>
        <a href={action} className={styles.clearLink}>
          Clear all filters
        </a>
      </div>
    </form>
  );

  return (
    <>
      <button
        className={styles.mobileToggle}
        onClick={() => setMobileOpen(true)}
        aria-label="Open filters"
      >
        <Filter size={18} aria-hidden="true" />
        Filters
      </button>
      <aside className={styles.sidebar} aria-label="Search filters">
        <div className={styles.sidebarHeader}>
          <h2 className={styles.title}>Filters</h2>
          <button
            className={styles.closeButton}
            onClick={() => setMobileOpen(false)}
            aria-label="Close filters"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {filterContent}
      </aside>
      {mobileOpen ? (
        <div className={styles.mobileOverlay}>
          <div className={styles.mobilePanel}>
            <div className={styles.mobileHeader}>
              <h2 className={styles.title}>Filters</h2>
              <button
                className={styles.closeButton}
                onClick={() => setMobileOpen(false)}
                aria-label="Close filters"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            {filterContent}
          </div>
        </div>
      ) : null}
    </>
  );
}