-- The counsellor starts the call; the Meet event may live in the counsellor's Google Calendar.
ALTER TABLE "Booking" ADD COLUMN "meetHostId" TEXT,
ADD COLUMN "callStartedAt" TIMESTAMP(3);
