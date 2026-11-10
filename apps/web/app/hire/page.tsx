import { TalentCard } from "@/components/TalentCard";
import { HireFilters } from "@/components/HireFilters";
import shell from "@/components/shell.module.css";
import { one } from "@/lib/marketplace/params";
import { searchTalent } from "@/lib/marketplace/queries";
import { t } from "@/lib/messages";
import styles from "./hire.module.css";

export const dynamic = "force-dynamic";

export default async function HirePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = {
    q: one(params.q),
    category: one(params.category),
    field: one(params.field),
    qualification: one(params.qualification),
    county: one(params.county),
  };
  const people = await searchTalent(query);

  return (
    <div className={shell.page}>
      <h1 className={shell.title}>{t("hire.title")}</h1>
      <p className={shell.lead}>{t("hire.lead")}</p>
      <HireFilters {...query} />
      <p className={styles.count}>
        {people.length === 1 ? `1 ${t("hire.one")}` : `${people.length} ${t("hire.count")}`}
      </p>
      {people.length === 0 ? (
        <p className={shell.note}>{t("hire.empty")}</p>
      ) : (
        <div className={styles.grid}>
          {people.map((person) => (
            <TalentCard key={person.id} person={person} />
          ))}
        </div>
      )}
    </div>
  );
}
