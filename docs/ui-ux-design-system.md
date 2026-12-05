# InternshipOS UI/UX Design System

**Status:** Shared visual foundations are implemented across the live application shell, workspace, productivity, authentication, notifications, and account/legal pages. The development-only `/design-review` gallery remains an in-memory visual review aid, not a product workflow, and is excluded from production builds. Planned modules and interactions below remain subject to the [implementation audit](../IMPLEMENTATION_AUDIT.md) and [roadmap](../IMPLEMENTATION_ROADMAP.md).
**Product scope:** Follows [the technical specification](./technical-specification.md) without changing its feature or release boundaries.  
**Branding:** Uses InternshipOS as the working name. Confirm before public release.

## 1. Design direction

### Product promise

InternshipOS should feel like a dependable personal work journal: focused enough for a quick daily check-in, structured enough to produce useful internship records, and calm enough to use throughout a workday. The interface is private and personal, not an employer dashboard or an attendance-control tool.

### Visual principles

- **Quiet hierarchy:** one strong page title, one clear primary action, and restrained supporting metadata.
- **Information before decoration:** compact lists, timelines, and tables take precedence over large summary cards.
- **Progressive disclosure:** keep quick capture immediate; put optional details, evidence, and corrections behind explicit expansion.
- **Trust through clarity:** distinguish locally saved, cloud-saved, offline, conflicting, and failed states in text and iconography.
- **Consistent density:** use compact desktop rows and readable mobile cards, not oversized metric tiles.
- **No fabricated data:** charts and summaries appear only when their underlying records exist; empty states explain how to create the first record.
- **Feature honesty:** future modules are represented in this design map, but are not clickable or presented as functioning until their phase ships.
- **Respect for work privacy:** remind users not to enter restricted company information. Evidence is links/metadata in the free-first release, not uploaded employer files.

### Reference synthesis

- **Linear:** navigation hierarchy, keyboard-first flows, crisp selected states.
- **Notion:** flexible workspaces, document organization, and practical empty states.
- **Raycast:** command palette and rapid capture, without making every workflow keyboard-only.
- **Vercel:** typography, spacing discipline, and restrained surfaces.
- **Stripe:** data legibility, purposeful analytics, and useful chart legends/tooltips.

Use the references as interaction and visual guidance, not as templates to copy.

## 2. User journeys and experience principles

1. **First visit:** configure Firebase if needed, register or sign in, verify email, then create a profile and internship.
2. **Start of workday:** see the active internship, today's priorities and tasks, then check in.
3. **During work:** quick-capture an activity or meeting, optionally link it to one task, and see an honest save/sync state.
4. **End of workday:** check out, review tasks and activities, write a reflection, and set tomorrow's focus.
5. **End of week:** review accomplishments, skills, supervisor feedback, and next-week priorities; generate a report from source records.
6. **Return after offline work:** see whether drafts are local or cloud-saved; resolve conflicts without losing either version.
7. **Account maintenance:** manage profile and appearance, export data, then confirm and reauthenticate before account deletion.

Do not make an attendance check-in mandatory for capturing work. Do not equate time present, activity time, and task time.

## 3. Design tokens

Tokens are semantic CSS custom properties. Components must use these tokens rather than hard-coded palette values. The listed text pairs were checked against WCAG contrast calculations; the implementation should retain at least 4.5:1 for normal text and 3:1 for large text and meaningful controls.

### Color palette

The interface uses a white/black/grayscale palette in both themes. This applies to
surfaces, text, controls, charts, and status treatments. Distinguish success, warning,
and destructive/error states with labels, icons, and contrast—not green, amber, or red.

| Semantic token | Light | Dark | Intended use |
|---|---|---|---|
| `canvas` | `#F5F5F5` | `#101010` | App background |
| `surface` | `#FFFFFF` | `#171717` | Main content, dialogs |
| `surface-raised` | `#FFFFFF` | `#1F1F1F` | Menus, popovers, raised panels |
| `surface-muted` | `#EFEFEF` | `#202020` | Secondary sections, selected rows |
| `surface-hover` | `#E5E5E5` | `#2A2A2A` | Hovered interactive surface |
| `border` | `#DCDCDC` | `#303030` | Subtle dividers; not the sole control affordance |
| `border-strong` | `#B8B8B8` | `#525252` | Emphasized borders |
| `control-border` | `#737373` | `#737373` | Outlined controls where the boundary is the only affordance |
| `accent-border` | `#C7C7C7` | `#525252` | Selected and informational surface borders |
| `text-primary` | `#171717` | `#F5F5F5` | Headings and primary content |
| `text-secondary` | `#404040` | `#D4D4D4` | Body text |
| `text-muted` | `#737373` | `#A3A3A3` | Supporting labels |
| `accent` | `#262626` | `#E5E5E5` | Links, selected navigation, focus ring |
| `accent-hover` | `#171717` | `#FFFFFF` | Hover/focus accent |
| `accent-subtle` | `#F0F0F0` | `#262626` | Selected background, informational callout |
| `accent-action-bg` | `#171717` | `#F5F5F5` | Primary button background |
| `accent-action-text` | `#FFFFFF` | `#171717` | Primary button foreground |
| `teal` compatibility token | `#525252` | `#A3A3A3` | Legacy name; render grayscale only |
| `success-text` | `#303030` | `#E5E5E5` | Success status |
| `success-surface` | `#F3F3F3` | `#282828` | Success background |
| `warning-text` | `#292929` | `#EEEEEE` | Warning status |
| `warning-surface` | `#EBEBEB` | `#303030` | Warning background |
| `danger-text` | `#171717` | `#FFFFFF` | Error/destructive status |
| `danger-surface` | `#E3E3E3` | `#3A3A3A` | Error background |
| `focus-ring` | `#171717` | `#F5F5F5` | Visible keyboard focus |

Chart series use distinct grayscale values: development `#262626`/`#F5F5F5`, meetings `#525252`/`#D4D4D4`, learning `#737373`/`#B8B8B8`, testing `#8A8A8A`/`#A3A3A3`, and target lines `#737373`/`#A3A3A3` (light/dark). Event categories also use grayscale shades with text labels. Pair series with patterns or labels where useful; never rely on shade alone to convey meaning.
The subtle `border` token is for separation, not control recognition. Outlined fields and controls that rely on a boundary use `control-border`, a contrasting fill, or another non-color affordance; focused controls additionally use `focus-ring`.

### Typography

- **Family:** Inter with system sans-serif fallbacks; no remote font request is required for baseline operation.
- **Display:** 28/32/40 px, weight 600, tight but readable line-height.
- **Page title:** 24–32 px, weight 600; use the shared `.page-title` style on product, account, legal, and onboarding pages.
- **Section title:** 16/18/20 px, weight 600.
- **Body:** 14/16 px, weight 400, line-height 1.5–1.65.
- **Compact metadata:** 12/13 px, weight 400 or 500; keep essential labels and statuses at 12 px or larger.
- **Labels:** 13/14 px, weight 500.
- **Numeric metrics:** tabular numerals; avoid oversized values unless they are the page's main result.

### Page and subpage consistency guidelines

- Every product page and nested page uses one primary page title styled with `.page-title`, a short `.page-description` where context is needed, and `.page-eyebrow` only for useful orientation. Keep the shared heading directly on the page canvas rather than in a separate banner or card, and do not duplicate the title in a second banner.
- Keep the main content centered and readable: app workspace pages use the shared `.app-main` shell (maximum 88 rem, 20 px mobile gutters, 32 px wider-screen gutters). Focused legal and account pages may use narrower reading widths, but keep the same title, text, control, and surface tokens.
- Use a steady spacing rhythm: 24–32 px between major sections, 16–20 px inside related groups, and 8–12 px between labels and controls. Avoid wrapping each row or subsection in its own card.
- Use the shared neutral surface/border/radius tokens for cards, inputs, tables, dialogs, and navigation in both themes. Statuses also use grayscale, with labels and icons conveying success, warning, or error.
- Standard controls are 40 px high; primary actions and mobile touch targets should be at least 44 px. Keep form labels visible, focus rings clear, and compact metadata readable.
- Single-select triggers align to the width of their related fields; their menus use the shared raised surface, semantic theme tokens, bounded viewport scrolling, and collision handling. Do not rely on browser-native picker styling for single-choice fields; retain native multi-select list controls.
- Product, history, notification, and account-settings subpages should preserve their distinct information architecture while sharing the same page title, description, spacing, control, and feedback patterns. Authentication, onboarding, and legal reading may retain specialized layouts, but must use the same tokens and responsive rules.
- On narrow authentication screens, prioritize the form by hiding decorative hero-only journey and welcome panels. When switching sign-in modes, move keyboard focus to the new form heading and scroll the form card into view with reduced-motion support. Associate validation feedback with its field and focus/scroll to the first invalid field; group required legal acknowledgements under a descriptive legend. Disable mode-switch controls while an authentication request is running.
- Check loading, empty, error, and populated states in light and dark themes. At 320, 390, 768, 1024, and 1440 px, prevent page-level horizontal overflow; any intentional table scrolling must stay inside its table region.

### Spacing, shape, elevation, and motion tokens

| Token group | Values |
|---|---|
| Spacing | 0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 px |
| Control heights | 32 px compact, 40 px standard, 44 px touch target |
| Radius | 4 px subtle, 9 px control, 14 px surface/card, 18 px dialog; full-pill only for compact status badges |
| Shadow | Light: restrained `0 8px 24px -18px`; Dark: avoid broad glow, use border plus `0 8px 24px -18px` |
| Transition | 100 ms press, 140 ms hover, 180 ms menu, 220 ms page, 360 ms theme reveal |
| Easing | `cubic-bezier(.2,.8,.2,1)` for entering; `cubic-bezier(.4,0,1,1)` for exit |
| Breakpoints | 480, 640, 768, 1024, 1280, 1440 px; align with existing Tailwind breakpoints where possible |
| Z-index | base 0, sticky header 10, sidebar 20, popover 30, toast 50, theme reveal 60, custom modal/drawer 120; native modal dialogs use the browser top layer |

Prefer borders and spacing over extra shadows. Use the 9 px control radius and 14 px surface radius; do not wrap every region in a separate rounded card.

The shared stylesheet exposes `--radius-control`, `--radius-surface`, `--radius-dialog`, `--shadow-soft`, and `--shadow-popover` alongside the color tokens. Fixed overlays must cover the viewport; avoid transform animations on page containers because transformed ancestors constrain fixed descendants. Dashboard, internship workspace/history, and notification routes use the shared application shell. Authentication, onboarding, privacy, and legal reading use focused shells; they still share page typography, color, spacing, field, and focus conventions. The active internship overview uses its own visual emphasis; supporting navigation and workspace metrics stay inline rather than becoming repeated tiles.

## 4. Theme system

### Modes and persistence

- Three user choices: **Light**, **Dark**, **System**.
- Expose choices through one compact appearance button and a theme-aware popover on desktop and mobile; show the current mode beside its icon on desktop, use an icon-only trigger on narrow screens, show the selected choice with a checkmark, and keep the trigger's accessible name and expanded state current.
- Keep the existing light theme as the initial default. System mode follows `prefers-color-scheme` only after the user selects it.
- Persist the account choice in `users/{uid}.preferences.theme`; mirror the choice in `localStorage` under `internshipos.theme` for pre-auth rendering and fast boot.
- Once an authenticated profile loads, its saved preference is authoritative. On a theme change, update the local mirror immediately and persist the account preference; if the Firestore write fails, keep the local appearance and show an actionable sync error.
- Store the selected mode separately from its resolved appearance: e.g. `data-theme-mode="system"` and `data-theme="dark"`.
- Firestore Rules accept `system` alongside `light` and `dark`; the current selector mirrors changes locally and syncs the account preference with an actionable error state.

### No-flash initialization

Before the app stylesheet paints, a small inline bootstrap reads the local mode and resolves `system` using `matchMedia`. It sets `data-theme` on `<html>`; if storage is unavailable or malformed, use light. Keep this script tiny, deterministic, and compatible with the deployment's content-security policy.

### Circular reveal

1. Measure the activated theme-toggle button and compute its center in viewport coordinates.
2. If `document.startViewTransition` is available and motion is allowed, set CSS custom properties for the origin and use a View Transition to apply the new theme.
3. Animate `::view-transition-new(root)` from `clip-path: circle(0 at x y)` to a circle large enough to cover the viewport. Keep the old snapshot static.
4. If the API is unavailable, create one fixed, pointer-transparent overlay in the destination theme color; expand it from the same origin, apply the new theme when covered, and remove it when the animation ends (with a bounded cleanup fallback).
5. For `prefers-reduced-motion: reduce`, apply the theme without a wipe. Do not animate system-preference changes as if the user pressed the toggle.
6. A new user selection may supersede an in-flight reveal; preserve the latest selected mode and do not queue stale preference writes. Keep focus and screen-reader labels stable.

## 5. Component library plan

Build local Tailwind components with shadcn/ui conventions and Radix primitives for complex semantics. Do not install a monolithic component framework.

| Component family | Base / variants | Accessibility and behavior |
|---|---|---|
| Button | Primary, secondary, outline, ghost, danger; compact/standard | Native button, pending state, visible focus, disabled state |
| Icon button | 32/40/44 px | Required accessible name; tooltip at desktop, no tooltip dependency for mobile |
| Input / textarea | Default, search, invalid, read-only | Persistent label, error described via `aria-describedby`, autocomplete |
| Select / dropdown | Single-selects use the shared Radix-based `AppSelect`: a theme-aware trigger and collision-aware popover with consistent selected, focused, disabled, and scroll states. Action menus use semantic buttons/popovers. | Preserve native form names, values, reset behavior, and change events through the visually hidden native select; keep multi-selects as native list controls. Support keyboard navigation and Escape. |
| Dialog / confirmation | Centered desktop dialog; bottom sheet/full-screen mobile dialog. Keep contextual detail panels as clearly identified drawers. | Native dialog or labelled app dialog, focus trap/restore, Escape behavior, explicit destructive copy; use the shared confirmation dialog instead of browser-native prompts. |
| Tabs | Underline or subtle segmented treatment | Radix Tabs, arrow-key navigation, URL state only where useful |
| Tooltip / popover | Small neutral surface | Radix Tooltip/Popover, no essential content only in tooltip |
| Badge / status | Neutral, info, success, warning, danger | Text label always present; color is supplementary |
| Avatar / profile menu | Initials fallback, optional photo | Menu button has account name; menu items keyboard-operable |
| Table / list | Compact desktop table; mobile stacked row cards | Semantic table headers or equivalent list labels; preserve sort context |
| Progress / stat indicator | Inline progress and compact stat | Text equivalent; no invented denominator |
| Skeleton | Match final content geometry | `aria-hidden` skeleton plus one concise parent loading status |
| Toast | Success, info, warning, error | Radix Toast or equivalent; polite announcement; persistent errors have retry path |
| Empty state | Short title, one sentence, one primary action | Avoid illustration-only states and false sample records |
| Calendar cell | Today, selected, has-record, holiday/leave, outside-month | Keyboard navigation, date and record-count label |
| Confirmation / undo | Confirm destructive action; offer undo for reversible local actions | No destructive action on hover or single accidental click |
| Autosave status | Saving, Saved, Offline draft, Conflict, Error | Text plus icon; distinguish local save from cloud acknowledgement |
| Command palette | Search, navigation, quick actions | Radix Dialog, `Ctrl/Cmd+K`, focus search on open, Escape closes |

Use a single component vocabulary and semantic tokens across light/dark themes. Create a development-only component gallery to inspect each variant, state, and theme; do not ship a user-facing design playground.

## 6. Navigation and application shell

### Desktop

- **Sidebar:** Current implementation is 256 px expanded and 72 px collapsed; collapse preference is local UI state. Tooltips and `aria-label`s accompany icon-only mode.
- **Sidebar top:** InternshipOS mark/wordmark and an internship context selector. The selector offers the active internship and completed history; it does not imply shared-team workspaces.
- **Primary navigation, in this order:** Dashboard; My Internship; Daily Journal; Tasks; Attendance; Skills & Learning; Goals & Milestones; Knowledge Vault; Career Development; Reports & Analytics; Settings.
- Group the first five as **Workspace** and the next five as **Growth**; Settings stays at the bottom. Keep user identity in a profile menu at the bottom.
- **Top bar:** global search trigger, notification center, appearance toggle, and profile menu. Show a breadcrumb or page context only when it adds orientation; do not repeat the main page title. Current shared app top bars are 64 px high; keep them sticky only where content length benefits.
- **Global actions:** `Ctrl/Cmd+K` opens the command palette; global search, Quick Capture, and notifications are available from the shell only when their backing workflows ship. Do not expose dead controls as decoration.
- **Content:** current shared app content max width is 88 rem (1408 px), with 20 px mobile gutters and 32 px wider-screen gutters. Dense data pages can use the full content width.
- **Availability:** routes not yet implemented are not presented as active links. Add a module to the live sidebar only when its primary workflow and empty/error/loading states are implemented.

### Mobile

- No persistent left sidebar. Reuse the current 64 px top bar with page title and account/More access.
- Fixed safe-area-aware bottom bar: Dashboard, Internship, Tasks, Attendance, More. Daily Journal and account destinations live under More.
- More opens a safe-area-aware modal bottom sheet with Daily Journal, Internship History, Notifications, notification preferences, Privacy & Data, and profile actions. Dim the page behind it, cover the bottom bar, lock background scrolling, trap keyboard focus, and close on Escape or backdrop activation. Add future destinations only when their workflows ship.
- Minimum 44 x 44 px touch targets; retain clear labels for selected navigation.
- Search and command palette become full-screen dialogs. Avoid hover-only actions and horizontal scrolling.

### Command and search behavior

- `Ctrl/Cmd+K`: command palette; search commands and accessible routes.
- The palette includes global search and Quick Capture entry points; it never includes commands for unavailable modules.
- `/` when focus is not in an editable control: focus global search.
- `N` when focus is not in an editable control: open Quick Capture and let the user choose activity, task, or note.
- `?`: show the shortcut reference.
- Escape closes the topmost dialog/popover only. Do not hijack browser save/refresh shortcuts.
- Global search uses the specification's bounded title/tag prefix queries, short debounce, minimum length, and per-module cap. Long-body search remains module-local.
- Search results are private to the signed-in UID, grouped by source module, and disclose whether they are synced records or local drafts.
- The notification center is in-app first. By default, previews show only a generic event type and time—not journal text, task notes, meeting details, or attachment names.

## 7. Screen-by-screen plan

All screens share page title, breadcrumbs where useful, a clear primary action, compact status text, and loading/error/empty states. The target screen map does not mean every route ships in the same version.

### Authentication

- **Login:** responsive split hero with concise product context, a simple work/learning/reflection illustration, and a sign-in card; keep the form prominent on narrow screens. Use subtle entrance motion, disable nonessential movement for reduced-motion preferences, and preserve keyboard focus visibility. Include Google action, email/password, forgot-password link, one concise privacy note, and clear invalid-credential and network errors.
- **Registration:** keep name, email, password confirmation, strength guidance, and submit feedback in a compact responsive form; pair name and email when space permits and keep the submit action easy to reach. Continue to verification after account creation. Avoid asking for internship details before account verification.
- **Google:** use the real provider mark only beside the actual Google action; show popup blocked/cancelled/provider-disabled errors without losing form context.
- **Verification:** show destination email, resend with cooldown, and a manual "I verified" refresh. Do not reveal private workspace data before verified access.
- **Password reset:** neutral confirmation that does not disclose whether an email is registered.

### Dashboard

- Header: selected internship and date range/timezone; quick capture at the top.
- First row: active internship progress (scheduled workdays distinct from attendance), pending task count, today's attendance state, and weekly activity time only when source records exist.
- Main column: today's priorities, activity timeline preview, and task list due soon.
- Supporting column: recent activities, skill progress, supervisor feedback, and upcoming deadlines.
- Every metric links to its source list. If data is absent, show a concise prompt to add a first record; do not show synthetic charts.

### Internship management

- **Overview:** active/current placement, date range, work arrangement, schedule, supervisor, objectives, progress, and recent linked records.
- **Details/edit:** grouped company, role, dates, working schedule, contacts, and objectives; correction reason required for saved corrections.
- **Timeline:** milestone/date view of internship events and linked work records; do not present this as employer attendance verification.
- **History:** paginated completed and archived internship rows, status, date range, and export/restore affordance when supported.

### Daily Journal / Work Log

- **Calendar/history:** compact month grid with record indicators plus timeline/list views. History is cursor-paged and bounded to the selected date range; search applies to loaded previews and offers a "load more" action.
- **Daily editor:** title, summary, freeform writing, optional reflection prompts, tags, and links to existing tasks, skills, goals, and events. Debounced Firestore autosave, explicit save/publish, session-scoped draft recovery, and visible saved/offline/error states.
- **Activity timeline:** chronological cards with start/end, calculated duration, type, optional task link, unplanned marker, and edit action. A quick-add row is available between activities.
- **Meeting activity:** title/date, participants, discussion points, decisions, action items, follow-up date.
- **Weekly reflection:** prompt sections for accomplishments, difficulties, skill improvement, supervisor feedback, and next-week focus.
- Rich-text formatting, attachments, AI assistance, and links to milestones/resources/responsibilities remain future work; do not imply these are supported until implemented and secured.
- Search currently covers loaded entry previews and tags. Keep the scope visible; full-text body search, advanced filters, and conflict merge actions require separate design and data-query work.

### Tasks

- **List:** dense sortable rows with priority, status, due date, source/assigner, and optional linked activity time.
- **Kanban:** columns for the task lifecycle; accessible move menu complements drag-and-drop.
- **Calendar:** due dates and recurring instances with month/week views; recurrence edits clarify "this task" versus "this and future."
- **Details:** instructions, expected outcome, source, assigner, evidence references, subtasks, dependencies, notes, activity-derived time, and revision history.
- **Create/edit:** short required title/status form first; optional metadata expands on demand. Dependency warnings are advisory, as set in the spec.
- Never add attendance duration and task activity duration together as an independent productivity total.

### Attendance

- **Today:** prominent check-in/check-out action, active session timer, break actions, and a manual-time fallback.
- **Calendar:** compact month attendance state with list/table alternative and leave/holiday labels.
- **Monthly summary:** shift time minus breaks, attended days, leave, holidays, and corrections; activity time shown separately.
- **Corrections:** before/after values, reason, actor/time, immutable revision view; require confirmation before submitting.
- Communicate local timezone, overnight attribution date, DST ambiguity resolution, and non-authoritative attendance status.

### Skills & Learning

- **Overview:** skill cards/list with current and target levels, recent progress, linked activities/resources.
- **History:** chronological level changes with evidence/source links.
- **Learning activity/resources:** captured learning outcomes and links, not a forced rating after every journal entry.
- Progress charts have a truthful date range and textual summary.

### Goals & Milestones

- Weekly/monthly goal lists, internship objectives, milestone dates, linked tasks/skills/logs, progress and completed state.
- Show an overdue/blocked state with a next action; do not auto-complete a goal from child task counts.

### Knowledge Vault

- Notes, code snippets, technical documentation, troubleshooting records, tags, categories, favorites, and related record links.
- Search/filter first; editor second. Warn users not to store company secrets or restricted data.
- Mobile uses a list-to-detail navigation pattern, not a cramped two-column editor.

### Career Development

- **Portfolio:** user-authored achievements with source links and evidence.
- **Supervisor feedback:** context/date, strengths, improvement areas, actions taken, follow-up, and progress.
- **Experience-to-CV/interview preparation:** Version 2.0; generated content is visibly marked as a draft and requires approval before any record changes.

### Reports & Analytics

- Weekly/monthly date range and template selection.
- Attendance, activity, task, skill, and goal reports derive from source records and disclose incomplete data.
- Charts use appropriate forms (line/area for trends, bars for comparisons, dot/list for status), responsive legends, keyboard-accessible controls, and text summaries.
- Final internship report composes user-selected source records; it never invents narrative.
- Export preview states formats, included range, privacy implications, and success/failure. JSON remains canonical recovery format; CSV is available for tabular data.

### Settings

- Profile and timezone, appearance (Light/Dark/System), notification preferences (in-app first), privacy/cache consent, data export, and account deletion.
- Account deletion is a clearly separate destructive area with recent reauthentication, typed confirmation, export reminder, and resumable failure state.
- Show current session and sign-out controls; explain trusted-device cache behavior.

## 8. Motion and interaction specification

- **Theme:** circular reveal as defined above, 360 ms maximum; reduced-motion disables it.
- **Page transitions:** 120-180 ms opacity/short translate for route content only; preserve scroll when navigating within a list if expected.
- **Sidebar:** 160 ms width/label fade; do not animate every navigation icon.
- **Menu/popover:** 100-140 ms fade/scale from trigger; respect reduced motion.
- **Dialog/drawer:** 160-200 ms opacity and 4-8 px movement; mobile drawers rise from the bottom and respect safe areas.
- **Buttons:** 100 ms pressed translation/contrast change; no bounce, glow, or layout shift.
- **Toast:** 160 ms enter, 120 ms exit; pause timeout while hovered/focused and announce politely.
- **Skeleton:** static shimmer only when loading is expected to exceed a brief frame; disable shimmer under reduced motion.
- **Progress/charts:** animate once on first reveal (180-240 ms) only when it does not obscure comparison; no continuous loops.
- **Calendar:** selected-day highlight and month crossfade 120 ms; keyboard focus is immediate.
- **Kanban:** drag overlay/placeholder and live announcement; keyboard move menu provides equivalent operation.
- **Expandable sections/tabs:** 120-160 ms height/opacity; do not animate auto-height if it causes scroll jumps.
- All interactions expose `:focus-visible`, pressed/selected state, pending state, and meaningful error recovery.

## 9. Responsive design plan

| Range | Layout |
|---|---|
| 320-479 px | Single column, bottom navigation, compact headers, full-screen dialogs, no fixed-width tables |
| 480-767 px | Single column with optional two-column form fields; bottom navigation retained |
| 768-1023 px | Tablet sidebar drawer or compact rail; two-column dashboard only when each column remains readable |
| 1024-1279 px | Expanded sidebar, standard top bar, two-column dashboard |
| 1280+ px | Expanded/collapsible sidebar, max-width content, three-column analytics only for genuinely comparable content |

- Test at 320, 390, 768, 1024, and 1440 px.
- Use `min-width: 0`, wrapping text, and stacked mobile equivalents to prevent overflow.
- Calendar/table controls have mobile list alternatives.
- Touch targets remain at least 44 px where practical; dense desktop controls must not shrink on mobile.
- Respect safe-area insets for fixed mobile navigation and drawers.

## 10. Branding and logo concept

- **Mark concept:** a compact rounded-square notebook/timeline symbol: one vertical spine, three ascending horizontal record strokes, and one small terminal marker at the upper-right. It represents structured daily records and forward progress without a graduation-cap, robot, brain, or generic checkmark.
- **Silhouette:** use a centered 24 x 24 px composition on a 32 x 32 px viewBox; keep rounded strokes at least 2 px wide and the progress marker distinct at favicon scale. Avoid fine detail that disappears below 16 px.
- **Wordmark:** “InternshipOS” in Inter Semibold; keep “Internship” and “OS” in the same neutral palette, optically centered with the mark.
- **Theme support:** dark ink mark on light surfaces; light mark on dark surfaces; timeline marker stays neutral in both.
- **Assets:** `public/internshipos-mark.svg` is the compact mark; `public/favicon.svg` is the SVG favicon; `public/internshipos-wordmark-light.svg` and `public/internshipos-wordmark-dark.svg` provide theme-specific wordmarks; `public/app-icon.svg` and `public/app-icon-maskable.svg` are app-icon variants. Keep the mark and terminal point neutral and high-contrast in both themes. Do not use raster gradients.
- **Third-party marks:** use Google's official mark only on the real Google auth action. Do not add decorative technology logos.

## 11. Recommended dependencies

| Need | Recommendation | Timing / restraint |
|---|---|---|
| Base UI | Existing React, Tailwind, Lucide | Already installed; keep |
| Accessible primitives | Radix Dialog, Dropdown Menu, Popover, Tooltip, Tabs, Toast | Add each primitive only when its screen ships; style locally using tokens |
| Motion | `motion` (`motion/react`) | Use for a small number of complex transitions; CSS handles hover/press/reduced-motion fallback |
| Charts | Existing specification recommends Recharts | Add when real analytics screens ship; lazy-load the chart route |
| Timezones | `@js-temporal/polyfill` per technical spec | Add with timeline/attendance implementation |
| Runtime validation | Zod per technical spec | Add at service/form boundaries as those modules arrive |
| Kanban drag/drop | `@dnd-kit/core` and sortable package | Add only with Kanban; retain keyboard move controls |
| Accessibility checks | `@axe-core/playwright` | Development dependency when visual system is validated |
| Command palette | Radix Dialog plus a small local command index | Avoid another search UI dependency unless ranking needs justify it |
| Calendar | Native CSS grid and domain date helpers initially | Do not add FullCalendar for a personal record calendar |

Do not add all dependencies up front. Avoid Tiptap until rich-text requirements justify its payload; plain text/Markdown-compatible fields can ship first. Keep Recharts and other heavy modules behind route-level dynamic imports.

## 12. Design documentation diagrams

### Application architecture

```mermaid
flowchart LR
  User --> Shell[Responsive application shell]
  Shell --> Routes[Feature routes]
  Routes --> Components[Accessible UI components]
  Components --> Hooks[Feature hooks]
  Hooks --> Domain[Domain calculations and validation]
  Hooks --> Services[Feature services]
  Services --> Firebase[Firebase adapters]
  Firebase --> Auth[Firebase Authentication]
  Firebase --> Firestore[Cloud Firestore]
  Hooks --> LocalDrafts[IndexedDB journal drafts]
  Tokens[Design tokens and themes] --> Shell
  Tokens --> Components
```

### Authentication

```mermaid
flowchart TD
  Start[Login or registration] --> Provider{Authentication method}
  Provider -->|Email/password| Verify{Email verified?}
  Provider -->|Google| Verified[Verified provider session]
  Verify -->|No| VerifyUI[Verification screen, resend, refresh]
  VerifyUI --> Verify
  Verify -->|Yes| Verified
  Verified --> Profile[Create or load UID profile]
  Profile --> Guard[Verified route guard]
  Guard --> Workspace[Private workspace]
  Workspace --> SignOut[Clear listeners and query state, sign out]
```

### Internship lifecycle

```mermaid
stateDiagram-v2
  [*] --> notStarted
  notStarted --> active: atomic status + profile pointer
  active --> completed: atomic completion + clear pointer
  completed --> archived: preserve history
  notStarted --> notStarted: correction with immutable revision
  active --> active: correction with immutable revision
```

### Daily work and task lifecycle

```mermaid
flowchart LR
  Morning[Priorities and check-in] --> Capture[Capture activities and task work]
  Capture --> Link{Link to one task?}
  Link -->|Yes| Task[Update task state]
  Link -->|No| Unplanned[Record unplanned or general work]
  Capture --> Meeting[Meeting notes, decisions, actions]
  Task --> Reflection[End-of-day reflection and check-out]
  Unplanned --> Reflection
  Meeting --> Reflection
  Reflection --> Weekly[Weekly self-review]
```

```mermaid
stateDiagram-v2
  [*] --> todo
  todo --> inProgress
  inProgress --> review
  review --> done
  review --> inProgress: needs more work
  todo --> cancelled
  inProgress --> cancelled
  done --> todo: explicit reopen
```

### Attendance

```mermaid
flowchart TD
  Day[Select local business date] --> CheckIn[Check in]
  CheckIn --> Work[One or more work sessions]
  Work --> Breaks[Record bounded breaks]
  Breaks --> CheckOut[Check out]
  CheckOut --> Calc[Shift intervals minus breaks]
  Correction[Correction with reason] --> Revision[Immutable before/after audit]
  Calc --> Summary[Attendance summary]
```

### Offline synchronization

```mermaid
sequenceDiagram
  participant UI
  participant IDB as IndexedDB draft
  participant FS as Firestore
  UI->>IDB: Save local content + base revision
  UI->>FS: Debounced conditional write when online
  alt revision unchanged
    FS-->>UI: Acknowledge cloud save
    UI->>IDB: Mark draft synchronized
  else revision changed
    FS-->>UI: Return latest server revision
    UI->>UI: Preserve both versions and request explicit resolution
  else offline
    UI->>IDB: Keep draft; display Offline draft
  end
```

### Journal-to-report

```mermaid
flowchart LR
  Activities[Daily activities] --> Daily[Daily journal and reflection]
  Tasks[Tasks and linked activity time] --> Weekly[Weekly review]
  Skills[Skill progress] --> Weekly
  Feedback[Supervisor feedback] --> Weekly
  Daily --> Sources[Selected source records and date range]
  Weekly --> Sources
  Tasks --> Sources
  Skills --> Sources
  Feedback --> Sources
  Sources --> Report[User-reviewed report preview]
  Report --> Export[JSON or suitable tabular export]
  AI[Optional Version 2.0 draft] -. requires approval .-> Report
```

## 13. Product experience and state contracts

### Shared state language

Every data-backed module uses the same explicit state vocabulary. Do not infer cloud success from a local edit or hide a failed write behind a loading spinner.

| State | User-facing treatment | Required behavior |
|---|---|---|
| Initial/loading | Content-shaped skeleton with one concise live status | Keep layout stable; never show invented values |
| Empty | Short explanation and one relevant next action | No sample records or decorative empty charts |
| Loaded | Real records, source date/range, and relevant update time | Preserve sort/filter context and explain derived metrics |
| Validation error | Field-level message plus an error summary for long forms | Associate errors with fields and focus the first invalid field on submit |
| Network failure | Persistent error message, retry, and retained user input | Never clear unsaved data or present a success-shaped fallback |
| Offline | Text/icon indicator distinguishing cached content from local-only drafts | Explain which actions remain available |
| Saving / saved | `Saving…`, `Saved on this device`, or `Synced to your account` | Local save and cloud acknowledgement are distinct statuses |
| Pending sync | `Sync pending` with last successful sync when available | Retry safely; avoid duplicate records |
| Conflict | Preserve both versions and show a comparison | Require explicit Keep local / Use cloud / Merge; no silent last-write-wins |

| Module | Required empty/loaded/error distinctions |
|---|---|
| Authentication | Session check, unconfigured Firebase, verification checkpoint, rejected credentials, provider/network failure |
| Internship | No current/history records, active placement, completed history, invalid correction, lifecycle conflict |
| Daily Journal | No entry, local draft, saved entry, pending sync, recovered draft, revision conflict |
| Tasks | No tasks, filtered result empty, overdue/blocked state, validation failure, concurrent edit |
| Attendance | Not checked in, active shift, checked out, leave/holiday, correction pending/rejected, timezone/DST ambiguity |
| Skills, Goals | No records, current/target progress, overdue goal, invalid level/date, source record unavailable |
| Knowledge, Career | No notes/portfolio/feedback, private content loaded, unsafe or unavailable link, validation failure |
| Reports | No source data, incomplete date range, preview ready, export/print failure, stale source snapshot |
| Settings | Loading profile, saved preferences, local-only preference, account deletion confirmation, reauthentication/network failure |

### Privacy, security, and account switching

- Personal records are private by default and always scoped to the signed-in UID. Show a concise privacy cue near capture and export actions.
- Do not put journal text, meeting participants, task notes, or attachment names in notification previews. Default notifications to a generic type and time; reveal details only after the user opens the authenticated app.
- The free-first release stores evidence links/metadata, not uploaded employer files. Validate allowed URL schemes, show the destination domain, and warn before opening an external link. Do not encourage company secrets or restricted data.
- On sign-out/account switch, clear in-memory queries and listeners. Partition local drafts by UID; warn if unsynced content exists and never show one account's draft in another account.
- Do not persist Firestore document caches by default. The current editor uses UID/internship/date-scoped `sessionStorage` only for draft recovery in the active browser tab; disclose that it is local, keep it separate across accounts, and clear it after sync. A durable offline store requires an explicit data policy and clear-data controls.
- Destructive actions require a confirmation that names the effect, a recent reauthentication step where required, and a recoverable error state. Never rely on color or a single destructive click.

### Interaction governance

- Keep current, real workflows available in the shell; omit future destinations and commands until their workflows and states exist.
- Ctrl/Cmd+K, global search, Quick Capture, and notifications are planned shell services—not decorative buttons. Search and capture must retain source context and announce completion/failure.
- Never show sensitive content in notification previews by default. Do not request browser notification permission until the user explicitly enables it.
- No Three.js, WebGL, particle fields, or decorative motion that competes with reading or reduces usability.

## 14. Component inventory and governance

This is the canonical inventory. Implement once in shared UI/layout folders; feature modules compose these primitives rather than making lookalikes. Components use semantic tokens and document their variants, states, keyboard behavior, and theme coverage.

| Component | Owned variants/states | Accessibility and governance | Status |
|---|---|---|---|
| `ThemeProvider` / `ThemeControl` | Light, Dark, System; resolving, local-only, sync error | Pre-paint resolution, keyboard-operable, reduced-motion aware | Foundation implemented |
| `ApplicationShell` | Desktop expanded/collapsed; tablet; mobile bottom navigation | Skip link, one active destination, no dead module links | Core shell implemented; extract when routes grow |
| `ProfileMenu` | Closed/open; account actions | Real button, `aria-expanded`/`aria-controls`, Escape/outside close | Implemented in shell |
| `Button` / `IconButton` | Primary, secondary, outline, ghost, danger; compact/standard; pending/disabled | Native controls, minimum touch target, accessible icon names, visible focus | Planned shared primitive |
| `TextField` / `TextArea` / `Select` | Default, search, invalid, read-only, disabled | Persistent labels, described errors, native controls where possible | Planned shared primitives |
| `Card` / `SectionHeader` | Plain, bordered, interactive, compact | No nested-card overuse; interactive card has one clear action | Planned shared primitives |
| `Badge` / `StatusIndicator` | Neutral, info, success, warning, danger; sync states | Text/icon accompanies color; status announced when it changes | Planned shared primitives |
| `Avatar` | Initials, verified image, unavailable image | Decorative image hidden; account identity available to assistive tech | Planned shared primitive |
| `Dialog` / `Drawer` / `ConfirmDialog` | Center dialog, mobile sheet, intentional contextual drawer, destructive confirmation | Focus trap/restore, Escape, safe-area padding, explicit effect copy | Implemented with native dialogs, app overlays, and shared confirmation provider |
| `Tabs` / `Dropdown` / `Popover` / `Tooltip` | Selected, open, disabled, descriptive | Keyboard patterns match primitive; tooltip never holds essential information | Planned; add Radix primitives per use |
| `DataTable` / `ResponsiveList` | Sortable table; stacked mobile rows; empty/loading/error | Semantic headers, mobile equivalent, no horizontal overflow | Planned shared pattern |
| `Calendar` / `CalendarCell` | Today, selected, has-record, leave/holiday, outside-month | Keyboard date navigation and full date/status label | Planned shared pattern |
| `Progress` / `StatIndicator` | Determinate, indeterminate, empty | Text equivalent and source/denominator; never fabricate progress | Planned shared primitive |
| `Skeleton` / `EmptyState` | Geometry-matched loading; actionable empty | One parent live status; no skeleton announced as content | Planned shared primitives |
| `Toast` / `InlineNotice` | Success, info, warning, error, retry | Polite announcement; persistent errors remain visible | Planned; add Radix only when needed |
| `AutosaveStatus` / `SyncConflict` | Saving, local saved, synced, offline, retrying, conflict | Distinguish device save from cloud acknowledgement; preserve both conflict versions | Planned shared pattern |
| `CommandPalette` | Search, route, command; empty/loading/error | Ctrl/Cmd+K, focus on open, Escape, roving keyboard selection | Planned; no commands for unshipped features |
| `GlobalSearch` | Recent, results, no results, offline, error | Debounced, scoped, result source and local/cloud status | Planned |
| `QuickCapture` | Activity, task, note, meeting only as modules ship | Opens from anywhere; draft is retained on close/failure | Planned |
| `NotificationCenter` | Unread/read, empty, permission off, offline | Generic preview by default; permission is opt-in | Planned |
| `ChartFrame` | Loading, data, empty, error; responsive sizes | Accessible text summary and non-color encodings; lazy-load charts | Planned |
| `ReportPreview` / `PrintLayout` | Screen preview, A4 print, export error | Source range, page structure, print stylesheet, no generated claims | Planned |

**Component contribution rule:** before adding a component, search this inventory and existing UI. Prefer a shared component when a pattern is used in two or more modules; otherwise keep a small local composition until a second real use exists. No ad hoc token values in feature markup unless the value is a documented one-off chart datum or source asset.

## 15. Localization, PWA, and report presentation

### Application footer

- Use one compact footer pattern across authenticated workspace pages, with a short page-specific privacy or measurement note only when it helps the current workflow.
- Include a direct link to **Privacy & data** and legal documents where appropriate; keep footer links keyboard accessible, visibly focused, and easy to tap on mobile.
- Keep the shared-device sign-out reminder concise. Describe privacy accurately and avoid implying guarantees beyond account authentication and the documented data controls.
- Respect the fixed mobile navigation and device safe area so the footer remains readable and reachable without being covered.

### Localization and regional preferences

- Keep the IANA timezone configurable in profile settings and use it for day boundaries, attendance attribution, and displayed instants. Preserve date-only values as local calendar dates; do not convert them through UTC.
- Add a user preference for 12-hour or 24-hour time and a configurable first weekday. Default the first weekday from locale only when no explicit user choice exists.
- Use `Intl.DateTimeFormat` and `Intl.NumberFormat` with the user's locale, timezone, and clock preference. Do not concatenate localized date strings manually.
- Respect the internship's configured working weekdays independently from locale/week-grid ordering. Handle overnight shifts and daylight-saving ambiguity with an explicit user choice.
- Keep date inputs, report ranges, calendar labels, and exports consistent. Store UTC instants and timezone context where a wall-time interpretation matters.

### PWA and installation experience

- Use the supplied square and maskable SVG icons as source assets; add platform-specific raster exports only if the target installation surface requires them.
- After design approval, add a web manifest with name, short name, theme/background colors, display mode, start URL, and `any` plus `maskable` icons. Offer install guidance only when the browser exposes a real install opportunity; do not nag.
- A service worker may cache the versioned app shell and static assets. It must not cache private Firestore responses or journal bodies. Offline journal drafts remain in UID-scoped IndexedDB under the product's explicit local-data policy.
- Show a persistent but compact Offline / Cached / Sync pending state and last successful sync where available. Explain stale cached content and provide retry/update controls.
- Test install prompts, safe-area navigation, offline launch, update recovery, and account switching. No push permission by default; notifications are in-app unless users explicitly opt in.

### Professional reports and print

- Report preview is a source-record composition step: list included modules, date range, timezone, incomplete-source warnings, and any omitted private fields before export.
- Print on A4 with a restrained title page/header, internship and date-range metadata, readable section hierarchy, repeated table headers, and footer/page numbers where supported by the browser print engine.
- Use print-specific typography, high-contrast rules, white background, visible link destinations, and `break-inside: avoid` for short rows/cards. Do not rely on dark-theme backgrounds or color alone.
- Charts use static SVG in print with a nearby text summary and source range. Ensure tables and charts remain legible in grayscale.
- Browser print-to-PDF is the initial free-first path. Evaluate a PDF dependency only if measured browser differences prevent reliable A4 output; do not add a paid or server-rendered PDF service by default.

## 16. Implementation and validation sequence

1. **Design-governance review — approved.** Scope and release boundaries remain governed by the technical specification.
2. **Design tokens and theme foundation — complete:** semantic CSS variables, Light/Dark/System resolution, anti-flash bootstrap, persistent local/account preference, circular reveal with CSS fallback, reduced-motion behavior, and validation across the current auth/workspace surfaces.
3. **Application shell — core complete:** collapsible desktop sidebar, responsive top bar and mobile navigation, internship context, accessible profile disclosure, and only currently implemented destinations. Search, notifications, and route transitions wait for their real features/routes.
4. **Core screen visual pass — in progress:** Dashboard, Daily Journal/Work Log, Tasks, and Attendance. The development-only `/design-review` gallery uses isolated, clearly labeled in-memory examples; it is not a production route and does not persist sample metrics as user records.
5. **Remaining Version 1 screens:** Internship details/history, Skills & Learning, weekly reflections, Settings, and export surfaces.
6. **Version 1.5 screens:** goals, Knowledge Vault, achievement/feedback, recurring tasks, global search/reminders, reports/templates.
7. **Version 2.0 surfaces:** AI draft review for CV/interview/report helpers, with explicit user approval before saving.
8. **Interaction pass:** command palette, Quick Capture, Radix dialogs/popovers, toasts, keyboard shortcuts, responsive navigation and undo where safe.
9. **Quality gate:** component gallery in both themes; Playwright at 320/390/768/1024/1440 px; axe checks; keyboard-only flows; reduced-motion test; contrast audit; no horizontal overflow; chart/table empty/loading/error/print states; real-record-only visualizations.

### Acceptance gates

- Every design token has a light and dark value; normal text/surface pairs meet 4.5:1 and meaningful non-text control affordances meet 3:1. Subtle separators are not treated as control outlines.
- Theme choice supports Light/Dark/System, persists without a startup flash, and has both View Transition and circular CSS fallback behavior.
- `prefers-reduced-motion` disables non-essential reveal and progress animations.
- Every visible control has keyboard operation, an accessible name, a focus state, and a meaningful result or a clearly unavailable state.
- Desktop and mobile show equivalent core actions; mobile alternatives replace, rather than squeeze, wide tables and calendars.
- Loading, empty, offline, conflict, success, and error states are designed for every data-backed module before it is considered complete.
- No placeholder control, seeded fictional metric, or chart implies real user data exists.
- Inspect every shipped screen in Light and Dark at desktop, tablet, and mobile widths; verify keyboard/focus order, reduced motion, offline/sync/conflict states, and print output.
- Do not mark the design system complete until navigation, typography/spacing, WCAG contrast, responsive charts/tables, PWA install/offline behavior, and account-switch privacy have been reviewed.
