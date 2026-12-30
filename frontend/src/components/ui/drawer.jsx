// import React from "react";
// export const Drawer = ({ children, ...props }) => <div data-drawer {...props}>{children}</div>;
// export const DrawerTrigger = ({ children, ...props }) => <button type="button" {...props}>{children}</button>;
// export const DrawerPortal = ({ children }) => <>{children}</>;
// export const DrawerClose = ({ children, ...props }) => <button type="button" {...props}>{children}</button>;
// export const DrawerOverlay = ({ className = "", ...props }) => <div className={`fixed inset-0 z-50 bg-black/60 ${className}`} {...props} />;
// export const DrawerContent = ({ side = "bottom", children, className = "", ...props }) => <section role="dialog" aria-modal="true" className={`fixed z-50 border bg-card p-6 shadow-lg ${side === "left" ? "inset-y-0 left-0 w-3/4 border-r" : side === "right" ? "inset-y-0 right-0 w-3/4 border-l" : side === "top" ? "inset-x-0 top-0 border-b" : "inset-x-0 bottom-0 border-t"} ${className}`} {...props}>{children}</section>;
// export const DrawerHeader = ({ className = "", ...props }) => <div className={`space-y-1.5 ${className}`} {...props} />;
// export const DrawerFooter = ({ className = "", ...props }) => <div className={`mt-auto flex flex-col gap-2 ${className}`} {...props} />;
// export const DrawerTitle = ({ className = "", ...props }) => <h2 className={`text-lg font-semibold ${className}`} {...props} />;
// export const DrawerDescription = ({ className = "", ...props }) => <p className={`text-sm text-muted-foreground ${className}`} {...props} />;



import * as React from "react"
import { Drawer as DrawerPrimitive } from "vaul"

import { cn } from "@/lib/utils"

const Drawer = ({
  shouldScaleBackground = true,
  ...props
}) => (
  <DrawerPrimitive.Root shouldScaleBackground={shouldScaleBackground} {...props} />
)
Drawer.displayName = "Drawer"

const DrawerTrigger = DrawerPrimitive.Trigger

const DrawerPortal = DrawerPrimitive.Portal

const DrawerClose = DrawerPrimitive.Close

const DrawerOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DrawerPrimitive.Overlay
    ref={ref}
    className={cn("fixed inset-0 z-50 bg-black/80", className)}
    {...props} />
))
DrawerOverlay.displayName = DrawerPrimitive.Overlay.displayName

const DrawerContent = React.forwardRef(({ className, children, ...props }, ref) => (
  <DrawerPortal>
    <DrawerOverlay />
    <DrawerPrimitive.Content
      ref={ref}
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 mt-24 flex h-auto flex-col rounded-t-[10px] border bg-background",
        className
      )}
      {...props}>
      <div className="mx-auto mt-4 h-2 w-[100px] rounded-full bg-muted" />
      {children}
    </DrawerPrimitive.Content>
  </DrawerPortal>
))
DrawerContent.displayName = "DrawerContent"

const DrawerHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("grid gap-1.5 p-4 text-center sm:text-left", className)}
    {...props} />
)
DrawerHeader.displayName = "DrawerHeader"

const DrawerFooter = ({
  className,
  ...props
}) => (
  <div className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />
)
DrawerFooter.displayName = "DrawerFooter"

const DrawerTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DrawerPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props} />
))
DrawerTitle.displayName = DrawerPrimitive.Title.displayName

const DrawerDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DrawerPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props} />
))
DrawerDescription.displayName = DrawerPrimitive.Description.displayName

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
}
