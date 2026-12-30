// import React from "react";
// export function Skeleton({ className = "", ...props }) { return <div aria-hidden="true" className={`animate-pulse rounded-md bg-muted ${className}`} {...props} />; }


import { cn } from "@/lib/utils"

function Skeleton({
  className,
  ...props
}) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-primary/10", className)}
      {...props} />
  );
}

export { Skeleton }
