import { ContractsView } from "@/components/app/LiveContracts";

export const metadata = { title: "Contracts · Creator | Onset" };

export default function CreatorContractsPage() {
  return <ContractsView party="creator" />;
}
