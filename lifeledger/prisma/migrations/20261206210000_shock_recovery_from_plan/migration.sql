-- Module 2 · Taufiqur: Recovery Mode is no longer a simulation flag on a scenario; it is a real
-- RecoveryPlan (emergency budget + weekly checklist) started from a scenario or a real event.
-- AlterTable
ALTER TABLE "ShockScenario" DROP COLUMN "recoveryMode";
