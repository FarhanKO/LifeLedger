// Remittances now live in the lower half of the Income page (they are income too). Old links still work.
import { redirect } from "next/navigation";

export default function RemittancesPage() {
  redirect("/income#remittance");
}
