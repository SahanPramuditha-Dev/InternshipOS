# Team Workspace Research and Feature Plan

**Prepared:** 2026-12-07  
**Status:** Research plus team collaboration MVP implementation; deployment and emulator validation remain.  
**Scope:** Shared development teams, projects, and tasks. This is a separate collaboration model from a user's private internship workspace.

## Executive summary

InternshipOS currently supports an individual user managing their internship and private work records. It does not support a team sharing a project board. A team workspace is feasible, but it is a substantial product expansion because membership, invitations, authorization, shared task ownership, notifications, account deletion, and privacy all need new rules and data models.

Recommended direction: introduce a **Team** container that can own multiple **Projects**. Each project has a shared task board and list. Start with a small, explicit role model and a deliberately narrow workflow. Keep personal internship records private and outside the team data tree. Do not migrate or expose existing personal tasks automatically.

## Current product: what exists

- Firebase Authentication gates a single user's profile and personal workspace.
- Internship and productivity records are stored under `users/{uid}/internships/{internshipId}/...`.
- Tasks have personal-workspace CRUD, status, due dates, subtasks, and progress updates. They belong to one user's internship and are not assignable to other users.
- Journals, attendance, skills, goals, reports, and notifications follow the same user-owned model.
- Firestore Rules use owner checks and internship ownership checks. There are no team memberships or role-based shared record rules.
- The product navigation and workspace shell assume one user's active internship context.
- Account export, workspace reset, internship deletion, and account deletion operate on data owned beneath the user's profile.

## Gaps to close

| Area | Current state | Team feature gap |
|---|---|---|
| Tenant model | User profile is the data boundary | Team identity, membership, project ownership, and membership index |
| Access control | Owner-only checks | Roles, membership lifecycle, team and project-level authorization |
| Invitations | No collaboration invite flow | Verified identity, expiring invites, acceptance, revocation, replay protection |
| Projects | Internship records act as personal context | Shared projects independent of an internship |
| Tasks | Private, internship-scoped tasks | Shared assignees, project status workflow, board/list views, comments and audit history |
| Visibility | Private user records | Clear private-versus-shared boundary and no accidental sharing of journals or attendance |
| Notifications | Personal notification records | Assignment, comment, mention, and membership events scoped to team access |
| Deletion and ownership | User deletion removes their private subtree | Member departure, task reassignment, team owner transfer, and retained team records |
| Queries and cost | Queries scoped to one UID/internship | Membership lookups, team/project pagination, indexes, and bounded board queries |
| Product navigation | One internship-centric shell | Team switcher, team/project routes, empty states, and personal/team context clarity |

## External product research

### Jira

Jira's team-managed model is a useful reference for a small team: it offers a self-contained project/space and a simple default role set. Its documented defaults distinguish administrators, members, and viewers; access can be open, limited, or private. Member capabilities include creating, editing, commenting on, and moving work items through statuses. The backlog and board provide separate planning and execution surfaces, with status-to-column mapping.

Sources: [Jira team-managed access and roles](https://support.atlassian.com/jira-software-cloud/docs/manage-how-people-access-your-team-managed-project/), [adding a team to a board](https://support.atlassian.com/jira-software-cloud/docs/add-your-team-to-team-managed-boards/), [Jira backlog](https://support.atlassian.com/jira-software-cloud/docs/enable-the-backlog/), [board columns and status mapping](https://support.atlassian.com/jira-software-cloud/docs/configure-columns/).

### ClickUp

ClickUp demonstrates a broader hierarchy: Workspace, Spaces, Folders, Lists, and tasks. Access can inherit from public or private locations, with additional permissions on individual locations and tasks. Its task model combines assignees, comments, activity history, subtasks, relationships, and custom fields. This is powerful, but reproducing the complete hierarchy and its inheritance rules would be too much for an initial InternshipOS release.

Sources: [ClickUp Spaces](https://help.clickup.com/hc/en-us/articles/6309466958103-Intro-to-Spaces), [sharing locations and tasks](https://help.clickup.com/hc/en-us/articles/6309266954263-Share-Spaces-Folders-Subfolders-Lists-and-tasks), [inviting people and assigning access](https://help.clickup.com/hc/en-us/articles/6310498173079-Invite-people-to-your-Workspace), [ClickUp tasks, comments, and activity](https://help.clickup.com/hc/en-us/articles/10552031987735-Intro-to-tasks).

### Product recommendation from the research

Borrow Jira's simple project-level team boundary and starter roles. Borrow ClickUp's essential task detail—assignees, comments, and activity history—but defer its deep location hierarchy and per-task permission inheritance. This keeps collaboration understandable and gives Firestore Rules a tractable first permission model.

## Proposed product model

### Core hierarchy

```text
User account
├── Personal internship workspace (existing, private)
└── Teams
    └── Projects
        └── Tasks
            ├── Comments
            └── Activity history
```

- A **Team** is a collaboration boundary with a name, owner, members, and role policy.
- A **Project** belongs to one team and has a name, description, status, and optional date range.
- A **Task** belongs to one project. It has a title, description, status, priority, optional assignee, reporter, due date, timestamps, and revision.
- A project initially has Board and List views over the same task records. Do not maintain duplicate view-specific data.
- A task may have comments and an append-only activity history. Every actor is a team member at the time of the action.

### Starter roles

| Role | Team actions |
|---|---|
| Owner | Full control; transfer ownership; manage members and team settings; archive/delete team |
| Admin | Invite/remove members; create/manage projects; manage team work |
| Member | View projects; create and update tasks; assign eligible team members; comment |
| Viewer | Read projects and tasks only |

Keep V1 project access consistent with team membership: all members can see all projects in their team. Add private projects or guest-level access only after real use cases and a formal role matrix are established. A task assignee must be an active member of the task's team.

## Proposed Firestore model

Keep team-owned records outside `users/{uid}` so shared project data does not inherit the personal account's lifecycle or privacy semantics.

```text
teams/{teamId}
  name, ownerUid, createdBy, createdAt, updatedAt, status
  members/{uid}
    role, status, joinedAt, invitedBy
  projects/{projectId}
    name, description, status, createdBy, createdAt, updatedAt
    tasks/{taskId}
      title, description, status, priority, assigneeUid?, reporterUid,
      dueDate?, orderKey, revision, createdAt, updatedAt
      comments/{commentId}
      activity/{activityId}
  invitations/{inviteId}
    email, role, tokenHash, expiresAt, invitedBy, status

users/{uid}/teamMemberships/{teamId}
  teamId, role, joinedAt
```

The team membership document is authoritative for Rules checks. The user-side membership entry is a discovery index for listing a user's teams; trusted code must maintain it consistently. Never trust a client-provided role or membership claim without validating the authoritative membership document.

This is a starting proposal, not a final schema. Confirm Firestore Rules access-call limits, query patterns, deletion behavior, and indexes with emulator-backed prototypes before locking paths.

## Phased delivery plan

### Phase 0 — Product and security decisions

- Confirm target users: student development teams, internship project groups, or both.
- Decide whether users can create multiple teams and whether one project can ever belong to more than one team.
- Set team size limits and the initial supported roles.
- Define invitation delivery, expiration, acceptance, and revocation.
- Define team owner departure, member removal, project archival, and retention rules.
- Document which personal data is never shared: internship details, journals, attendance, supervisor contacts, private evidence, and personal reports.
- Write data classification, threat model, authorization matrix, and query/index plan before adding shared writes.

**Gate:** every read/write action has an owner/member/admin rule; account deletion and team ownership transfer have defined outcomes.

### Phase 1 — Team and project foundation

- Add a team switcher and team list/creation flow.
- Create a team with its creator as owner.
- Add member list, role display, and basic project create/edit/archive flows.
- Use direct team membership documents and secure Rules for every team/project read and write.
- Add emulator tests proving a nonmember cannot discover or read another team's records.

**Gate:** two-team/two-user isolation passes; only authorized roles can manage memberships and projects; queries are bounded and paginated.

### Phase 2 — Shared task board MVP

- Add project Board and List views over a single task collection.
- Add create/edit task, status, priority, due date, assignee, reporter, and task detail.
- Start with fixed statuses: To do, In progress, In review, Done. Do not add customizable workflows yet.
- Validate assignee membership on every assignment.
- Add cursor pagination, project filters, and an unassigned view.
- Keep personal tasks unchanged; do not copy them into projects.

**Gate:** a member can create and update shared tasks; a viewer cannot mutate them; invalid assignees and cross-team task IDs are rejected by Rules.

### Phase 3 — Collaboration and trust

- Add email invitations with expiring, single-use acceptance through trusted Functions or another trusted server boundary.
- Add member role changes/removal and ownership transfer.
- Add task comments and append-only activity records for status, assignee, and due-date changes.
- Add in-app notifications for assignment and comments, with team membership checked at delivery and read time.
- Handle removed members: revoke access immediately, keep authored comments/history, clear or reassign their open tasks by explicit admin action.

**Gate:** expired/replayed invitations fail; role changes take effect immediately; removed users cannot read cached/fresh team data; activity actors and timestamps cannot be forged.

### Phase 4 — Planning depth and scale

- Add backlog/sprint planning only if pilot teams request it.
- Consider subtasks, task relationships, labels, custom fields, saved filters, and configurable statuses in separate increments.
- Add mentions and notification preferences after assignment/comment delivery proves useful.
- Measure query reads, index growth, Rules document lookups, notification volume, and board performance before adding automation.

**Gate:** demonstrate sustained board performance, bounded query/cost behavior, and accessible keyboard alternatives to drag-and-drop.

## Cross-cutting implementation requirements

### Authorization and data isolation

- Firestore Rules are authoritative; hiding UI controls is not security.
- Test member, viewer, admin, removed-member, nonmember, and cross-team cases with the Firebase Rules emulator.
- Scope every task query by team and project. Firestore Rules do not act as result filters.
- Validate actor, assignee, role, parent IDs, allowed fields, state transitions, and immutable timestamps.
- Restrict invitations, membership creation, ownership transfer, and destructive team operations to trusted server code.

### Personal data and account lifecycle

- Do not place team records underneath a user's profile; otherwise deleting a user could delete shared records.
- Personal internship export remains personal. Define a separate team/project export policy if needed.
- Removing a team member removes their membership, not team-authored history.
- Account deletion must remove membership indexes and either transfer ownership or block deletion until a team is transferred/closed. It must never silently erase a team with other members.
- No personal journal, attendance, supervisor, or skill evidence is visible to teammates without a separate explicit sharing flow.

### Existing platform gaps to account for

- Current `isOwner` / `hasInternship` Rules helpers cannot authorize multi-user team access without a new membership-based policy.
- Account/workspace deletion Functions assume the caller owns a UID-scoped subtree; they need new membership cleanup and owner-transfer behavior.
- Current user notifications are personal. Team events need membership-safe recipient selection and lifecycle handling.
- Current route shell and query keys assume one UID/internship context; add teamId/projectId to routes, query keys, and invalidation.
- Current CI has no deployment workflow, and production Firebase environment separation/App Check enforcement remain unverified. A team feature increases the impact of configuration mistakes, so release gates must include both.

## Decisions to make before implementation

1. Is the initial user a student team building a shared project, or an internship group coordinating work?
2. Should each person create a team, or should teams be created by a designated owner/admin?
3. Are all team projects visible to all members in V1?
4. Should invitations be email-based, link-based, or both?
5. When a member leaves, who is responsible for reassigning their open tasks?
6. Should V1 include comments, or launch first with assignments and status only?

**Recommended defaults:** support small development teams; any verified user can create one team; all projects visible to team members; email invitations with acceptance; admins explicitly reassign work; include comments and activity from the initial shared-task release.

## Current conclusion

This is not a small extension to the existing internship task board. It introduces a multi-tenant authorization model. The safest path is additive: create team-owned records, prove isolation with emulator tests, then ship projects and shared tasks without changing the privacy model of existing personal records.

## Implementation progress (2026-12-07)

The initial foundation has now been added:

- `/teams` provides a separate team-project workspace in desktop and mobile navigation.
- Verified users can create a team; team, owner membership, and user discovery index are written atomically.
- Owners/admins can create and archive projects. Team members can create shared tasks with status, priority, assignee, and due date, then update status on the board.
- Firebase callable Functions handle secure invitations, email-matched acceptance, member role changes/removal, invite revocation, and ownership transfer.
- Members can edit tasks and post immutable comments. Functions create task activity history and in-app notifications when work is assigned.
- Task members can explicitly post an immutable work log with a work date, optional minutes, and a short update. It is stored on the shared task; personal daily logs, activities, and attendance are unchanged and stay private.
- Firestore Rules use `teams/{teamId}/members/{uid}` as the authoritative access check and keep all personal internship collections untouched.
- Account deletion blocks current team owners until transfer and cleans up ordinary team memberships.

**Known MVP limitation:** invitation Functions require `APP_BASE_URL` set to the canonical app origin and Resend credentials configured as Firebase Functions secrets. The verified sending domain is `notify.internshipos.sahanpramuditha.com`; the queue is delivered by a self-managed Functions trigger, with no Firebase Mail Extension dependency. The Functions and Firestore Rules have not yet been deployed or emulator-validated. Add and run Rules emulator cases for owner bootstrap, invitation acceptance/replay/expiry, nonmember isolation, role enforcement, removed-member denial, ownership transfer, and invalid assignees before release. Task assignment notification is in-app only; email/push notifications remain out of scope.

### Deployment configuration

Set `APP_BASE_URL` to `https://internshipos.sahanpramuditha.com` and `EMAIL_FROM` to `InternshipOS <team@notify.internshipos.sahanpramuditha.com>` in the Firebase Functions parameter environment before deploying. Store `RESEND_API_KEY` as a Firebase Functions secret; never commit it or place it in client configuration. Keep the invite mail queue restricted to trusted server writes. Firebase Functions deployment requires the Blaze billing plan even when usage is expected to fit within the published no-cost quotas; use budget alerts and spend limits. Cloudflare Workers has a free request tier, but this repository does not include a Cloudflare implementation; connecting it to Firebase would require a separate Google identity/token and Firestore REST integration. Keep Functions in Firebase for the MVP to use its existing Admin SDK, callable authentication, and Firestore triggers.
