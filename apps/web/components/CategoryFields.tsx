"use client";

import { useState } from "react";
import { categories, fieldsFor } from "@/lib/marketplace/catalog";
import { t } from "@/lib/messages";

export function CategoryFields({ category, field }: { category?: string; field?: string }) {
  const initial = categories.some((item) => item.id === category) ? category! : categories[0].id;
  const [current, setCurrent] = useState(initial);
  const fields = fieldsFor(current);
  const fieldValue = fields.some((item) => item.name === field) ? field : fields[0]?.name;

  return (
    <>
      <label>
        {t("profile.category")}
        <select name="category" value={current} onChange={(event) => setCurrent(event.target.value)}>
          {categories.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("profile.field")}
        <select name="field" key={`${current}-${fieldValue}`} defaultValue={fieldValue}>
          {fields.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}
