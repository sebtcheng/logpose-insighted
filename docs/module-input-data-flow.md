# Input Data Flow: USM, OST, RAID, and Kano

This document traces how user inputs flow from the UI and API into PostgreSQL via **Drizzle ORM** for the four core planning modules: **USM**, **OST**, **RAID**, and **Kano**.

---

## 1. Common Input Pipeline & Shared Drizzle Conventions

All four modules follow the same end-to-end architecture:

```text
React/Mantine UI (apps/frontend/src/pages/*)
  └─► Zod Request Schema (packages/shared/src/*)
        └─► Express Route Handler (apps/backend/src/routes/modules.ts)
              └─► Domain Service (apps/backend/src/services/*Service.ts)
                    └─► Drizzle ORM Table (apps/backend/src/db/tables/*.ts)
                          └─► PostgreSQL
```

### Shared Column Helpers (`apps/backend/src/db/tables/core.ts` & `columns.ts`)

Many top-level module tables spread `moduleBase()`, which adds:

| Drizzle Property | DB Column       | Type / Default                          | Notes                                                                              |
| ---------------- | --------------- | --------------------------------------- | ---------------------------------------------------------------------------------- |
| `id`             | `id`            | `uuid` PK (`defaultRandom()`)           | Primary key (`pk()`)                                                               |
| `projectId`      | `project_id`    | `uuid` NOT NULL                         | FK → `projects.id` (`ON DELETE CASCADE`)                                           |
| `createdById`    | `created_by_id` | `uuid` NOT NULL                         | FK → `users.id` (`ON DELETE RESTRICT`); populated from authenticated `req.user.id` |
| `createdAt`      | `created_at`    | `timestamptz` NOT NULL (`defaultNow()`) | Set on insert                                                                      |
| `updatedAt`      | `updated_at`    | `timestamptz` NOT NULL (`defaultNow()`) | Updated on write                                                                   |

### Common Cross-Module Write Behaviors

- **Human-readable codes (`seq` + `code`)**: OST solutions, RAID items, and Kano requests allocate a per-project `seq` via `nextSeq()` (`code_counters` table). The `code` column is a PostgreSQL `GENERATED ALWAYS AS` column, never written directly by Drizzle.
- **Sprint & Target Date (`sprintKey` + `targetDate`)**: Actionable items (`usmStepFeatures`, `ostSolutions`, `raidMitigatingActions`, `kanoRequestSpecs`) store `sprint_key` (FK → `ref_sprints.sprint_key`) and `target_date` (`date`). The service layer keeps `target_date` synchronized to the Sunday end date of `sprint_key`.
- **PM Approval (`pmApproval`)**: Actionable items default to `"PENDING"` (`pm_approval`) and can be transitioned to `"APPROVED"` via the approval gate.
- **Completion Checklists (`isCompleted` + `completedAt`)**: Checklist tables (`usmStepFeatures`, `raidMitigatingActions`, `kanoRequestSpecs`) enforce a DB `CHECK` constraint: `is_completed = (completed_at IS NOT NULL)`. Services set `completedAt = new Date()` when `isCompleted` becomes `true`, and `null` when `false`.

---

## 2. USM — User Story Mapping (`apps/backend/src/db/tables/usm.ts`)

**UI**: `StoryMapPage.tsx` | **Service**: `usmService.ts` | **Shared**: `packages/shared/src/usm.ts`

USM v2 is a 3-level hierarchy: **Persona → Ordered Steps → Feature Checklist**.

### Data Flow

1. **Create/Update Persona**: UI submits `name` and optional `description` → `usmService` inserts/updates `usmPersonas` (with `sortOrder` computed or patched). Case-insensitive uniqueness per project is enforced on `(project_id, lower(name))`.
2. **Create/Update/Reorder Step**: UI submits `personaId`, `title`, optional `description`, and optional `sortOrder` → `usmService` inserts/updates `usmSteps`.
3. **Create/Update/Toggle Feature**: UI submits `stepId`, `title`, optional `responsibleId`, `sprintKey` / `targetDate`, `isCompleted`, `pmApproval`, `sortOrder` → `usmService` inserts/updates `usmStepFeatures`. Deleting a `usmSteps` row is restricted (`ON DELETE RESTRICT`) if it still has features.

### Drizzle Tables & Columns

#### `usmPersonas` (`usm_personas`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `name` (`name`, `text`, NOT NULL) — `CHECK (char_length(btrim(name)) > 0)`, unique per project (case-insensitive)
- `description` (`description`, `text`, nullable)
- `sortOrder` (`sort_order`, `integer`, NOT NULL, default `0`)

#### `usmSteps` (`usm_steps`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `personaId` (`persona_id`, `uuid`, NOT NULL) — FK → `usm_personas.id` (`ON DELETE CASCADE`)
- `title` (`title`, `text`, NOT NULL) — `CHECK (char_length(btrim(title)) > 0)`
- `description` (`description`, `text`, nullable)
- `sortOrder` (`sort_order`, `integer`, NOT NULL, default `0`)

#### `usmStepFeatures` (`usm_step_features`)

- `id` (`id`, `uuid` PK)
- `projectId` (`project_id`, `uuid`, NOT NULL) — FK → `projects.id` (`ON DELETE CASCADE`)
- `stepId` (`step_id`, `uuid`, NOT NULL) — FK → `usm_steps.id` (`ON DELETE RESTRICT`)
- `title` (`title`, `text`, NOT NULL) — `CHECK (char_length(btrim(title)) > 0)`
- `isCompleted` (`is_completed`, `boolean`, NOT NULL, default `false`)
- `completedAt` (`completed_at`, `timestamptz`, nullable) — must be non-null iff `isCompleted` is `true`
- `responsibleId` (`responsible_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)
- `targetDate` (`target_date`, `date` string, nullable)
- `sprintKey` (`sprint_key`, `text`, nullable) — FK → `ref_sprints.sprint_key` (`ON UPDATE CASCADE, ON DELETE SET NULL`)
- `pmApproval` (`pm_approval`, `text`, NOT NULL, default `"PENDING"`) — `"PENDING" | "APPROVED"`
- `sortOrder` (`sort_order`, `integer`, NOT NULL, default `0`)
- `createdAt`, `updatedAt`

---

## 3. OST — Opportunity Solution Tree (`apps/backend/src/db/tables/ost.ts`)

**UI**: `OstPage.tsx` | **Service**: `ostService.ts` | **Shared**: `packages/shared/src/ost.ts`

OST is a 3-level tree: **Outcome → Opportunity → Solution** (with optional conversion to a User Story).

### Data Flow

1. **Create/Update Outcome**: UI submits `title` and optional `description` → `ostService` writes to `ostOutcomes`.
2. **Create/Update/Target Opportunity**: UI submits `outcomeId`, `title`, and `isTargeted` → `ostService` writes to `ostOpportunities`. A partial unique index (`ost_opportunities_one_targeted_per_outcome`) ensures at most one opportunity per outcome has `isTargeted = true`.
3. **Create/Update/Validate/Convert Solution**: UI submits `opportunityId`, `title`, `ownerId`, `sprintKey` / `targetDate`, `validationStatus`, `pmApproval` → `ostService` allocates `seq` via `nextSeq()` and writes to `ostSolutions`. When converted to a User Story, `convertedStoryId` is linked to `userStories.id`.

### Drizzle Tables & Columns

#### `ostOutcomes` (`ost_outcomes`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `title` (`title`, `text`, NOT NULL) — `CHECK (char_length(btrim(title)) > 0)`
- `description` (`description`, `text`, nullable)

#### `ostOpportunities` (`ost_opportunities`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `outcomeId` (`outcome_id`, `uuid`, NOT NULL) — FK → `ost_outcomes.id` (`ON DELETE CASCADE`)
- `title` (`title`, `text`, NOT NULL) — `CHECK (char_length(btrim(title)) > 0)`
- `isTargeted` (`is_targeted`, `boolean`, NOT NULL, default `false`) — partial unique index where `is_targeted = true` per `outcome_id`

#### `ostSolutions` (`ost_solutions`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `opportunityId` (`opportunity_id`, `uuid`, NOT NULL) — FK → `ost_opportunities.id` (`ON DELETE CASCADE`)
- `seq` (`seq`, `integer`, NOT NULL) — `CHECK (seq > 0)`, unique with `projectId`
- `code` (`code`, `text`, NOT NULL, **generated**) — `'OST-' || zero-padded seq` (e.g. `OST-01`)
- `title` (`title`, `text`, NOT NULL) — `CHECK (char_length(btrim(title)) > 0)`
- `validationStatus` (`validation_status`, enum, NOT NULL, default `"planned"`)
- `ownerId` (`owner_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)
- `targetDate` (`target_date`, `date` string, nullable)
- `sprintKey` (`sprint_key`, `text`, nullable) — FK → `ref_sprints.sprint_key` (`ON UPDATE CASCADE, ON DELETE SET NULL`)
- `pmApproval` (`pm_approval`, `text`, NOT NULL, default `"PENDING"`) — `"PENDING" | "APPROVED"`
- `convertedStoryId` (`converted_story_id`, `uuid`, nullable) — FK → `user_stories.id` (`ON DELETE SET NULL`)

---

## 4. RAID — Risks, Assumptions, Issues, Dependencies (`apps/backend/src/db/tables/raid.ts`)

**UI**: `RaidPage.tsx` | **Service**: `raidService.ts` | **Shared**: `packages/shared/src/schemas.ts`

RAID consists of **RAID Items** and a one-to-many checklist of **Mitigating Actions**.

### Data Flow

1. **Create/Update RAID Item**: UI submits `itemType`, `description`, `impact` (1–3), optional `likelihood` (1–3), `ownerId`, `status` → `raidService` allocates `seq`, sets `raisedById` (from authenticated user or input), and writes to `raidItems`. `severityScore` (`impact * likelihood`) and `code` (`RAID-01`) are computed by PostgreSQL. When `status` transitions to closed, `closedAt` is set.
2. **Create/Update/Toggle Mitigating Action**: UI submits `raidItemId`, `description`, `responsibleId`, `sprintKey` / `targetDate`, `isCompleted`, `pmApproval`, `sortOrder` → `raidService` writes to `raidMitigatingActions`. (The legacy `raidItems.mitigatingAction` column is deprecated and no longer written.)

### Drizzle Tables & Columns

#### `raidItems` (`raid_items`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `seq` (`seq`, `integer`, NOT NULL) — `CHECK (seq > 0)`, unique with `projectId`
- `code` (`code`, `text`, NOT NULL, **generated**) — `'RAID-' || zero-padded seq` (e.g. `RAID-01`)
- `itemType` (`item_type`, `raid_type` enum, NOT NULL)
- `description` (`description`, `text`, NOT NULL) — `CHECK (char_length(btrim(description)) > 0)`
- `impact` (`impact`, `smallint`, NOT NULL) — `CHECK (impact BETWEEN 1 AND 3)`
- `likelihood` (`likelihood`, `smallint`, nullable) — `CHECK (likelihood IS NULL OR likelihood BETWEEN 1 AND 3)`
- `severityScore` (`severity_score`, `smallint`, nullable, **generated**) — `impact * likelihood`
- `mitigatingAction` (`mitigating_action`, `text`, nullable) — _deprecated_
- `ownerId` (`owner_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)
- `raisedById` (`raised_by_id`, `uuid`, NOT NULL) — FK → `users.id` (`ON DELETE RESTRICT`)
- `status` (`status`, `raid_status` enum, NOT NULL, default `"open"`)
- `closedAt` (`closed_at`, `timestamptz`, nullable)

#### `raidMitigatingActions` (`raid_mitigating_actions`)

- `id` (`id`, `uuid` PK)
- `raidItemId` (`raid_item_id`, `uuid`, NOT NULL) — FK → `raid_items.id` (`ON DELETE CASCADE`)
- `description` (`description`, `text`, NOT NULL) — `CHECK (char_length(btrim(description)) > 0)`
- `isCompleted` (`is_completed`, `boolean`, NOT NULL, default `false`)
- `completedAt` (`completed_at`, `timestamptz`, nullable) — must be non-null iff `isCompleted` is `true`
- `targetDate` (`target_date`, `date` string, nullable)
- `sprintKey` (`sprint_key`, `text`, nullable) — FK → `ref_sprints.sprint_key` (`ON UPDATE CASCADE, ON DELETE SET NULL`)
- `pmApproval` (`pm_approval`, `text`, NOT NULL, default `"PENDING"`) — `"PENDING" | "APPROVED"`
- `responsibleId` (`responsible_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)
- `sortOrder` (`sort_order`, `integer`, NOT NULL, default `0`)
- `createdAt`, `updatedAt`

---

## 5. Kano — Kano Request Tracker (`apps/backend/src/db/tables/kano.ts`)

**UI**: `KanoPage.tsx` | **Service**: `kanoService.ts` | **Shared**: `packages/shared/src/kano.ts`

Kano tracks **Revision Requests** and their one-to-many **Revision Specs** checklist.

### Data Flow

1. **Create/Update Kano Request**: UI submits `revisionRequest`, optional `kanoCategory`, `responsibleId`, `targetDate` → `kanoService` allocates `seq` via `nextSeq()` and writes to `kanoRequests`. `code` (`REQ-001`) is generated by PostgreSQL.
2. **Create/Update/Toggle Revision Spec**: UI submits `kanoRequestId`, `label`, `responsibleId`, `sprintKey` / `targetDate`, `isCompleted`, `pmApproval`, `sortOrder` → `kanoService` writes to `kanoRequestSpecs`. A request is considered complete only when every spec in `kanoRequestSpecs` has `isCompleted = true`.

### Drizzle Tables & Columns

#### `kanoRequests` (`kano_requests`)

- **From `moduleBase()`**: `id`, `projectId`, `createdById`, `createdAt`, `updatedAt`
- `seq` (`seq`, `integer`, NOT NULL) — `CHECK (seq > 0)`, unique with `projectId`
- `code` (`code`, `text`, NOT NULL, **generated**) — `'REQ-' || 3-digit zero-padded seq` (e.g. `REQ-001`)
- `revisionRequest` (`revision_request`, `text`, NOT NULL) — `CHECK (char_length(btrim(revision_request)) > 0)`
- `kanoCategory` (`kano_category`, `kano_category` enum, nullable)
- `targetDate` (`target_date`, `date` string, nullable) — _deprecated in favor of spec-level `targetDate`_
- `responsibleId` (`responsible_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)

#### `kanoRequestSpecs` (`kano_request_specs`)

- `id` (`id`, `uuid` PK)
- `kanoRequestId` (`kano_request_id`, `uuid`, NOT NULL) — FK → `kano_requests.id` (`ON DELETE CASCADE`)
- `label` (`label`, `text`, NOT NULL) — `CHECK (char_length(btrim(label)) > 0)`
- `isCompleted` (`is_completed`, `boolean`, NOT NULL, default `false`)
- `completedAt` (`completed_at`, `timestamptz`, nullable) — must be non-null iff `isCompleted` is `true`
- `sortOrder` (`sort_order`, `integer`, NOT NULL, default `0`)
- `targetDate` (`target_date`, `date` string, nullable)
- `sprintKey` (`sprint_key`, `text`, nullable) — FK → `ref_sprints.sprint_key` (`ON UPDATE CASCADE, ON DELETE SET NULL`)
- `pmApproval` (`pm_approval`, `text`, NOT NULL, default `"PENDING"`) — `"PENDING" | "APPROVED"`
- `responsibleId` (`responsible_id`, `uuid`, nullable) — FK → `users.id` (`ON DELETE SET NULL`)
- `createdAt`, `updatedAt`
