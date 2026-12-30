// import React from "react";
// export function ToggleGroup({ type = "single", value, defaultValue, onValueChange, children, className = "", ...props }) { return <div role="group" data-type={type} data-value={value ?? defaultValue} className={`flex items-center gap-1 ${className}`} {...props}>{React.Children.map(children, (child) => React.cloneElement(child, { pressed: type === "multiple" ? (value || defaultValue || []).includes(child.props.value) : (value ?? defaultValue) === child.props.value, onPressedChange: (pressed) => { if (type === "multiple") { const current = value || defaultValue || []; onValueChange?.(pressed ? [...current, child.props.value] : current.filter((v) => v !== child.props.value)); } else onValueChange?.(pressed ? child.props.value : ""); } }))}</div>; }


import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"

import { cn } from "@/lib/utils"
import { toggleVariants } from "@/components/ui/toggle"

const ToggleGroupContext = React.createContext({
  size: "default",
  variant: "default",
})

const ToggleGroup = React.forwardRef(({ className, variant, size, children, ...props }, ref) => (
  <ToggleGroupPrimitive.Root
    ref={ref}
    className={cn("flex items-center justify-center gap-1", className)}
    {...props}>
    <ToggleGroupContext.Provider value={{ variant, size }}>
      {children}
    </ToggleGroupContext.Provider>
  </ToggleGroupPrimitive.Root>
))

ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName

const ToggleGroupItem = React.forwardRef(({ className, children, variant, size, ...props }, ref) => {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      ref={ref}
      className={cn(toggleVariants({
        variant: context.variant || variant,
        size: context.size || size,
      }), className)}
      {...props}>
      {children}
    </ToggleGroupPrimitive.Item>
  );
})

ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName

export { ToggleGroup, ToggleGroupItem }
