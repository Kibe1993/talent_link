export function buildPaginationHrefs(
  searchParams: Record<string, string | undefined>,
  page: number,
  hasMore: boolean,
): { prevHref: string | null; nextHref: string | null } {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key !== "page" && value !== undefined) {
      params.set(key, value);
    }
  }

  let prevHref: string | null = null;
  if (page > 1) {
    params.set("page", String(page - 1));
    prevHref = `?${params.toString()}`;
  }

  let nextHref: string | null = null;
  if (hasMore) {
    params.set("page", String(page + 1));
    nextHref = `?${params.toString()}`;
  }

  return { prevHref, nextHref };
}