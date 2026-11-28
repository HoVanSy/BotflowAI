# Database Design

## 1. ERD Overview

```
users ──────< organization_user >────── organizations
  │                                          │
  └──< bots >──────────────────────────────┘
         │
         ├──< flows >──< nodes >
         │       │
         │       └──< edges >
         │
         └──< sessions >──< messages >
```

## 2. Danh sách bảng

### 2.1 users
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK, AUTO_INCREMENT |
| name | VARCHAR(255) | NOT NULL |
| email | VARCHAR(255) | UNIQUE, NOT NULL |
| password | VARCHAR(255) | NULLABLE |
| avatar | VARCHAR(500) | NULLABLE |
| email_verified_at | TIMESTAMP | NULLABLE |
| created_at | TIMESTAMP | DEFAULT NOW() |
| updated_at | TIMESTAMP | DEFAULT NOW() |

### 2.2 organizations
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK |
| name | VARCHAR(255) | NOT NULL |
| slug | VARCHAR(100) | UNIQUE |
| plan | ENUM('free','pro','enterprise') | DEFAULT 'free' |
| settings | JSON | NULLABLE |
| created_at | TIMESTAMP | - |
| updated_at | TIMESTAMP | - |

### 2.3 bots
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK |
| organization_id | BIGINT UNSIGNED | FK → organizations |
| name | VARCHAR(255) | NOT NULL |
| description | TEXT | NULLABLE |
| channel | ENUM('web','telegram','zalo') | NOT NULL |
| is_active | BOOLEAN | DEFAULT TRUE |
| webhook_token | VARCHAR(100) | UNIQUE |
| created_at | TIMESTAMP | - |

### 2.4 flows
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK |
| bot_id | BIGINT UNSIGNED | FK → bots |
| name | VARCHAR(255) | NOT NULL |
| description | TEXT | NULLABLE |
| is_published | BOOLEAN | DEFAULT FALSE |
| version | INT | DEFAULT 1 |
| created_at | TIMESTAMP | - |

### 2.5 nodes
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK |
| flow_id | BIGINT UNSIGNED | FK → flows |
| type | ENUM('message','condition','ai','api','delay','webhook') | NOT NULL |
| position_x | FLOAT | NOT NULL |
| position_y | FLOAT | NOT NULL |
| config | JSON | NOT NULL |
| created_at | TIMESTAMP | - |

### 2.6 sessions
| Column | Type | Constraints |
|--------|------|-------------|
| id | CHAR(36) | PK (UUID) |
| bot_id | BIGINT UNSIGNED | FK → bots |
| channel_user_id | VARCHAR(255) | NOT NULL |
| metadata | JSON | NULLABLE |
| started_at | TIMESTAMP | NOT NULL |
| ended_at | TIMESTAMP | NULLABLE |

### 2.7 messages
| Column | Type | Constraints |
|--------|------|-------------|
| id | BIGINT UNSIGNED | PK |
| session_id | CHAR(36) | FK → sessions |
| role | ENUM('user','assistant','system') | NOT NULL |
| content | TEXT | NOT NULL |
| tokens_used | INT | DEFAULT 0 |
| created_at | TIMESTAMP | - |

## 3. Indexes
```sql
-- Tìm kiếm hội thoại theo bot + thời gian
CREATE INDEX idx_sessions_bot_started ON sessions(bot_id, started_at DESC);

-- Lấy messages theo session
CREATE INDEX idx_messages_session ON messages(session_id, created_at ASC);

-- Lookup webhook token
CREATE UNIQUE INDEX idx_bots_webhook_token ON bots(webhook_token);
```
