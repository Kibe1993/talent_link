"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { SelectOption } from "@/components/ui/select";
import styles from "./admin-filters.module.css";

export type FilterField = {
  name: string;
  label: string;
  type: "search" | "select";
  options?: SelectOption[];
  placeholder?: string;
};

type AdminFiltersProps = {
  fields: FilterField[];
};

export function AdminFilters({ fields }: AdminFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function updateFilter(name: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(name, value);
    } else {
      params.delete(name);
    }
    params.delete("page");
    router.push(`?${params.toString()}`);
  }

  return (
    <div className={styles.filters}>
      {fields.map((field) => {
        const currentValue = searchParams.get(field.name) ?? "";
        if (field.type === "search") {
          return (
            <div key={field.name} className={styles.search}>
              <Input
                label={field.label}
                placeholder={field.placeholder ?? "Search..."}
                defaultValue={currentValue}
                onChange={(e) => updateFilter(field.name, e.target.value)}
              />
            </div>
          );
        }
        return (
          <div key={field.name} className={styles.select}>
            <Select
              label={field.label}
              defaultValue={currentValue}
              options={[{ value: "", label: "All" }, ...(field.options ?? [])]}
              onChange={(e) => updateFilter(field.name, e.target.value)}
            />
          </div>
        );
      })}
    </div>
  );
}