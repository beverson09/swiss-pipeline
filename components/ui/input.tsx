import * as React from "react";
import { cn } from "@/lib/cn";

export function Input({ className, type = "text", ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-12 w-full rounded-xl border border-[#0B2545]/15 bg-white px-3 text-base text-[#0B2545] shadow-sm outline-none placeholder:text-[#0B2545]/40 focus-visible:ring-2 focus-visible:ring-[#C9A227]",
        className,
      )}
      {...props}
    />
  );
}
