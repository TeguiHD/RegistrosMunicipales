import type { Metadata } from "next";
import { MonitoringDashboard } from "../src/widgets/monitoring-dashboard";

export const metadata: Metadata = {
  title: "Centro de monitoreo",
  description:
    "Vista operativa municipal de alertas, despliegue territorial y analítica.",
};

export default function Page() {
  return <MonitoringDashboard />;
}
