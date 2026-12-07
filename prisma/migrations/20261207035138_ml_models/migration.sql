-- CreateTable
CREATE TABLE "MlHousehold" (
    "id" INTEGER NOT NULL,
    "area" TEXT NOT NULL,
    "incomeType" TEXT NOT NULL,
    "members" INTEGER NOT NULL,
    "dependants" INTEGER NOT NULL,
    "renting" BOOLEAN NOT NULL,
    "hindu" BOOLEAN NOT NULL,
    "hasLoan" BOOLEAN NOT NULL,
    "avgIncome" BIGINT NOT NULL,
    "essentialsPct" DOUBLE PRECISION NOT NULL,
    "discretionaryPct" DOUBLE PRECISION NOT NULL,
    "debtPct" DOUBLE PRECISION NOT NULL,
    "savedPct" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "MlHousehold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MlHouseholdMonth" (
    "householdId" INTEGER NOT NULL,
    "month" TEXT NOT NULL,
    "income" BIGINT NOT NULL,
    "food" BIGINT NOT NULL,
    "essentials" BIGINT NOT NULL,
    "discretionary" BIGINT NOT NULL,
    "debt" BIGINT NOT NULL,

    CONSTRAINT "MlHouseholdMonth_pkey" PRIMARY KEY ("householdId","month")
);

-- CreateTable
CREATE TABLE "MlModel" (
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "weights" JSONB NOT NULL,
    "metrics" JSONB NOT NULL,
    "rows" INTEGER NOT NULL,
    "trainedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MlModel_pkey" PRIMARY KEY ("name")
);

-- AddForeignKey
ALTER TABLE "MlHouseholdMonth" ADD CONSTRAINT "MlHouseholdMonth_householdId_fkey" FOREIGN KEY ("householdId") REFERENCES "MlHousehold"("id") ON DELETE CASCADE ON UPDATE CASCADE;
