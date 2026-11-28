"use client";

import { useState } from "react";
import { availabilities } from "@/lib/marketplace/types";
import { categories, counties, fieldsFor, qualifications } from "@/lib/marketplace/catalog";
import { t } from "@/lib/messages";
import styles from "@/app/hire/hire.module.css";

export function HireFilters({
  q,
  category,
  field,
  qualification,
  county,
  availability,
}: {
  q: string;
  category: string;
  field: string;
  qualification: string;
  county: string;
  availability: string;
}) {
  const [current, setCurrent] = useState(category);
  const fields = current ? fieldsFor(current) : categories.flatMap((item) => item.fields);

  return (
    <form className={styles.filters} action="/hire">
      <label>
        {t("hire.keyword")}
        <input name="q" defaultValue={q} placeholder={t("hire.keywordPlaceholder")} />
      </label>
      <label>
        {t("hire.category")}
        <select
          name="category"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
        >
          <option value="">{t("hire.any")}</option>
          {categories.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("hire.field")}
        <select name="field" key={`${current}-${field}`} defaultValue={fields.some((item) => item.name === field) ? field : ""}>
          <option value="">{t("hire.any")}</option>
          {fields.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t("hire.qualification")}
        <select name="qualification" defaultValue={qualification}>
          <option value="">{t("hire.any")}</option>
          {qualifications.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        {t("hire.county")}
        <select name="county" defaultValue={county}>
          <option value="">{t("hire.any")}</option>
          {counties.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </label>
      <label>
        {t("profile.availability")}
        <select name="availability" defaultValue={availability}>
          <option value="">{t("hire.any")}</option>
          {availabilities.map((item) => <option key={item} value={item}>{t(`profile.availabilityOptions.${item}`)}</option>)}
        </select>
      </label>
      <button type="submit">{t("hire.search")}</button>
    </form>
  );
}
