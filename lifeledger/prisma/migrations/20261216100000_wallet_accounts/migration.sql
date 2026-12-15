-- A bank or mobile wallet can hold more than one account (e.g. DBBL Current ••4021 and DBBL Savings ••7730):
-- the same name is allowed again when the last digits differ.
DROP INDEX "Wallet_userId_name_key";
CREATE UNIQUE INDEX "Wallet_userId_name_mask_key" ON "Wallet"("userId", "name", "mask");

-- Closing an account keeps its history: it is hidden from lists and pickers instead of being deleted.
ALTER TABLE "Wallet" ADD COLUMN "closedAt" TIMESTAMP(3);
