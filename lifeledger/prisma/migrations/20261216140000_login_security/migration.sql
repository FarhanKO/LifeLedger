-- Login protection: count wrong passwords and lock the account for 15 minutes after 5 in a row,
-- and a session version that ends every older login when the password changes.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "failedLogins" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;

