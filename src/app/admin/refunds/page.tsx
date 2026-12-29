import { AdminRefunds } from "@/components/admin/AdminRefunds";

export const metadata = { title: "Refunds · Admin | Onset", robots: { index: false } };

export default function AdminRefundsPage() {
  return (
    <div className="mx-auto w-[min(92%,56rem)] py-8">
      <AdminRefunds />
    </div>
  );
}
