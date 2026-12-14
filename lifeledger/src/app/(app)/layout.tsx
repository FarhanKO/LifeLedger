// Shell for every signed-in page: sidebar (desktop) / tab bar (mobile) + content column (1048px wide).
import { cookies } from "next/headers";
import { Sidebar } from "@/components/shell/Sidebar";
import { VIEW_COOKIE, ViewModeProvider } from "@/components/ui/Reveal";
import { pageUser } from "@/server/engine/policy/auth";
import * as settings from "@/server/modules/settings/service";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await pageUser();
  // "Simple" (default) shows headline numbers with details one click away; "Detailed" opens everything.
  const view = (await cookies()).get(VIEW_COOKIE)?.value === "detailed" ? "detailed" : "simple";
  // Settings → Display & language. globals.css reads the data-* attributes (larger text, no animations).
  const display = await settings.display(user.id);
  return (
    <ViewModeProvider initial={view}>
      <div className="min-h-screen bg-white" data-text={display.textSize} data-motion={display.reduceMotion ? "reduce" : "full"}>
        <Sidebar user={{ name: user.name, lifeStage: user.lifeStage, role: user.role }} lang={display.language} />
        <main className="px-4 pb-28 pt-5 sm:px-8 lg:ml-[296px] lg:px-12 lg:pb-12 lg:pt-8 print:m-0 print:p-0">
          <div className="mx-auto max-w-[1048px]">{children}</div>
        </main>
      </div>
    </ViewModeProvider>
  );
}
