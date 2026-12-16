BEGIN;

CREATE TYPE "UserRole" AS ENUM ('MEMBER', 'ADMIN');
CREATE TYPE "AdminAction" AS ENUM ('ROLE_CHANGED', 'SESSIONS_REVOKED');

CREATE TABLE "admin_memberships" (
    "user_id" TEXT NOT NULL,
    CONSTRAINT "admin_memberships_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "admin_memberships_user_id_fkey" FOREIGN KEY ("user_id")
        REFERENCES "web_users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE TABLE "admin_audit_log" (
    "id" TEXT NOT NULL,
    "action" "AdminAction" NOT NULL,
    "actor_id" TEXT,
    "actor_name" TEXT,
    "target_id" TEXT NOT NULL,
    "target_name" TEXT NOT NULL,
    "previous_role" "UserRole",
    "new_role" "UserRole",
    "revoked_sessions" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_log_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "admin_audit_log_created_at_id_idx" ON "admin_audit_log"("created_at", "id");

COMMIT;
