-- Module 1 completion: counsellor listings (status, weekly availability, leave days), booking proposals,
-- forum votes and reports, help-directory templates, and an emergency fund derived from other modules.
-- Demo rows in the reshaped tables are cleared here and re-created by prisma/seed.ts.
DELETE FROM "ActionTask";
DELETE FROM "FollowUp";
DELETE FROM "ShareGrant";
DELETE FROM "Booking";
DELETE FROM "CounsellorSlot";
DELETE FROM "Counsellor";
DELETE FROM "EmergencyContact";
DELETE FROM "ForumReply";
DELETE FROM "ForumPost";
DELETE FROM "EmergencyFundProfile";

-- CreateEnum
CREATE TYPE "CounsellorStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterEnum
BEGIN;
CREATE TYPE "SlotStatus_new" AS ENUM ('OPEN', 'BOOKED');
ALTER TABLE "public"."CounsellorSlot" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "CounsellorSlot" ALTER COLUMN "status" TYPE "SlotStatus_new" USING ("status"::text::"SlotStatus_new");
ALTER TYPE "SlotStatus" RENAME TO "SlotStatus_old";
ALTER TYPE "SlotStatus_new" RENAME TO "SlotStatus";
DROP TYPE "public"."SlotStatus_old";
ALTER TABLE "CounsellorSlot" ALTER COLUMN "status" SET DEFAULT 'OPEN';
COMMIT;

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "proposedSlotId" TEXT;

-- AlterTable
ALTER TABLE "Counsellor" DROP COLUMN "verified",
ADD COLUMN     "about" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "experienceYears" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "minutes" INTEGER NOT NULL DEFAULT 45,
ADD COLUMN     "reviewNote" TEXT,
ADD COLUMN     "status" "CounsellorStatus" NOT NULL DEFAULT 'PENDING',
ALTER COLUMN "ratingX10" SET DEFAULT 0,
ALTER COLUMN "reviews" SET DEFAULT 0,
ALTER COLUMN "sortOrder" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "EmergencyContact" ADD COLUMN     "link" TEXT,
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "template" TEXT,
ALTER COLUMN "sortOrder" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "EmergencyFundProfile" DROP COLUMN "baselineIncome",
DROP COLUMN "committed",
DROP COLUMN "dependents",
DROP COLUMN "essentials",
DROP COLUMN "incomeKind",
DROP COLUMN "liquid",
DROP COLUMN "monthlyDebt",
DROP COLUMN "monthlySaving",
DROP COLUMN "saved",
ADD COLUMN     "openingBalance" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "ForumPost" ADD COLUMN     "hidden" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "AvailabilityRule" (
    "id" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "time" TEXT NOT NULL,

    CONSTRAINT "AvailabilityRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CounsellorLeave" (
    "id" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "day" DATE NOT NULL,

    CONSTRAINT "CounsellorLeave_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForumVote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ForumVote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForumReport" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "ForumReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AvailabilityRule_counsellorId_weekday_time_key" ON "AvailabilityRule"("counsellorId", "weekday", "time");

-- CreateIndex
CREATE UNIQUE INDEX "CounsellorLeave_counsellorId_day_key" ON "CounsellorLeave"("counsellorId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "ForumVote_userId_targetId_key" ON "ForumVote"("userId", "targetId");

-- CreateIndex
CREATE UNIQUE INDEX "ForumReport_postId_userId_key" ON "ForumReport"("postId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CounsellorSlot_counsellorId_startsAt_key" ON "CounsellorSlot"("counsellorId", "startsAt");

-- AddForeignKey
ALTER TABLE "AvailabilityRule" ADD CONSTRAINT "AvailabilityRule_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "Counsellor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CounsellorLeave" ADD CONSTRAINT "CounsellorLeave_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "Counsellor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumPost" ADD CONSTRAINT "ForumPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumReply" ADD CONSTRAINT "ForumReply_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumVote" ADD CONSTRAINT "ForumVote_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumReport" ADD CONSTRAINT "ForumReport_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ForumPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumReport" ADD CONSTRAINT "ForumReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

