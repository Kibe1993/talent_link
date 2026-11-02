import en from "@/messages/en.json";

export function t(key: string): string {
  const value = key.split(".").reduce<unknown>((current, part) => {
    if (typeof current !== "object" || current === null || !(part in current)) {
      return undefined;
    }
    return (current as Record<string, unknown>)[part];
  }, en);
  return typeof value === "string" ? value : key;
}
