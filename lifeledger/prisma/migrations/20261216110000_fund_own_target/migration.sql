-- The user can set their own emergency-fund target and how many months to reach it in.
ALTER TABLE "EmergencyFundProfile" ADD COLUMN "customTarget" BIGINT;
ALTER TABLE "EmergencyFundProfile" ADD COLUMN "planMonths" INTEGER NOT NULL DEFAULT 12;
