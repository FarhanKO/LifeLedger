// Any other address inside the signed-in app: the in-app "Page not found" ((app)/not-found.tsx), with the sidebar.
import { notFound } from "next/navigation";

export default function UnknownPage() {
  notFound();
}
