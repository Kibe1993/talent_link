import { Award } from "lucide-react";
import { Badge } from "./badge";

export type PremiumCategory = "none" | "bronze" | "silver" | "gold";

export type PremiumChipProps = {
  category: PremiumCategory;
};

export function PremiumChip({ category }: PremiumChipProps) {
  if (category === "none") return null;
  return (
    <Badge tone={category === "gold" ? "copper" : category === "silver" ? "info" : "neutral"} icon={Award}>
      {category.charAt(0).toUpperCase() + category.slice(1)}
    </Badge>
  );
}