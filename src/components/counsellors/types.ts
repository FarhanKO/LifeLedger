// Shapes returned by the counsellor APIs (see modules/counsellors/service.ts).
export type CounsellorCard = {
  id: string; name: string; initials: string; tone: string; credential: string; experienceYears: number; verified: boolean;
  specializations: string[]; languages: string; rating: string; reviews: number; fee: number; feeText: string; minutes: number;
  bestMatch: boolean; nextSlot: string;
};
export type SearchResult = { smartMatch: { topic: string; message: string }; count: number; counsellors: CounsellorCard[] };
export type Day = { date: string; weekday: string; day: number; onLeave: boolean; slots: { id: string; time: string; available: boolean }[] };
export type Profile = CounsellorCard & { about: string | null; week: Day[]; reviewList: { rating: number; review: string | null; topic: string; when: string }[] };

export const AVATAR: Record<string, string> = { blue: "bg-blue-bg text-blue", green: "bg-green-bg text-green", amber: "bg-amber-bg text-amber", violet: "bg-violet-bg text-violet" };

export const SPECIALIZATIONS = ["Debt & rescheduling", "Budgeting", "Family planning", "Freelancer finances", "Tax & investment", "Retirement"];
export const LANGUAGES = ["Bangla", "English"];
