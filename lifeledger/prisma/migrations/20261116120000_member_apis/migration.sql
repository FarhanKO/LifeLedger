-- The teammates' sample tables are reshaped; their demo rows are cleared here and re-created by prisma/seed.ts.
DELETE FROM "ActionTask";
DELETE FROM "FollowUp";
DELETE FROM "ShareGrant";
DELETE FROM "Booking";
DELETE FROM "CounsellorSlot";
DELETE FROM "Counsellor";
DELETE FROM "EmergencyContact";
DELETE FROM "ForumPost";
DELETE FROM "BudgetLine";
DELETE FROM "Budget";
DELETE FROM "Festival";
DELETE FROM "AssessmentSnapshot";
DELETE FROM "EmergencyFundProfile";
DELETE FROM "ResilienceSnapshot";
DELETE FROM "ShockScenario";

-- AlterTable
ALTER TABLE "AssessmentSnapshot" DROP COLUMN "assets",
DROP COLUMN "children",
DROP COLUMN "committed",
DROP COLUMN "liabilities",
DROP COLUMN "maritalStatus",
DROP COLUMN "monthlySupport",
DROP COLUMN "parents",
DROP COLUMN "priorities",
DROP COLUMN "safeBaseline",
DROP COLUMN "sharesHousehold",
DROP COLUMN "siblings",
ADD COLUMN     "answers" JSONB NOT NULL,
ADD COLUMN     "submittedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Booking" DROP COLUMN "timeline",
DROP COLUMN "trxId",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "events" JSONB NOT NULL,
ADD COLUMN     "rating" INTEGER,
ADD COLUMN     "refund" BIGINT,
ADD COLUMN     "review" TEXT,
ADD COLUMN     "slotId" TEXT,
ADD COLUMN     "tranId" TEXT,
ADD COLUMN     "valId" TEXT;

-- AlterTable
ALTER TABLE "Budget" DROP COLUMN "catchUpNote",
DROP COLUMN "dailyAllowance",
DROP COLUMN "daysLeft",
DROP COLUMN "rebalanceNote",
DROP COLUMN "tradeOffCategory",
DROP COLUMN "tradeOffCut",
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "rebalancedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "BudgetLine" ADD COLUMN     "categoryName" TEXT,
ALTER COLUMN "spent" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "Counsellor" ADD COLUMN     "userId" TEXT;

-- AlterTable
ALTER TABLE "EmergencyContact" ADD COLUMN     "action" TEXT NOT NULL,
ADD COLUMN     "type" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "EmergencyFundProfile" DROP COLUMN "irregularIncome",
DROP COLUMN "readyBy",
ADD COLUMN     "incomeKind" TEXT NOT NULL,
ADD COLUMN     "monthlyDebt" BIGINT NOT NULL,
ADD COLUMN     "monthlySaving" BIGINT NOT NULL;

-- AlterTable
ALTER TABLE "Festival" DROP COLUMN "guardrail",
ALTER COLUMN "vault" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "ForumPost" DROP COLUMN "answeredBy",
DROP COLUMN "replies",
ADD COLUMN     "body" TEXT NOT NULL,
ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "userId" TEXT,
ALTER COLUMN "upvotes" SET DEFAULT 0;

-- AlterTable
ALTER TABLE "ResilienceSnapshot" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "ShareGrant" ADD COLUMN     "revokedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "ShockScenario" DROP COLUMN "baseline",
DROP COLUMN "committed",
DROP COLUMN "recovery",
DROP COLUMN "results",
DROP COLUMN "sensitivity",
DROP COLUMN "startLiquid",
DROP COLUMN "summary",
ADD COLUMN     "recoveryMode" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;

-- CreateTable
CREATE TABLE "ForumReply" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT,
    "authorName" TEXT NOT NULL,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "upvotes" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ForumReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Booking_slotId_key" ON "Booking"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "Booking_tranId_key" ON "Booking"("tranId");

-- CreateIndex
CREATE UNIQUE INDEX "Counsellor_userId_key" ON "Counsellor"("userId");

-- AddForeignKey
ALTER TABLE "Counsellor" ADD CONSTRAINT "Counsellor_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForumReply" ADD CONSTRAINT "ForumReply_postId_fkey" FOREIGN KEY ("postId") REFERENCES "ForumPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "CounsellorSlot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

