// import React, { createContext, useContext, useState } from "react";
// const DialogContext = createContext(null);
// export function Dialog({ open: controlledOpen, defaultOpen = false, onOpenChange, children }) { const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen); const open = controlledOpen ?? uncontrolledOpen; const setOpen = (next) => { if (controlledOpen === undefined) setUncontrolledOpen(next); onOpenChange?.(next); }; return <DialogContext.Provider value={{ open, setOpen }}>{children}</DialogContext.Provider>; }
// export const DialogTrigger = React.forwardRef(function DialogTrigger({ children, asChild, ...props }, ref) { const ctx = useContext(DialogContext); const activate = (event) => { props.onClick?.(event); if (!event.defaultPrevented) ctx?.setOpen(true); }; return asChild && React.isValidElement(children) ? React.cloneElement(children, { ...props, ref, onClick: activate }) : <button ref={ref} type="button" {...props} onClick={activate}>{children}</button>; });
// export function DialogClose({ children = "Close", asChild, ...props }) { const ctx = useContext(DialogContext); const close = (event) => { props.onClick?.(event); if (!event.defaultPrevented) ctx?.setOpen(false); }; return asChild && React.isValidElement(children) ? React.cloneElement(children, { ...props, onClick: close }) : <button type="button" {...props} onClick={close}>{children}</button>; }
// export const DialogPortal = ({ children }) => <>{children}</>;
// export const DialogOverlay = ({ className = "", ...props }) => <div className={`fixed inset-0 z-50 bg-black/60 ${className}`} {...props} />;
// export const DialogContent = React.forwardRef(function DialogContent({ className = "", onKeyDown, ...props }, ref) { const ctx = useContext(DialogContext); if (ctx && !ctx.open) return null; return <section ref={ref} role="dialog" aria-modal="true" className={`fixed left-1/2 top-1/2 z-50 w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-lg ${className}`} onKeyDown={(e) => { if (e.key === "Escape") ctx?.setOpen(false); onKeyDown?.(e); }} {...props} />; });
// export const DialogHeader = ({ className = "", ...props }) => <div className={`mb-4 space-y-1 ${className}`} {...props} />;
// export const DialogFooter = ({ className = "", ...props }) => <div className={`mt-6 flex justify-end gap-2 ${className}`} {...props} />;
// export const DialogTitle = ({ className = "", ...props }) => <h2 className={`text-lg font-semibold ${className}`} {...props} />;
// export const DialogDescription = ({ className = "", ...props }) => <p className={`text-sm text-muted-foreground ${className}`} {...props} />;
import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80  data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props} />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

const DialogContent = React.forwardRef(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <DialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className
      )}
      {...props}>
      {children}
      <DialogPrimitive.Close
        className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </DialogPrimitive.Content>
  </DialogPortal>
))
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)}
    {...props} />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props} />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props} />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props} />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
