import { AdminObjections } from "@/components/admin/AdminObjections";

export const metadata = { title: "Objections · Admin | Onset", robots: { index: false } };

export default function AdminObjectionsPage() {
  return (
    <div className="mx-auto w-[min(92%,56rem)] py-8">
      <AdminObjections />
    </div>
  );
}
