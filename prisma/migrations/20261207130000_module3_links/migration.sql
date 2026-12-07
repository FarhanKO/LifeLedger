-- AlterTable
ALTER TABLE "ExpenseShare" ADD COLUMN     "transactionId" TEXT;

-- AlterTable
ALTER TABLE "Remittance" ADD COLUMN     "linked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SharedExpense" ADD COLUMN     "transferId" TEXT;
