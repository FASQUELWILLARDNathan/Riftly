BEGIN;

CREATE TYPE "UserRole" AS ENUM ('MEMBER', 'ADMIN');
CREATE TYPE "AdminAction" AS ENUM ('ROLE_CHANGED', 'SESSIONS_REVOKED');

ALTER TABLE "web_users" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'MEMBER';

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
CREATE INDEX "web_users_created_at_idx" ON "web_users"("created_at");
CREATE INDEX "web_predictions_created_at_idx" ON "web_predictions"("created_at");
CREATE INDEX "web_favorites_created_at_idx" ON "web_favorites"("created_at");

COMMIT;
