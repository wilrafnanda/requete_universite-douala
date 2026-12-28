# MongoDB Data Model (ER Diagram)

```mermaid
erDiagram
  ENTITIES ||--o{ PROGRAMS : contains
  ENTITIES ||--o{ USERS : groups
  ENTITIES ||--o{ STUDENT_REGISTRY : enrolls
  PROGRAMS ||--o{ STUDENT_REGISTRY : tracks
  STUDENT_REGISTRY ||--o| USERS : activates

  REQUEST_TYPES ||--o{ REQUESTS : classifies
  ENTITIES ||--o{ REQUEST_TYPES : default_target
  USERS ||--o{ REQUESTS : submits
  ENTITIES ||--o{ REQUESTS : current_owner
  USERS ||--o{ REQUESTS : assigned_agent

  REQUESTS ||--o{ REQUEST_ATTACHMENTS : has
  REQUESTS ||--o{ REQUEST_EVENTS : audits
  REQUESTS ||--o{ REQUEST_TRANSFERS : moves
  REQUESTS ||--o{ REQUEST_COMMENTS : internal_thread
  REQUESTS ||--o{ STUDENT_MESSAGES : complement_thread
  REQUESTS ||--o{ VERIFICATION_REQUESTS : verifies
  REQUESTS ||--o{ CONVERSATIONS : links

  CONVERSATIONS ||--o{ CONVERSATION_PARTICIPANTS : includes
  CONVERSATIONS ||--o{ MESSAGES : contains
  USERS ||--o{ NOTIFICATIONS : receives
```

## Indexes & Constraints

- Every collection uses UUID string `_id` primary keys and `createdAt` / `updatedAt` timestamps.
- `users`: unique index on `login`, partial unique index on `studentRegistryId`.
- `student_registry`: unique index on `matricule`.
- `request_types`: unique index on `code` (`R1`..`R6`).
- `requests`: unique index on `reference`, compound indexes on `(currentEntityId, status, createdAt)` and `(studentId, createdAt)`.
- `notifications`: compound index on `(userId, readAt, createdAt)`.
- `verification_requests`: indexes on `(teacherId, status, dueDate)` and `(departmentId, status, dueDate)`.
