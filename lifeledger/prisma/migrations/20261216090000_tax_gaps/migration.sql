-- AlterTable
ALTER TABLE "TaxProfile" ADD COLUMN     "freelanceClaim" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "freelanceIncome" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "taxPaid" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TaxYear" ADD COLUMN     "freelanceExempt" BOOLEAN NOT NULL DEFAULT false;


-- Income Tax Act 2023, Sixth Schedule: an individual's income from IT-enabled services (freelancing) received through
-- the banking channel is tax-free until 30 June 2027
-- for those who qualify; the user claims it on their tax profile. Admins can switch it per tax year.
UPDATE "TaxYear" SET "freelanceExempt" = true WHERE "label" = '2026-27';

-- Two taxable income categories the tax planner reads (reference data; the seed adds them too).
INSERT INTO "Category" ("id", "name", "kind", "icon") VALUES
  (gen_random_uuid()::text, 'Interest & profit', 'INCOME', 'percent'),
  (gen_random_uuid()::text, 'Rental income', 'INCOME', 'building')
ON CONFLICT ("name") DO NOTHING;
