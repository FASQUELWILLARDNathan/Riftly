CREATE TABLE "esports_schedule" (
    "match_objectname" TEXT PRIMARY KEY,
    "source" TEXT NOT NULL,
    "external_id" TEXT NOT NULL,
    "fixture_id" TEXT,
    "starts_at" TIMESTAMPTZ(6),
    "date_precision" TEXT NOT NULL CHECK ("date_precision" IN ('confirmed', 'day', 'unknown')),
    "status" TEXT,
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "esports_schedule_source_external_id_key" UNIQUE ("source", "external_id")
);

CREATE TABLE "esports_standings" (
    "league" TEXT NOT NULL,
    "season" INTEGER NOT NULL,
    "split" TEXT NOT NULL DEFAULT '',
    "phase" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL,
    "rows" JSONB NOT NULL,
    "observed_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "esports_standings_pkey" PRIMARY KEY ("league", "season", "split", "phase")
);

CREATE TABLE "esports_forecasts" (
    "match_objectname" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "captured_at" TIMESTAMPTZ(6) NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "payload" JSONB NOT NULL,
    CONSTRAINT "esports_forecasts_pkey" PRIMARY KEY ("match_objectname", "version", "captured_at"),
    CHECK ("captured_at" < "scheduled_at")
);

CREATE INDEX "esports_forecasts_captured_at_idx" ON "esports_forecasts"("captured_at");
CREATE INDEX IF NOT EXISTS "players_pageidteam_idx" ON "players"("pageidteam");
CREATE INDEX IF NOT EXISTS "matches_lol_date_idx" ON "matches"("date", "objectname")
    WHERE lower("game") = 'leagueoflegends';
