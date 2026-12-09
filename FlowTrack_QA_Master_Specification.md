# FlowTrack Enterprise Application — Comprehensive QA Master Specification & Test Authoring Guide

> **Document Type:** End-to-End System Functional Specification & QA Test Case Blueprint  
> **Target Audience:** QA Engineers, Automation Engineers, Product Managers, Developers  
> **System Name:** FlowTrack (Scaloz FlowTrack)  
> **Version:** 2.0 Enterprise  
> **File Format:** Markdown (`.md`)  

---

## Table of Contents
1. [System Architecture & Technology Stack](#1-system-architecture--technology-stack)
2. [User Roles, Authentication & Access Control](#2-user-roles-authentication--access-control)
3. [Global Navigation & Workspace Layout](#3-global-navigation--workspace-layout)
4. [Project Management & Configuration](#4-project-management--configuration)
5. [Task Lifecycle & PM Review Queue Workflow](#5-task-lifecycle--pm-review-queue-workflow)
6. [Issue / Task Data Model & Modals](#6-issue--task-data-model--modals)
7. [Backlog & Sprint Planning (Scrum Projects)](#7-backlog--sprint-planning-scrum-projects)
8. [Sprint Board](#8-sprint-board)
9. [Kanban Board](#9-kanban-board)
10. [Board Settings & Column Management](#10-board-settings--column-management)
11. [Excel / CSV Data Export Engine](#11-excel--csv-data-export-engine)
12. [Roadmap & Timeline (Gantt)](#12-roadmap--timeline-gantt)
13. [Financial Analytics & Budget Engine](#13-financial-analytics--budget-engine)
14. [Releases & Version Management](#14-releases--version-management)
15. [Insights, Velocity & Burndown Analytics](#15-insights-velocity--burndown-analytics)
16. [Work Logging & Time Tracking](#16-work-logging--time-tracking)
17. [My Tasks & My Submitted Tasks](#17-my-tasks--my-submitted-tasks)
18. [Notifications & Alert Engine](#18-notifications--alert-engine)
19. [Management Console (Admin / Manager)](#19-management-console-admin--manager)
20. [Comprehensive QA Test Scenarios & Edge Cases](#20-comprehensive-qa-test-scenarios--edge-cases)

---

## 1. System Architecture & Technology Stack

### 1.1 Backend
- **Framework:** Spring Boot 3.x (Java 17+)
- **Database:** PostgreSQL (AWS RDS compatible) with Hibernate 6 / JPA
- **Connection Pool:** HikariCP with optimized pooling
- **Security:** Spring Security, JWT (JSON Web Tokens) with Bearer Authentication
- **Multi-Tenancy:** Multi-tenant database architecture with Tenant routing (`tenant_db_id`)
- **Mail Service:** Enterprise JavaMailSender with HTML templated automated email notifications
- **Compression:** GZIP compression on REST endpoints for optimized payload delivery

### 1.2 Frontend
- **Framework:** React 18+ with TypeScript
- **Build Tool:** Vite
- **Routing:** React Router v6 (`future={{ v7_startTransition: true, v7_relativeSplatPath: true }}`)
- **Styling:** Vanilla CSS & TailwindCSS utility tokens (custom styled design system)
- **Icons:** Lucide React
- **Rich Text Editing:** Custom Rich Text Editor with attachment upload support

---

## 2. User Roles, Authentication & Access Control

### 2.1 User Roles
| Role | Code | Permissions & Responsibilities |
|---|---|---|
| **Administrator** | `ADMIN` | Full system access. Create/edit/delete any project, manage all users, reset credentials, override workflows, access Management Console, approve/reject tasks, modify budgets, configure columns. |
| **Project Manager** | `MANAGER` | Project management access. Approve/reject review queue tasks, manage sprints, configure board columns, assign/reassign developers, edit budgets and project deadlines, view financial reports. |
| **Team Member / Developer** | `USER` | Standard operational access. Create tasks (submits to PM review queue unless Bug), move assigned tasks across board columns, log work time, comment, link work items, update completion status. |

### 2.2 Authentication & SSO Workflow
1. **SSO Redirect (`SSORedirect`):**
   - Unauthenticated requests automatically redirect to Scaloz Workspace (`workspacetest.scaloz.com` in production or localhost port `3000` in dev).
   - Preserves `redirect_to` query parameter for seamless return after authentication.
2. **Direct Authentication:**
   - Endpoint: `POST /api/auth/login` (email + password).
   - Returns JWT token, user object (ID, name, email, role, `empId`, `passwordResetRequired`).
3. **Password Reset Flow:**
   - If `passwordResetRequired === true`, user is forced to `/reset-password` and blocked from accessing `/dashboard`.
   - Forgot Password endpoint: `POST /api/auth/forgot-password`.
   - Reset Password endpoint: `POST /api/auth/reset-password`.
4. **Session Guard (`DashboardRouteGuard`):**
   - Checks `isAuthenticated()`.
   - Validates user token expiry.
   - Handles route protection based on user role (e.g., Management Console only accessible to `ADMIN` and `MANAGER`).

---

## 3. Global Navigation & Workspace Layout

### 3.1 Top Navigation Bar
- **Logo / Brand:** Scaloz FlowTrack branding with link to `/dashboard`.
- **Global Search:** Instant modal search across task codes, titles, and descriptions.
- **Quick Create Button ("+ Create"):** Opens `CreateIssueModal` globally from any page.
- **Notifications Icon:** Unread notification count badge with dropdown and link to `/dashboard/notifications`.
- **User Profile Menu:** Displays avatar with initials/role styling, link to Profile, Settings, and Logout.

### 3.2 Sidebar Navigation (Context-Aware)
- **Global Links:**
  - `Dashboard` (`/dashboard`)
  - `Projects` (`/dashboard/projects`)
  - `My Tasks` (`/dashboard/my-tasks`)
  - `My Submitted Tasks` (`/dashboard/my-submitted-tasks`)
  - `PM Review Queue` (`/dashboard/pm-review-queue`) *(Visible to Manager/Admin)*
  - `Financial Analytics` (`/dashboard/financials`)
  - `Management Console` (`/dashboard/management-console`) *(Admin/Manager only)*
  - `Notifications` (`/dashboard/notifications`)
  - `Settings` (`/dashboard/settings`)
- **Project-Specific Submenu (When within a Project):**
  - **Scrum Projects:** `Sprint Board`, `Backlog`, `Roadmap`, `Releases`, `Insights`, `Financials`, `Board Settings`, `Project Details`, `Archived`.
  - **Kanban Projects:** `Kanban Board`, `Roadmap`, `Releases`, `Insights`, `Financials`, `Board Settings`, `Project Details`, `Archived`.

---

## 4. Project Management & Configuration

### 4.1 Project Attributes
- **Name:** Project title (e.g., `TYU`, `Scaloz Core`).
- **Project Key / Prefix:** Auto-generated 2-4 uppercase characters used in task codes (e.g., `TYU-1`, `SC-45`).
- **Project Type:**
  - `SCRUM`: Enables Sprints, Backlog management, Story Points, Sprint Burndown, and Velocity charts.
  - `KANBAN`: Continuous flow board without sprint iterations.
- **Description & Objective:** Markdown/rich description of scope.
- **Category:** Functional classification.
- **Deadline / Target Date:** Project delivery date.
- **Team Members:** List of assigned users (`ADMIN`, `MANAGER`, `USER`).
- **Budget Configurations:**
  - Total Budget (Currency amount).
  - Contingency Percentage (e.g., 10%).
  - Default Hourly Rate ($/hr).
  - Cost per Story Point ($/SP).
  - Budget Allocation Method: `STORY_POINT_WEIGHTED`, `CATEGORY_BASED`, `TIME_BASED`.

### 4.2 Project CRUD Operations
- `GET /api/projects` — Fetch accessible projects.
- `GET /api/projects/{id}` — Fetch complete project details with team members.
- `POST /api/projects` — Create project. Auto-initializes default columns:
  - Scrum: `To Do`, `In Progress`, `Done`, `UAT`
  - Kanban: `To Do`, `In Progress`, `In Review`, `Done`, `UAT`
- `PUT /api/projects/{id}` — Update project metadata, team members, or budget.
- `DELETE /api/projects/{id}` — Soft delete / archive project.

---

## 5. Task Lifecycle & PM Review Queue Workflow

```
+---------------------------------------------------------------------------------+
|                               TASK CREATION                                     |
|  - Created by ADMIN/MANAGER: Auto-approved -> Goes to "To Do" / SPRINT / BACKLOG |
|  - Issue Type == "BUG": Auto-approved -> Bypasses PM review                     |
|  - Created by Standard USER: Goes to "Pending PM Review"                        |
+---------------------------------------------------------------------------------+
                                      |
                                      v
                       +-------------------------------+
                       |     PENDING PM REVIEW         |
                       | (Visible in PM Review Queue)  |
                       +-------------------------------+
                                      |
             +------------------------+------------------------+
             |                        |                        |
             v                        v                        v
     [APPROVE]                [REQUEST CLARIFICATION]      [REJECT]
             |                        |                        |
             |                        v                        v
             |              Status: "Awaiting Clarification" Status: "Rejected"
             |              User edits task & resubmits      (Archived / Closed)
             |                        |
             +------------------------+
             |
             v
+-----------------------------------------------------------------------------+
| If Unassigned: Status becomes "Approved Awaiting Assignment"                |
| If Assignee present: Status becomes "To Do"                                 |
+-----------------------------------------------------------------------------+
                                      |
                                      v
+-----------------------------------------------------------------------------+
|                           ACTIVE BOARD COLUMNS                              |
|   "To Do"  --->  "In Progress"  --->  "In Review" / "UAT"  --->  "Done"     |
+-----------------------------------------------------------------------------+
```

### 5.1 Rules of Task Transitions
1. **Unassigned Tasks:** Tasks approved without an assignee show in the PM queue as `Approved Awaiting Assignment` until a developer is assigned.
2. **Clarification Flow:**
   - PM clicks "Request Clarification" with a required comment.
   - Task status becomes `Awaiting Clarification`.
   - Submitter receives notification and email. Submitter edits description/fields to clarify.
   - Resubmitted task returns to `Pending PM Review`.
3. **Rejection Flow:**
   - PM clicks "Reject" with a mandatory justification comment.
   - Status becomes `Rejected`. Task is removed from active board.
4. **Completion Lock:**
   - When a task reaches `Done`, `completedAt` timestamp is recorded.
   - If a task has incomplete child subtasks, it cannot be transitioned to `Done`.
   - Inactive/completed issues cannot be transitioned backward without explicit supervisor permissions.

---

## 6. Issue / Task Data Model & Modals

### 6.1 Task Properties
| Field | Type | Description |
|---|---|---|
| `id` | Long | Unique primary key. |
| `taskCode` | String | Formatted identifier: `{PREFIX}-{sequence}` (e.g., `TYU-8`). |
| `projectSequence` | Long | Project-scoped sequence number. |
| `title` | String | Issue summary (Mandatory). |
| `description` | Text / HTML | Rich formatted description with images, checklists, tables. |
| `issueType` | Enum | `TASK`, `BUG`, `STORY`, `EPIC`, `SUBTASK`. |
| `priority` | Enum | `LOW`, `MEDIUM`, `HIGH`. |
| `status` | String | Column status name (e.g., `To Do`, `In Progress`, `Done`). |
| `storyPoints` | Integer | Effort estimation (Fibonacci: 1, 2, 3, 5, 8, 13, 21). |
| `assignee` | User Entity | Primary developer (`id`, `name`, `email`, `empId`). |
| `coAssignee` | User Entity | Secondary collaborator / peer reviewer (`id`, `name`, `email`). |
| `reporter` | User Entity | Creator / submitter (`id`, `name`, `email`). |
| `sprint` | Sprint Entity | Sprint association (if Scrum). |
| `parentTask` | Task Entity | Parent issue (if this is a subtask). |
| `subTasks` | List<Task> | Child subtasks. |
| `dueDate` | Date | Target completion date. |
| `createdAt` | DateTime | Timestamp when created. |
| `completedAt` | DateTime | Timestamp when moved to Done. |
| `tags` | List<String> | Custom categorical labels. |
| `attachments` | List<String> | Uploaded file URLs (PNG, JPEG, PDF, DOC, ZIP). |
| `fixVersion` | Version | Target release version. |
| `affectsVersion` | Version | Affected release version (especially for Bugs). |
| `allocatedBudget` | Double | Currency budget assigned to this task. |
| `actualCost` | Double | Currency cost spent based on logged hours. |

### 6.2 Modals
1. **`CreateIssueModal`:**
   - Allows selecting: Project, Issue Type, Title, Description (Rich Text), Priority, Story Points, Assignee, Co-Assignee, Reporter, Sprint, Due Date, Tags, Attachments.
2. **`TaskDetailModal`:**
   - Full edit modal with live inline updating, tabbed view (Details, Subtasks, Work Logs, Activity History, Comments, Linked Work Items).
   - Allows changing status, reassigning, logging work, adding attachments, and deleting.

---

## 7. Backlog & Sprint Planning (Scrum Projects)

### 7.1 Features
- **Sprint Containers:**
  - Displays Active Sprint at top, followed by Planned Sprints, and the Backlog pool at the bottom.
  - Header shows: Sprint Name, Date range, Duration, Story Points total, Issue count.
- **Sprint Operations:**
  - **Create Sprint:** Creates a new planned sprint (`Sprint 1`, `Sprint 2`, etc.).
  - **Start Sprint:** Activates a planned sprint. Validates that no other sprint is currently active.
  - **Complete Sprint:** Completes active sprint. Moves incomplete tasks to Backlog or Next Sprint.
  - **Edit Sprint:** Modify sprint name, goal, start date, and end date.
  - **Delete Sprint:** Deletes sprint container; issues are returned to Backlog.
- **Drag-and-Drop Organization:**
  - Move issues between Backlog and Sprints.
  - Reorder issues within a sprint (updates `orderIndex`).
  - Move to top / Move to bottom quick actions.

---

## 8. Sprint Board

### 8.1 Layout & Toolbar
- **Eyebrow Header:** `ACTIVE ITERATION · IN PROGRESS`.
- **Sprint Title:** e.g., `Sprint 2 Board`.
- **Top Actions Row:**
  1. **Search Bar (`[ Q Search task or bug #... ]`):**
     - Instant client-side filtering.
     - Matches: task key (e.g., `TYU-8`), title, description, issue type, category, assignee name, numeric ID, or sequence number (with or without `#`).
     - Includes `X` button to clear search.
  2. **Filter by Date Button:**
     - Calendar dropdown with `Start Date` and `End Date` selectors.
     - Red dot indicator when active; "Clear Filters" button.
  3. **Status / Assignee Toggle:**
     - `Status`: Groups tasks into columns (`To Do`, `In Progress`, `Done`, etc.).
     - `Assignee`: Collapsible swimlanes per team member.
  4. **Team Avatars:**
     - Displays circular initials of assigned team members with click to open `TeamMembersModal`.
  5. **Complete Sprint Button:**
     - Primary button to trigger the completion modal.
  6. **Export Excel Button (`Download` icon + "Export Excel"):**
     - Downloads all active board tasks as a UTF-8 BOM CSV.
  7. **More Options (`...`):**
     - Dropdown menu with: Edit Sprint Dates, Board Settings, Export to Excel.
- **Progress Bar & Stats:**
  - Displays Sprint date range, days left, total tasks.
  - Story point progress: `X of Y points · Z%` with visual progress bar.
- **Columns & Cards:**
  - Drag-and-drop cards between columns.
  - Dragging updates task status in database immediately.
  - Column header shows column name, status badge, and task count.
  - "+ Create task" button in each column to quick-add an issue.

---

## 9. Kanban Board

### 9.1 Layout & Toolbar
- **Eyebrow Header:** `{PROJECT_NAME} · GLOBAL WORKFLOW · CONTINUOUS DELIVERY NODE`.
- **Title:** `{PROJECT_NAME} board.`.
- **Top Actions Row:**
  1. **Search Bar (`[ Q Search task or bug #... ]`):**
     - Matches exact styling, placeholder, clear button, and filter criteria as Sprint Board.
  2. **Filter by Date:** Date range picker.
  3. **Status / Assignee Toggle:** Standard column view vs. Assignee swimlane view.
  4. **Team Avatars:** Visual team representation.
  5. **Export Excel Button:** Downloads Kanban tasks as CSV.
  6. **More Options (`...`):** Quick link to Board Settings and Excel export.
- **Dynamic Columns:**
  - Supports adding custom columns (e.g., `Testing`, `Deployment`).
  - Supports renaming and deleting custom columns.
  - Seamless drag-and-drop of cards across columns.

---

## 10. Board Settings & Column Management

### 10.1 Column Configurations
- **Endpoint:** `/api/columns?projectId={id}`
- **Default Columns:**
  - Scrum: `To Do`, `In Progress`, `Done`, `UAT`
  - Kanban: `To Do`, `In Progress`, `In Review`, `Done`, `UAT`
- **Actions:**
  - **Add Column:** Custom name, order index.
  - **Rename Column:** Edit column title.
  - **Reorder Columns:** Move columns left or right.
  - **Delete Column:** Deletes column if empty; moves existing tasks to default column.
  - **Work In Progress (WIP) Limits:** Optional maximum task threshold per column with visual warning indicator when exceeded.

---

## 11. Excel / CSV Data Export Engine

### 11.1 Column Schema & Ordering
The export feature outputs a standardized CSV with UTF-8 BOM (`\uFEFF`) to ensure seamless opening in Microsoft Excel without character encoding corruption.

| Column Index | Header Name | Source Data & Transformation | Formatting Rule when Empty / Missing |
|---|---|---|---|
| **A** | `Task Key` | `getTaskCode(id, projectName, projectSequence)` (e.g., `TYU-1`) | Mandatory, never blank |
| **B** | `Title` | Task summary string | Cleaned of HTML and escaped |
| **C** | `Description` | Task description stripped of HTML tags | Blank string `""` |
| **D** | `Issue Type` | `TASK`, `BUG`, `STORY`, `EPIC`, `SUBTASK` | Defaults to `TASK` |
| **E** | `Status / Column` | Current column name | Normalized status string |
| **F** | `Priority` | `LOW`, `MEDIUM`, `HIGH` | Defaults to `MEDIUM` |
| **G** | `Story Points` | Numeric estimation | `0` |
| **H** | `Assignee` | Primary assignee full name | `Unassigned` |
| **I** | `Assignee Email` | Primary assignee email address | Blank string `""` |
| **J** | `Co-Assignee` | Co-assignee full name | **Strictly Blank (`""`)** |
| **K** | `Co-Assignee Email` | Co-assignee email address | **Strictly Blank (`""`)** |
| **L** | `Reporter` | Task reporter full name | User full name |
| **M** | `Reporter Email` | Task reporter email address | User email string |
| **N** | `Sprint` *(Sprint Board only)* | Active sprint name | Sprint name or blank |
| **O** | `Project` | Project name string | Project name |
| **P** | `Due Date` | `task.dueDate` formatted as `MM/DD/YYYY` | `-` |
| **Q** | `Created Date` | `task.createdAt` formatted as `MM/DD/YYYY` | `-` |
| **R** | `Completed Date` | `task.completedAt` formatted with date and time | `-` |

### 11.2 Critical Export Logic & QA Assertions
1. **Pure Blank Co-Assignee Columns:**
   - If a task does not have a co-assignee, Columns **J** and **K** MUST be completely empty/blank (`""`).
   - Words like `"null"`, `"undefined"`, or `"Unassigned"` must NEVER appear in the Co-Assignee or Co-Assignee Email columns.
2. **User Pool Resolution:**
   - If the task entity only contains a user ID or empId, the exporter cross-references `allUsers` and `project.teamMembers` to look up the full name and email.
3. **Filtered Export:**
   - If the user filters the board by Search Query or Date Range, the Excel exporter ONLY exports the currently displayed (filtered) tasks.

---

## 12. Roadmap & Timeline (Gantt)

### 12.1 Features
- **Visual Gantt Chart:**
  - Displays Epics, Stories, and Tasks on a calendar timeline.
  - Horizontal progress bars represent duration from `startDate` to `dueDate`.
- **Status Legend & Pill Styling:**
  - Status indicators follow the standardized color tokens:
    - `To Do`: Slate / Gray
    - `In Progress`: Blue
    - `In Review / Testing`: Indigo / Violet
    - `Done`: Green
- **Dependency Lines:**
  - Displays arrows linking parent tasks to child subtasks or blocked issues.
- **Zoom Levels:**
  - Day, Week, Month, Quarter views.

---

## 13. Financial Analytics & Budget Engine

### 13.1 Budget Calculation Models
1. **Story Point Weighted (`STORY_POINT_WEIGHTED`):**
   - `Allocated Budget = Task Story Points * Cost Per Story Point`
2. **Time Based (`TIME_BASED`):**
   - `Actual Cost = Logged Hours * Hourly Rate`
3. **Category Based (`CATEGORY_BASED`):**
   - Fixed budget allocation per category (e.g., Development, QA, Design).

### 13.2 Financial Dashboard Metrics
- **Total Budget:** Approved project funds.
- **Allocated Budget:** Sum of all task allocations.
- **Actual Cost (Spent):** Total monetary cost calculated from approved work logs.
- **Remaining Budget:** `Total Budget - Actual Cost`.
- **Contingency Fund:** Reserved percentage (e.g., 10% of total budget).

### 13.3 Overrun & Exhaustion Warnings
- **100% Budget Exhaustion:** Warning card and red banner appear when `Actual Cost >= Total Budget`.
- **Budget Overrun Alert:** Red alert banner explicitly stating:
  `"Budget Exhausted / Overrun: The actual cost ($X) has met or exceeded the allocated project budget ($Y). Further expenditures require authorization."`
- **Story Point Validation:** Task detail budget updates validate that cost allocations do not exceed contingency limits.

---

## 14. Releases & Version Management

### 14.1 Version States
1. **`UNRELEASED`:** Active development version. Issues can be assigned to this version.
2. **`RELEASED`:** Version has been shipped. Has a release date and changelog summary.
3. **`ARCHIVED`:** Read-only historical version.

### 14.2 Actions
- Create Version: Name, Description, Start Date, Release Date.
- Release Version: Moves all unresolved tasks to a subsequent version or Backlog.
- Version Progress Bar: Visual breakdown of issues in `To Do`, `In Progress`, and `Done` belonging to this release.

---

## 15. Insights, Velocity & Burndown Analytics

### 15.1 Sprint Burndown Chart
- **Y-Axis:** Story Points remaining.
- **X-Axis:** Sprint calendar days.
- **Ideal Guideline:** Linear downward slope from Total Points to 0 at sprint end.
- **Actual Guideline:** Stepped line reflecting actual completed tasks day by day.

### 15.2 Velocity Chart
- Compares committed story points vs. completed story points across past sprints.
- Average velocity used for future sprint capacity planning.

### 15.3 Team Workload Distribution
- Shows open vs. completed task distribution per team member.
- **Workload Assertion:** Open task count must strictly count active/in-progress issues, excluding completed (`Done`) issues.

---

## 16. Work Logging & Time Tracking

### 16.1 Logging Time
- **Modal:** Accessible from `TaskDetailModal` -> "Log Work".
- **Fields:**
  - `Time Spent`: Flexible human input (e.g., `2h 30m`, `1d 4h`, `45m`).
  - `Date Worked`: Calendar date.
  - `Remaining Estimate`: Options to (1) Automatically reduce, (2) Keep estimate, (3) Set to custom value.
  - `Description`: Work description.
- **Calculations:**
  - Automatically converts `d` (8h), `h` (60m), `m` to total seconds.
  - Increments `timeSpentSeconds` on task.
  - Dynamically updates `actualCost` in financials.

---

## 17. My Tasks & My Submitted Tasks

### 17.1 My Tasks (`/dashboard/my-tasks`)
- Displays all tasks where the logged-in user is the **Assignee** or **Co-Assignee**.
- Filterable by Status, Priority, Project, and Due Date.

### 17.2 My Submitted Tasks (`/dashboard/my-submitted-tasks`)
- Displays all tasks where the logged-in user is the **Reporter**.
- Shows submission status: `Pending PM Review`, `Approved`, `Rejected`, `Awaiting Clarification`.
- **Date Formatting:** Shows formatted calendar date (e.g., `Submitted 20 Nov 2026`) instead of relative duration.

---

## 18. Notifications & Alert Engine

### 18.1 Notification Triggers
| Event | In-App Notification | Automated Email Notification | Recipients |
|---|---|---|---|
| **Task Created** | Yes | Yes (if assigned) | Assignee |
| **Task Assigned / Reassigned** | Yes | Yes | New Assignee, Old Assignee |
| **Task Completed** | Yes | Yes | Reporter, Project Lead |
| **Task Reopened** | Yes | Yes | Reporter, Assignee |
| **Status Changed** | Yes | Yes | Assignee, Reporter |
| **PM Clarification Requested** | Yes | Yes | Task Reporter |
| **PM Task Rejected** | Yes | Yes | Task Reporter |
| **Budget Overrun Warning** | Yes | Yes | Project Manager / Admin |

---

## 19. Management Console (Admin / Manager)

### 19.1 User Administration
- **Onboard User:** Create new employee with Name, Email, Emp ID, Department, Role (`USER`, `MANAGER`, `ADMIN`).
- **Temporary Password & Forced Reset:** Generates initial password; sets `passwordResetRequired = true`.
- **Role Elevation:** Admin can promote users to `MANAGER` or `ADMIN`.
- **Lockout & Security:** Accounts automatically locked after 5 failed login attempts.

---

## 20. Comprehensive QA Test Scenarios & Edge Cases

### Test Suite 1: Authentication & Authorization
- **TC-AUTH-01:** Verify unauthenticated access to `/dashboard` redirects to SSO login.
- **TC-AUTH-02:** Verify forced password reset workflow when `passwordResetRequired === true`.
- **TC-AUTH-03:** Verify `USER` role is forbidden from accessing `/dashboard/management-console` and redirected to dashboard.
- **TC-AUTH-04:** Verify account lockout after 5 consecutive incorrect password submissions.

### Test Suite 2: Task Creation & PM Review Queue
- **TC-PM-01:** Verify task created by `USER` role is set to `Pending PM Review` and hidden from the active Sprint/Kanban board.
- **TC-PM-02:** Verify issue of type `BUG` created by `USER` role bypasses PM Review and lands immediately in `To Do`.
- **TC-PM-03:** Verify task created by `ADMIN` or `MANAGER` bypasses review and lands in active board.
- **TC-PM-04:** Verify PM "Approve" moves unassigned task to `Approved Awaiting Assignment`.
- **TC-PM-05:** Verify PM "Request Clarification" changes status to `Awaiting Clarification` and notifies submitter.
- **TC-PM-06:** Verify PM "Reject" moves task to `Rejected` and archives it.

### Test Suite 3: Sprint & Kanban Boards
- **TC-BRD-01:** Verify searching by task code (e.g., `TYU-1`) in Sprint Board filters cards in real time.
- **TC-BRD-02:** Verify searching by task code in Kanban Board filters cards in real time (identical behavior).
- **TC-BRD-03:** Verify search with `#` prefix (e.g., `#1`) matches project sequence and ID.
- **TC-BRD-04:** Verify Date Range filter isolates tasks created within specified bounds.
- **TC-BRD-05:** Verify switching to Assignee view groups cards under collapsible member swimlanes.
- **TC-BRD-06:** Verify drag-and-drop card transition persists on page refresh.

### Test Suite 4: Excel / CSV Export
- **TC-EXP-01:** Verify exported file contains UTF-8 BOM (`\uFEFF`) and opens in Excel without garbled characters.
- **TC-EXP-02:** Verify exact header sequence: `Task Key, Title, Description, Issue Type, Status / Column, Priority, Story Points, Assignee, Assignee Email, Co-Assignee, Co-Assignee Email, Reporter, Reporter Email, Sprint, Project, Due Date, Created Date, Completed Date`.
- **TC-EXP-03:** Verify tasks without a Co-Assignee display completely **blank** in `Co-Assignee` and `Co-Assignee Email` columns.
- **TC-EXP-04:** Verify tasks with a Co-Assignee display the full name in Column J and email address in Column K.
- **TC-EXP-05:** Verify exporting with an active search filter exports ONLY the filtered tasks.

### Test Suite 5: Financial Analytics & Budget Alerts
- **TC-FIN-01:** Verify actual cost recalculates dynamically when hours are logged in Work Log.
- **TC-FIN-02:** Verify red alert banner displays when `actualCost >= totalBudget`.
- **TC-FIN-03:** Verify `STORY_POINT_WEIGHTED` calculation accurately multiplies points by rate.

### Test Suite 6: Sprints & Backlog
- **TC-SCRUM-01:** Verify starting a sprint when another sprint is already active is blocked with an informative error.
- **TC-SCRUM-02:** Verify "Complete Sprint" moves incomplete tasks to Backlog or Next Sprint as selected.
- **TC-SCRUM-03:** Verify Story Point calculation updates when tasks are dragged into a sprint container.

---

*End of QA Master Specification Document.*
