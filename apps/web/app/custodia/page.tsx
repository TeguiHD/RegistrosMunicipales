import type { Metadata } from "next";
import { CustodyWorkspace } from "../../src/widgets/custody-workspace";

export const metadata: Metadata = {
  title: "Custodia vehicular",
  description:
    "Gestión operativa municipal de vehículos en custodia, pagos, entrega y remate.",
};

export default function CustodyPage() {
  return <CustodyWorkspace />;
}
