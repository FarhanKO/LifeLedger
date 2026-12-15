// The shape the Settings page receives from modules/settings/service.ts (overview).
import type { Display } from "@/server/modules/settings/rules";

export type { Display };

export type SettingsData = {
  profile: { name: string; email: string; phone: string; lifeStage: string | null; role: string; memberSince: string; hasPassword: boolean; googleLinked: boolean };
  display: Display;
  startPages: readonly { href: string; label: string }[];
};
