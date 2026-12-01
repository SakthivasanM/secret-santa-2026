import { AlertCircle } from "lucide-react";

export function QueryErrorAlert({
  title = "Database Error",
  message,
}: {
  title?: string;
  message: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
      <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
      <div>
        <p className="font-bold">{title}</p>
        <p className="text-xs text-red-800 mt-0.5">{message}</p>
      </div>
    </div>
  );
}
