// "Not found" inside the signed-in shell: a wrong address, or a record that is not yours or was deleted
// (pages call notFound() for those). "/" sends each role to its own home (see proxy.ts).
import { Button } from "@/components/ui/primitives";
import { StatusPanel } from "@/components/ui/StatusPanel";

export default function NotFound() {
  return (
    <StatusPanel
      icon="search"
      className="mt-6"
      title="We could not find that page"
      text="The address may be mistyped, or the item was deleted or belongs to another account."
    >
      <Button variant="primary" href="/" icon="house">Go to my home page</Button>
    </StatusPanel>
  );
}
