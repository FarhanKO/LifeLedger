-- Goals, life events, festivals and IOU due dates pushed to Google Calendar: which event each one became.
CREATE TABLE "CalendarSyncItem" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CalendarSyncItem_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "CalendarSyncItem_userId_key_key" ON "CalendarSyncItem"("userId", "key");
ALTER TABLE "CalendarSyncItem" ADD CONSTRAINT "CalendarSyncItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
