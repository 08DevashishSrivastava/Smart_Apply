// import React from "react";
// export const AlertDialog = ({ children, ...props }) => <div data-alert-dialog {...props}>{children}</div>;
// export const AlertDialogTrigger = React.forwardRef(function AlertDialogTrigger({ children, asChild, ...props }, ref) { return asChild ? React.cloneElement(children, { ...props, ref }) : <button ref={ref} type="button" {...props}>{children}</button>; });
// export const AlertDialogPortal = ({ children }) => <>{children}</>;
// export const AlertDialogOverlay = ({ className = "", ...props }) => <div className={`fixed inset-0 z-50 bg-black/60 ${className}`} {...props} />;
// export const AlertDialogContent = React.forwardRef(function AlertDialogContent({ className = "", ...props }, ref) { return <section ref={ref} role="alertdialog" aria-modal="true" className={`fixed left-1/2 top-1/2 z-50 w-[min(92vw,32rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg border border-border bg-card p-6 shadow-lg ${className}`} {...props} />; });
// export const AlertDialogHeader = ({ className = "", ...props }) => <div className={`mb-4 space-y-1 ${className}`} {...props} />;
// export const AlertDialogFooter = ({ className = "", ...props }) => <div className={`mt-6 flex justify-end gap-2 ${className}`} {...props} />;
// export const AlertDialogTitle = ({ className = "", ...props }) => <h2 className={`text-lg font-semibold ${className}`} {...props} />;
// export const AlertDialogDescription = ({ className = "", ...props }) => <p className={`text-sm text-muted-foreground ${className}`} {...props} />;
// export const AlertDialogAction = React.forwardRef(function AlertDialogAction({ className = "", ...props }, ref) { return <button ref={ref} className={`rounded-md bg-primary px-4 py-2 text-primary-foreground ${className}`} {...props} />; });
// export const AlertDialogCancel = React.forwardRef(function AlertDialogCancel({ className = "", ...props }, ref) { return <button ref={ref} type="button" className={`rounded-md border border-border px-4 py-2 ${className}`} {...props} />; });


import * as React from "react"
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog"

import { cn } from "@/lib/utils"
import { buttonVariants } from "@/components/ui/button"

const AlertDialog = AlertDialogPrimitive.Root

const AlertDialogTrigger = AlertDialogPrimitive.Trigger

const AlertDialogPortal = AlertDialogPrimitive.Portal

const AlertDialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
    ref={ref} />
))
AlertDialogOverlay.displayName = AlertDialogPrimitive.Overlay.displayName

const AlertDialogContent = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPortal>
    <AlertDialogOverlay />
    <AlertDialogPrimitive.Content
      ref={ref}
      className={cn(
        "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
        className
      )}
      {...props} />
  </AlertDialogPortal>
))
AlertDialogContent.displayName = AlertDialogPrimitive.Content.displayName

const AlertDialogHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col space-y-2 text-center sm:text-left", className)}
    {...props} />
)
AlertDialogHeader.displayName = "AlertDialogHeader"

const AlertDialogFooter = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2", className)}
    {...props} />
)
AlertDialogFooter.displayName = "AlertDialogFooter"

const AlertDialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Title ref={ref} className={cn("text-lg font-semibold", className)} {...props} />
))
AlertDialogTitle.displayName = AlertDialogPrimitive.Title.displayName

const AlertDialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props} />
))
AlertDialogDescription.displayName =
  AlertDialogPrimitive.Description.displayName

const AlertDialogAction = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Action ref={ref} className={cn(buttonVariants(), className)} {...props} />
))
AlertDialogAction.displayName = AlertDialogPrimitive.Action.displayName

const AlertDialogCancel = React.forwardRef(({ className, ...props }, ref) => (
  <AlertDialogPrimitive.Cancel
    ref={ref}
    className={cn(buttonVariants({ variant: "outline" }), "mt-2 sm:mt-0", className)}
    {...props} />
))
AlertDialogCancel.displayName = AlertDialogPrimitive.Cancel.displayName

export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
}
