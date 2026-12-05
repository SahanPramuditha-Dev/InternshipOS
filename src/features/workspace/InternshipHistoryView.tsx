import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AppSelect } from "../../app/AppSelect";
import type { Internship } from "../internship/internshipService";
import {
  filterInternshipHistory,
  internshipHistoryDate,
  internshipHistoryDurationDays,
  type InternshipHistorySort,
  type InternshipHistoryStatus
} from "./internshipHistory";

type HistoryViewMode = "cards" | "timeline" | "table";

export function InternshipHistoryView({
  internships,
  selectedInternshipId,
  hasNextPage,
  isFetchingNextPage,
  onLoadMore,
  onOpenDetails
}: {
  internships: Internship[];
  selectedInternshipId: string | null;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  onLoadMore: () => void;
  onOpenDetails: (internshipId: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<InternshipHistoryStatus>("all");
  const [year, setYear] = useState("all");
  const [sort, setSort] = useState<InternshipHistorySort>("newest");
  const [view, setView] = useState<HistoryViewMode>("cards");

  const history = internships.filter((internship) => internship.status === "completed" || internship.status === "archived");
  const years = Array.from(new Set(history.map((internship) => internshipHistoryDate(internship).slice(0, 4))))
    .filter((value) => /^\d{4}$/.test(value))
    .sort((left, right) => right.localeCompare(left));
  const filtered = useMemo(() => filterInternshipHistory(internships, { search, status, year, sort }), [internships, search, status, year, sort]);
  const completedCount = history.filter((internship) => internship.status === "completed").length;
  const archivedCount = history.filter((internship) => internship.status === "archived").length;
  const totalDuration = history.reduce((sum, internship) => sum + internshipHistoryDurationDays(internship), 0);

  return (
    <section className="internship-history" aria-labelledby="internship-history-heading">
      <header className="internship-history__header">
        <div>
          <h2 id="internship-history-heading" className="font-display text-xl font-semibold tracking-tight text-navy">Completed and archived placements</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Search by company, role, or completion year. Open a placement to review its saved workspace.</p>
        </div>
      </header>

      {history.length === 0 ? (
        <div className="internship-history__empty">
          <h3>{internships.length === 0 ? "No internships yet" : "No completed or archived internships loaded"}</h3>
          <p>{hasNextPage
            ? "Older placements may be on a later page. Load older internships to continue checking your history."
            : internships.length === 0
              ? "Add an internship to start building your placement history."
              : "Completed and archived placements will appear here. Active, upcoming, and cancelled records are not included."}</p>
          {hasNextPage && <button type="button" disabled={isFetchingNextPage} onClick={onLoadMore}>{isFetchingNextPage ? "Loading…" : "Load older internships"}</button>}
          <Link to="/internships">{internships.length === 0 ? "Go to My Internship to add one" : "Return to My Internship"}</Link>
        </div>
      ) : (
        <>
          <div className="internship-history__stats" aria-label="Loaded history summary">
            <HistoryStat label="Loaded placements" value={history.length} />
            <HistoryStat label="Completed" value={completedCount} />
            <HistoryStat label="Archived" value={archivedCount} />
            <HistoryStat label="Combined duration" value={`${totalDuration} days`} />
          </div>
          <p className="internship-history__coverage">
            Counts reflect {internships.length} loaded internship records. {hasNextPage ? "Load older internships to include additional history in these counts and search results." : "All internship records have been loaded."}
          </p>

          <div className="internship-history__controls">
            <label className="internship-history__search">
              <span>Search loaded history</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Company, role, department…" type="search" />
            </label>
            <label>
              <span>Status</span>
              <AppSelect value={status} onChange={(event) => {
                const value = event.target.value;
                if (value === "all" || value === "completed" || value === "archived") setStatus(value);
              }}>
                <option value="all">Completed and archived</option>
                <option value="completed">Completed</option>
                <option value="archived">Archived</option>
              </AppSelect>
            </label>
            <label>
              <span>Completion year</span>
              <AppSelect value={year} onChange={(event) => setYear(event.target.value)}>
                <option value="all">All years</option>
                {years.map((item) => <option key={item} value={item}>{item}</option>)}
              </AppSelect>
            </label>
            <label>
              <span>Sort by</span>
              <AppSelect value={sort} onChange={(event) => {
                const value = event.target.value;
                if (value === "newest" || value === "oldest" || value === "company") setSort(value);
              }}>
                <option value="newest">Most recent</option>
                <option value="oldest">Oldest</option>
                <option value="company">Company name</option>
              </AppSelect>
            </label>
          </div>

          <div className="internship-history__view-switch" role="group" aria-label="History display">
            {(["cards", "timeline", "table"] as const).map((mode) => (
              <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}>
                {mode === "cards" ? "Cards" : mode === "timeline" ? "Timeline" : "Table"}
              </button>
            ))}
            <span>{filtered.length} {filtered.length === 1 ? "placement" : "placements"}</span>
          </div>

          {filtered.length === 0 ? (
            <div className="internship-history__empty internship-history__empty--compact">
              <h3>{!search && year === "all" && status === "completed" ? "No completed internships yet"
                : !search && year === "all" && status === "archived" ? "No archived internships yet"
                  : "No history matches these filters"}</h3>
              <p>{!search && year === "all" && status !== "all"
                ? "Placements with this status will appear here."
                : "Try another search, year, or status."}</p>
              <button type="button" onClick={() => { setSearch(""); setYear("all"); setStatus("all"); }}>Clear filters</button>
            </div>
          ) : view === "cards" ? (
            <div className="internship-history__cards">
              {filtered.map((internship) => <HistoryCard key={internship.id} internship={internship} selected={selectedInternshipId === internship.id} onOpen={() => onOpenDetails(internship.id)} />)}
            </div>
          ) : view === "timeline" ? (
            <ol className="internship-history__timeline">
              {filtered.map((internship) => (
                <li key={internship.id}>
                  <time dateTime={internshipHistoryDate(internship)}>{formatDate(internshipHistoryDate(internship))}</time>
                  <HistoryCard internship={internship} selected={selectedInternshipId === internship.id} onOpen={() => onOpenDetails(internship.id)} />
                </li>
              ))}
            </ol>
          ) : (
            <div className="internship-history__table-scroll">
              <table>
                <caption className="sr-only">Completed and archived internships</caption>
                <thead><tr>
                  <th scope="col">Company<span className="internship-history__table-mobile"> / position</span></th>
                  <th className="internship-history__table-position" scope="col">Position</th>
                  <th scope="col">Dates<span className="internship-history__table-mobile"> / duration</span></th>
                  <th className="internship-history__table-duration" scope="col">Duration</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Details</span></th>
                </tr></thead>
                <tbody>
                  {filtered.map((internship) => (
                    <tr key={internship.id}>
                      <td>
                        <strong>{internship.company}</strong>
                        {internship.department && <small className="internship-history__table-desktop">{internship.department}</small>}
                        <small className="internship-history__table-mobile">{internship.position}{internship.department ? ` · ${internship.department}` : ""}</small>
                      </td>
                      <td className="internship-history__table-position">{internship.position}</td>
                      <td>
                        {formatDate(internship.startDate)} – {formatDate(internshipHistoryDate(internship))}
                        <small className="internship-history__table-mobile">{formatDurationDays(internship)}</small>
                      </td>
                      <td className="internship-history__table-duration">{formatDurationDays(internship)}</td>
                      <td><StatusBadge status={internship.status} /></td>
                      <td><button type="button" aria-label={`Open details for ${internship.company}`} aria-pressed={selectedInternshipId === internship.id} onClick={() => onOpenDetails(internship.id)}><span className="internship-history__table-desktop">Details</span><span className="internship-history__table-mobile">Open</span></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {hasNextPage && <button className="internship-history__load-more" type="button" disabled={isFetchingNextPage} onClick={onLoadMore}>{isFetchingNextPage ? "Loading…" : "Load older internships"}</button>}
        </>
      )}
    </section>
  );
}

function HistoryStat({ label, value }: { label: string; value: string | number }) {
  return <article><span>{label}</span><strong>{value}</strong></article>;
}

function HistoryCard({ internship, selected, onOpen }: { internship: Internship; selected: boolean; onOpen: () => void }) {
  const companyInitials = internship.company.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "?";
  return (
    <article className={`internship-history__card${selected ? " is-selected" : ""}`}>
      <span className="internship-history__mark" aria-label={`${internship.company} initials`}>{companyInitials}</span>
      <div className="internship-history__card-content">
        <div className="internship-history__card-title">
          <div>
            <h3>{internship.position}</h3>
            <p>{internship.company}{internship.department ? ` · ${internship.department}` : ""}</p>
          </div>
          <StatusBadge status={internship.status} />
        </div>
        <p className="internship-history__meta">{internship.type}{internship.location ? ` · ${internship.location}` : ""}</p>
        <p className="internship-history__dates">{formatDate(internship.startDate)} – {formatDate(internshipHistoryDate(internship))} <span>·</span> {formatDurationDays(internship)}</p>
        {internship.description && <p className="internship-history__description">{internship.description}</p>}
      </div>
      <button className="internship-history__open" type="button" aria-pressed={selected} onClick={onOpen}>{selected ? "Details open" : "Open details"}</button>
    </article>
  );
}

function StatusBadge({ status }: { status: Internship["status"] }) {
  return <span className={`internship-history__badge internship-history__badge--${status}`}>{status === "completed" ? "Completed" : status === "archived" ? "Archived" : status}</span>;
}

function formatDurationDays(internship: Internship): string {
  const days = internshipHistoryDurationDays(internship);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00.000Z`));
}
