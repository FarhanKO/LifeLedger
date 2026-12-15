// Settings → Display & language → "বাংলা": the sidebar, bottom tabs and "More" drawer in Bangla.
// Keys are the English labels used in Sidebar.tsx; a label without a translation stays in English.
export type Lang = "en" | "bn";

const BN: Record<string, string> = {
  Overview: "সারসংক্ষেপ",
  Dashboard: "ড্যাশবোর্ড",
  Alerts: "সতর্কবার্তা",
  "AI Assistant": "এআই সহকারী",
  Money: "টাকাপয়সা",
  Transactions: "লেনদেন",
  "Bills & Calendar": "বিল ও ক্যালেন্ডার",
  Budget: "বাজেট",
  Goals: "লক্ষ্য",
  "Debts & IOUs": "ঋণ ও ধার-দেনা",
  Household: "পরিবার",
  Income: "আয়",
  "Income & Remittance": "আয় ও রেমিট্যান্স",
  Prepare: "প্রস্তুতি",
  "Emergency Fund": "জরুরি তহবিল",
  "Shock Simulator": "ধাক্কা সিমুলেটর",
  "Life Events": "জীবনের ঘটনা",
  "Tax & Invest": "কর ও বিনিয়োগ",
  Help: "সহায়তা",
  Counsellors: "পরামর্শদাতা",
  Sessions: "সেশন",
  Community: "কমিউনিটি",
  Settings: "সেটিংস",
  "Help & support": "সাহায্য ও সহায়তা",
  "Log out": "লগ আউট",
  Home: "হোম",
  Bills: "বিল",
  More: "আরও",
  "Finish your assessment": "মূল্যায়ন শেষ করুন",
};

/** The label in the chosen language (English when there is no translation). */
export function navLabel(text: string, lang: Lang): string {
  return lang === "bn" ? (BN[text] ?? text) : text;
}
