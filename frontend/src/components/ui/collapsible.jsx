// import React from "react";
// export const Collapsible = ({ open, defaultOpen, onOpenChange, children, ...props }) => <details open={open ?? defaultOpen} onToggle={(e) => onOpenChange?.(e.currentTarget.open)} {...props}>{children}</details>;
// export const CollapsibleTrigger = ({ children, ...props }) => <summary className="cursor-pointer list-none" {...props}>{children}</summary>;
// export const CollapsibleContent = ({ children, ...props }) => <div {...props}>{children}</div>;


import * as CollapsiblePrimitive from "@radix-ui/react-collapsible"

const Collapsible = CollapsiblePrimitive.Root

const CollapsibleTrigger = CollapsiblePrimitive.CollapsibleTrigger

const CollapsibleContent = CollapsiblePrimitive.CollapsibleContent

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
