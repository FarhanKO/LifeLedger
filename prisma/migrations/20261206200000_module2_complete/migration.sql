-- Module 2 for all four members: budget templates, catch-up plans, festival templates, Recovery Mode,
-- SSLCommerz payments, share-grant access logs, follow-up bookings and the platform commission setting.
-- DropForeignKey
ALTER TABLE "FollowUp" DROP CONSTRAINT "FollowUp_bookingId_fkey";

-- DropIndex
DROP INDEX "Booking_tranId_key";

-- AlterTable
ALTER TABLE "Booking" DROP COLUMN "paidVia",
DROP COLUMN "refund",
DROP COLUMN "tranId",
DROP COLUMN "valId",
ADD COLUMN     "calendarEventId" TEXT,
ADD COLUMN     "followUpOfId" TEXT,
ADD COLUMN     "privateNotes" TEXT;

-- AlterTable
ALTER TABLE "Budget" ADD COLUMN     "maxCutPct" INTEGER NOT NULL DEFAULT 20,
ADD COLUMN     "surplusApplied" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "BudgetLine" DROP COLUMN "spent",
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'PLAN',
ADD COLUMN     "note" TEXT;

-- AlterTable
ALTER TABLE "Festival" DROP COLUMN "vault",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "openingVault" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "template" TEXT;

-- AlterTable
ALTER TABLE "ShareGrant" ADD COLUMN     "bookingId" TEXT,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- DropTable
DROP TABLE "FollowUp";

-- CreateTable
CREATE TABLE "BudgetTemplate" (
    "id" TEXT NOT NULL,
    "lifeStage" TEXT NOT NULL,
    "groceriesPct" INTEGER NOT NULL,
    "transportPct" INTEGER NOT NULL,
    "savingsCapPct" INTEGER NOT NULL,
    "eatingOutShare" INTEGER NOT NULL,
    "shoppingShare" INTEGER NOT NULL,
    "funShare" INTEGER NOT NULL,

    CONSTRAINT "BudgetTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatchUpPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fromMonth" TEXT NOT NULL,
    "total" BIGINT NOT NULL,
    "months" INTEGER NOT NULL,
    "perMonth" BIGINT NOT NULL,
    "recovered" BIGINT NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatchUpPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FestivalTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "components" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "FestivalTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryPlan" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scenarioId" TEXT,
    "trigger" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "preShockLiquid" BIGINT NOT NULL,
    "lowestLiquid" BIGINT NOT NULL,
    "monthlyFreed" BIGINT NOT NULL,
    "budgetMonth" TEXT,
    "savedLines" JSONB NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "RecoveryPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecoveryTask" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "week" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT false,
    "doneAt" TIMESTAMP(3),
    "sortOrder" INTEGER NOT NULL,

    CONSTRAINT "RecoveryTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "tranId" TEXT NOT NULL,
    "amount" BIGINT NOT NULL,
    "method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INITIATED',
    "valId" TEXT,
    "bankTranId" TEXT,
    "cardType" TEXT,
    "commissionPct" INTEGER NOT NULL,
    "validatedAt" TIMESTAMP(3),
    "refundAmount" BIGINT,
    "refundRefId" TEXT,
    "refundedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "AccessLog" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "counsellorId" TEXT NOT NULL,
    "sections" TEXT[],
    "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BudgetTemplate_lifeStage_key" ON "BudgetTemplate"("lifeStage");

-- CreateIndex
CREATE UNIQUE INDEX "FestivalTemplate_name_key" ON "FestivalTemplate"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_tranId_key" ON "Payment"("tranId");

-- AddForeignKey
ALTER TABLE "CatchUpPlan" ADD CONSTRAINT "CatchUpPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryPlan" ADD CONSTRAINT "RecoveryPlan_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryPlan" ADD CONSTRAINT "RecoveryPlan_scenarioId_fkey" FOREIGN KEY ("scenarioId") REFERENCES "ShockScenario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecoveryTask" ADD CONSTRAINT "RecoveryTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "RecoveryPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_followUpOfId_fkey" FOREIGN KEY ("followUpOfId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "ShareGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessLog" ADD CONSTRAINT "AccessLog_counsellorId_fkey" FOREIGN KEY ("counsellorId") REFERENCES "Counsellor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
