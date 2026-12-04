import type { Internship } from "../internship/internshipService";

export type InternshipHistoryStatus = "all" | "completed" | "archived";
export type InternshipHistorySort = "newest" | "oldest" | "company";

export type InternshipHistoryRecord = Pick<
  Internship,
  "status" | "actualEndDate" | "startDate" | "endDate" | "company" | "position" | "department" | "location" | "description"
>;

export function internshipHistoryDate(internship: Pick<Internship, "actualEndDate" | "endDate">): string {
  return internship.actualEndDate ?? internship.endDate;
}

export function internshipHistoryDurationDays(internship: Pick<Internship, "startDate" | "actualEndDate" | "endDate">): number {
  const start = new Date(`${internship.startDate}T00:00:00.000Z`).getTime();
  const end = new Date(`${internshipHistoryDate(internship)}T00:00:00.000Z`).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 0;
  return Math.floor((end - start) / 86_400_000) + 1;
}

export function filterInternshipHistory<T extends InternshipHistoryRecord>(
  internships: T[],
  filters: {
    search: string;
    status: InternshipHistoryStatus;
    year: string;
    sort: InternshipHistorySort;
  }
): T[] {
  const search = filters.search.trim().toLocaleLowerCase();
  const result = internships.filter((internship) => {
    if (internship.status !== "completed" && internship.status !== "archived") return false;
    if (filters.status !== "all" && internship.status !== filters.status) return false;
    if (filters.year !== "all" && internshipHistoryDate(internship).slice(0, 4) !== filters.year) return false;
    if (!search) return true;
    return [
      internship.company,
      internship.position,
      internship.department,
      internship.location,
      internship.description
    ].some((value) => value.toLocaleLowerCase().includes(search));
  });

  return result.sort((left, right) => {
    if (filters.sort === "company") {
      return left.company.localeCompare(right.company)
        || left.position.localeCompare(right.position)
        || internshipHistoryDate(right).localeCompare(internshipHistoryDate(left));
    }
    return filters.sort === "newest"
      ? internshipHistoryDate(right).localeCompare(internshipHistoryDate(left))
      : internshipHistoryDate(left).localeCompare(internshipHistoryDate(right));
  });
}
