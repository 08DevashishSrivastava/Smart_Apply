// import React, { useState } from "react";
// export function Avatar({ className = "", ...props }) { return <span className={`relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted ${className}`} {...props} />; }
// export const AvatarImage = React.forwardRef(function AvatarImage({ onError, ...props }, ref) { const [failed, setFailed] = useState(false); return failed ? null : <img ref={ref} {...props} onError={(e) => { setFailed(true); onError?.(e); }} className={`aspect-square h-full w-full object-cover ${props.className || ""}`} />; });
// export function AvatarFallback({ children, className = "", ...props }) { return <span className={`flex h-full w-full items-center justify-center rounded-full bg-muted text-sm ${className}`} {...props}>{children}</span>; }


import * as React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"

import { cn } from "@/lib/utils"

const Avatar = React.forwardRef(({ className, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn("relative flex h-10 w-10 shrink-0 overflow-hidden rounded-full", className)}
    {...props} />
))
Avatar.displayName = AvatarPrimitive.Root.displayName

const AvatarImage = React.forwardRef(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    className={cn("aspect-square h-full w-full", className)}
    {...props} />
))
AvatarImage.displayName = AvatarPrimitive.Image.displayName

const AvatarFallback = React.forwardRef(({ className, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-full bg-muted",
      className
    )}
    {...props} />
))
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName

export { Avatar, AvatarImage, AvatarFallback }
