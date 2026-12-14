// "Not found" for pages outside the signed-in shell (e.g. the homepage area or a switched-off test page).
import { Button } from "@/components/ui/primitives";
import { StatusPanel } from "@/components/ui/StatusPanel";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-white px-4">
      <StatusPanel icon="search" className="w-full max-w-[560px]" title="We could not find that page" text="The address may be mistyped, or the page has moved.">
        <Button variant="primary" href="/" icon="house">Go to LifeLedger</Button>
      </StatusPanel>
    </main>
  );
}
