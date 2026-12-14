-- CSV import duplicate detection: each transaction can be tied to the bank/bKash/Nagad statement line it came
-- from (or was matched to). This replaces the old day|amount|merchant dedupeKey.

-- DropIndex
DROP INDEX "Transaction_userId_dedupeKey_idx";

-- AlterTable
ALTER TABLE "Transaction" DROP COLUMN "dedupeKey",
ADD COLUMN     "statementRef" TEXT;

-- AlterTable
ALTER TABLE "ImportBatch" ADD COLUMN     "matched" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "transfers" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "Transaction_walletId_statementRef_key" ON "Transaction"("walletId", "statementRef");
