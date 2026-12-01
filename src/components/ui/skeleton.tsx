import { cn } from "@/lib/utils";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-shimmer rounded-xl bg-gradient-to-r from-[#101827]/[0.06] via-[#D6A84B]/15 to-[#101827]/[0.06]",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
