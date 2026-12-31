import { AdminCreators } from "@/components/admin/AdminCreators";

export const metadata = { title: "Creators · Admin | Onset", robots: { index: false } };

export default function AdminCreatorsPage() {
  return (
    <div className="mx-auto w-[min(92%,56rem)] py-8">
      <AdminCreators />
    </div>
  );
}
