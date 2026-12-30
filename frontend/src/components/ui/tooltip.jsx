// import React from "react";
// export const TooltipProvider = ({ children }) => <>{children}</>;
// export const Tooltip = ({ children, ...props }) => <span className="group relative inline-flex" {...props}>{children}</span>;
// export const TooltipTrigger = ({ children, asChild, ...props }) => asChild && React.isValidElement(children) ? React.cloneElement(children, props) : <span tabIndex={0} {...props}>{children}</span>;
// export const TooltipContent = ({ children, side = "top", className = "", ...props }) => <span role="tooltip" className={`pointer-events-none absolute z-50 w-max max-w-xs rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 ${side === "bottom" ? "top-full mt-2" : side === "left" ? "right-full mr-2" : side === "right" ? "left-full ml-2" : "bottom-full mb-2"} ${className}`} {...props}>{children}</span>;


import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

const TooltipProvider = TooltipPrimitive.Provider

const Tooltip = TooltipPrimitive.Root

const TooltipTrigger = TooltipPrimitive.Trigger

const TooltipContent = React.forwardRef(({ className, sideOffset = 4, ...props }, ref) => (
  <TooltipPrimitive.Portal>
    <TooltipPrimitive.Content
      ref={ref}
      sideOffset={sideOffset}
      className={cn(
        "z-50 overflow-hidden rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground animate-in fade-in-0 zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 origin-[--radix-tooltip-content-transform-origin]",
        className
      )}
      {...props} />
  </TooltipPrimitive.Portal>
))
TooltipContent.displayName = TooltipPrimitive.Content.displayName

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
