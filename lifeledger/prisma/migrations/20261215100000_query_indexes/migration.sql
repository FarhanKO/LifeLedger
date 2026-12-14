-- Indexes for the per-user lists and child rows the services query most (userId + status / date filters,
-- foreign keys loaded with include). Postgres does not index foreign keys on its own. No data changes.

-- CreateIndex
CREATE INDEX "ActionTask_bookingId_idx" ON "ActionTask"("bookingId");

-- CreateIndex
CREATE INDEX "Alert_userId_status_createdAt_idx" ON "Alert"("userId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "AlertDelivery_userId_idx" ON "AlertDelivery"("userId");

-- CreateIndex
CREATE INDEX "AlertDelivery_status_idx" ON "AlertDelivery"("status");

-- CreateIndex
CREATE INDEX "BigEvent_userId_eventOn_idx" ON "BigEvent"("userId", "eventOn");

-- CreateIndex
CREATE INDEX "Bill_userId_active_idx" ON "Bill"("userId", "active");

-- CreateIndex
CREATE INDEX "Booking_userId_status_idx" ON "Booking"("userId", "status");

-- CreateIndex
CREATE INDEX "Booking_counsellorId_startsAt_idx" ON "Booking"("counsellorId", "startsAt");

-- CreateIndex
CREATE INDEX "BudgetLine_budgetId_idx" ON "BudgetLine"("budgetId");

-- CreateIndex
CREATE INDEX "CatchUpPlan_userId_status_idx" ON "CatchUpPlan"("userId", "status");

-- CreateIndex
CREATE INDEX "ChatMessage_threadId_idx" ON "ChatMessage"("threadId");

-- CreateIndex
CREATE INDEX "ChatThread_userId_updatedAt_idx" ON "ChatThread"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "Debt_userId_idx" ON "Debt"("userId");

-- CreateIndex
CREATE INDEX "DebtPayment_debtId_idx" ON "DebtPayment"("debtId");

-- CreateIndex
CREATE INDEX "ExpenseShare_expenseId_idx" ON "ExpenseShare"("expenseId");

-- CreateIndex
CREATE INDEX "Festival_userId_date_idx" ON "Festival"("userId", "date");

-- CreateIndex
CREATE INDEX "ForumReply_postId_idx" ON "ForumReply"("postId");

-- CreateIndex
CREATE INDEX "Goal_userId_idx" ON "Goal"("userId");

-- CreateIndex
CREATE INDEX "GoalContribution_goalId_idx" ON "GoalContribution"("goalId");

-- CreateIndex
CREATE INDEX "HouseholdActivity_householdId_createdAt_idx" ON "HouseholdActivity"("householdId", "createdAt");

-- CreateIndex
CREATE INDEX "Investment_userId_fiscalYear_idx" ON "Investment"("userId", "fiscalYear");

-- CreateIndex
CREATE INDEX "IouLoan_userId_idx" ON "IouLoan"("userId");

-- CreateIndex
CREATE INDEX "IouPayment_loanId_idx" ON "IouPayment"("loanId");

-- CreateIndex
CREATE INDEX "LifeEventPlan_userId_idx" ON "LifeEventPlan"("userId");

-- CreateIndex
CREATE INDEX "Payment_bookingId_idx" ON "Payment"("bookingId");

-- CreateIndex
CREATE INDEX "RecoveryPlan_userId_status_idx" ON "RecoveryPlan"("userId", "status");

-- CreateIndex
CREATE INDEX "RecoveryTask_planId_idx" ON "RecoveryTask"("planId");

-- CreateIndex
CREATE INDEX "RecurringRule_userId_idx" ON "RecurringRule"("userId");

-- CreateIndex
CREATE INDEX "RecurringRule_active_nextRunOn_idx" ON "RecurringRule"("active", "nextRunOn");

-- CreateIndex
CREATE INDEX "Remittance_userId_idx" ON "Remittance"("userId");

-- CreateIndex
CREATE INDEX "ShareGrant_userId_counsellorId_idx" ON "ShareGrant"("userId", "counsellorId");

-- CreateIndex
CREATE INDEX "SharedExpense_householdId_spentOn_idx" ON "SharedExpense"("householdId", "spentOn");

-- CreateIndex
CREATE INDEX "ShockScenario_userId_idx" ON "ShockScenario"("userId");

-- CreateIndex
CREATE INDEX "SupportMessage_ticketId_idx" ON "SupportMessage"("ticketId");

-- CreateIndex
CREATE INDEX "SupportTicket_userId_updatedAt_idx" ON "SupportTicket"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "SupportTicket_status_idx" ON "SupportTicket"("status");

-- CreateIndex
CREATE INDEX "WalletTransfer_userId_idx" ON "WalletTransfer"("userId");

