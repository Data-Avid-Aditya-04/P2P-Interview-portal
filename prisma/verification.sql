-- This file is a verification artifact: it mirrors prisma/schema.prisma field-for-field
-- so it can be run against a REAL Postgres instance in this sandbox (Prisma's own CLI
-- cannot run here because its engine binaries are hosted on a domain outside network
-- access). In production, Prisma Migrate generates and runs the equivalent SQL from
-- prisma/schema.prisma directly — this file is not what runs in production, it exists
-- to prove the schema is sound before you ever point Prisma at your real database.

CREATE TYPE "Role" AS ENUM ('STUDENT', 'ADMIN');
CREATE TYPE "Domain" AS ENUM ('MARKETING', 'FOUNDERS_OFFICE', 'PRODUCT', 'SALES', 'CONSULTING', 'GENERIC');
CREATE TYPE "PairStatus" AS ENUM ('PENDING', 'ROUND1_DONE', 'COMPLETE');

CREATE TABLE "User" (
    "id" TEXT PRIMARY KEY,
    "email" TEXT UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    "image" TEXT,
    "role" "Role" NOT NULL DEFAULT 'STUDENT',
    "domain" "Domain" NOT NULL DEFAULT 'GENERIC',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX "User_domain_idx" ON "User"("domain");
CREATE INDEX "User_active_idx" ON "User"("active");

CREATE TABLE "Account" (
    "id" TEXT PRIMARY KEY,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    UNIQUE("provider", "providerAccountId")
);

CREATE TABLE "Session" (
    "id" TEXT PRIMARY KEY,
    "sessionToken" TEXT UNIQUE NOT NULL,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "expires" TIMESTAMP NOT NULL
);

CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT UNIQUE NOT NULL,
    "expires" TIMESTAMP NOT NULL,
    UNIQUE("identifier", "token")
);

CREATE TABLE "MockSession" (
    "id" TEXT PRIMARY KEY,
    "date" DATE NOT NULL,
    "domainMode" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX "MockSession_date_idx" ON "MockSession"("date");

CREATE TABLE "Attendance" (
    "id" TEXT PRIMARY KEY,
    "mockSessionId" TEXT NOT NULL REFERENCES "MockSession"("id") ON DELETE CASCADE,
    "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "present" BOOLEAN NOT NULL DEFAULT true,
    UNIQUE("mockSessionId", "userId")
);
CREATE INDEX "Attendance_userId_idx" ON "Attendance"("userId");

CREATE TABLE "Pair" (
    "id" TEXT PRIMARY KEY,
    "mockSessionId" TEXT NOT NULL REFERENCES "MockSession"("id") ON DELETE CASCADE,
    "personAId" TEXT NOT NULL REFERENCES "User"("id"),
    "personBId" TEXT NOT NULL REFERENCES "User"("id"),
    "pairKey" TEXT UNIQUE NOT NULL,
    "status" "PairStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP NOT NULL DEFAULT now()
);
CREATE INDEX "Pair_mockSessionId_idx" ON "Pair"("mockSessionId");

CREATE TABLE "Scorecard" (
    "id" TEXT PRIMARY KEY,
    "pairId" TEXT NOT NULL REFERENCES "Pair"("id") ON DELETE CASCADE,
    "roundNum" INTEGER NOT NULL,
    "givenById" TEXT NOT NULL REFERENCES "User"("id"),
    "receivedById" TEXT NOT NULL REFERENCES "User"("id"),
    "isInterviewer" BOOLEAN NOT NULL,
    "structure" INTEGER CHECK ("structure" BETWEEN 1 AND 5),
    "evidence" INTEGER CHECK ("evidence" BETWEEN 1 AND 5),
    "relevance" INTEGER CHECK ("relevance" BETWEEN 1 AND 5),
    "presence" INTEGER CHECK ("presence" BETWEEN 1 AND 5),
    "authenticity" INTEGER CHECK ("authenticity" BETWEEN 1 AND 5),
    "motivation" INTEGER CHECK ("motivation" BETWEEN 1 AND 5),
    "problemSolving" INTEGER CHECK ("problemSolving" BETWEEN 1 AND 5),
    "questions" INTEGER CHECK ("questions" BETWEEN 1 AND 5),
    "probing" INTEGER CHECK ("probing" BETWEEN 1 AND 5),
    "listening" INTEGER CHECK ("listening" BETWEEN 1 AND 5),
    "tone" INTEGER CHECK ("tone" BETWEEN 1 AND 5),
    "pacing" INTEGER CHECK ("pacing" BETWEEN 1 AND 5),
    "caseHandling" INTEGER CHECK ("caseHandling" BETWEEN 1 AND 5),
    "feedback" INTEGER CHECK ("feedback" BETWEEN 1 AND 5),
    "topStrength" TEXT,
    "oneToImprove" TEXT,
    "total" INTEGER,
    "submittedAt" TIMESTAMP,
    "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
    "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
    UNIQUE("pairId", "roundNum", "isInterviewer")
);
CREATE INDEX "Scorecard_receivedById_idx" ON "Scorecard"("receivedById");
CREATE INDEX "Scorecard_givenById_idx" ON "Scorecard"("givenById");
