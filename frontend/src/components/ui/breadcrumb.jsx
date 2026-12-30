// import React from "react";
// export const Breadcrumb = ({ ...props }) => <nav aria-label="breadcrumb" {...props} />;
// export const BreadcrumbList = ({ className = "", ...props }) => <ol className={`flex flex-wrap items-center gap-1.5 break-words text-sm text-muted-foreground sm:gap-2.5 ${className}`} {...props} />;
// export const BreadcrumbItem = ({ className = "", ...props }) => <li className={`inline-flex items-center gap-1.5 ${className}`} {...props} />;
// export const BreadcrumbLink = ({ asChild, className = "", children, ...props }) => asChild && React.isValidElement(children) ? React.cloneElement(children, { ...props, className: `transition-colors hover:text-foreground ${className} ${children.props.className || ""}` }) : <a className={`transition-colors hover:text-foreground ${className}`} {...props}>{children}</a>;
// export const BreadcrumbPage = ({ className = "", ...props }) => <span aria-current="page" aria-disabled="true" className={`font-normal text-foreground ${className}`} {...props} />;
// export const BreadcrumbSeparator = ({ children = "/", className = "", ...props }) => <li role="presentation" aria-hidden="true" className={className} {...props}>{children}</li>;
// export const BreadcrumbEllipsis = ({ className = "", ...props }) => <span aria-hidden="true" className={`flex h-9 w-9 items-center justify-center ${className}`}>…<span className="sr-only">More</span></span>;


import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { ChevronRight, MoreHorizontal } from "lucide-react"

import { cn } from "@/lib/utils"

const Breadcrumb = React.forwardRef(
  ({ ...props }, ref) => <nav ref={ref} aria-label="breadcrumb" {...props} />
)
Breadcrumb.displayName = "Breadcrumb"

const BreadcrumbList = React.forwardRef(({ className, ...props }, ref) => (
  <ol
    ref={ref}
    className={cn(
      "flex flex-wrap items-center gap-1.5 break-words text-sm text-muted-foreground sm:gap-2.5",
      className
    )}
    {...props} />
))
BreadcrumbList.displayName = "BreadcrumbList"

const BreadcrumbItem = React.forwardRef(({ className, ...props }, ref) => (
  <li
    ref={ref}
    className={cn("inline-flex items-center gap-1.5", className)}
    {...props} />
))
BreadcrumbItem.displayName = "BreadcrumbItem"

const BreadcrumbLink = React.forwardRef(({ asChild, className, ...props }, ref) => {
  const Comp = asChild ? Slot : "a"

  return (
    <Comp
      ref={ref}
      className={cn("transition-colors hover:text-foreground", className)}
      {...props} />
  );
})
BreadcrumbLink.displayName = "BreadcrumbLink"

const BreadcrumbPage = React.forwardRef(({ className, ...props }, ref) => (
  <span
    ref={ref}
    role="link"
    aria-disabled="true"
    aria-current="page"
    className={cn("font-normal text-foreground", className)}
    {...props} />
))
BreadcrumbPage.displayName = "BreadcrumbPage"

const BreadcrumbSeparator = ({
  children,
  className,
  ...props
}) => (
  <li
    role="presentation"
    aria-hidden="true"
    className={cn("[&>svg]:w-3.5 [&>svg]:h-3.5", className)}
    {...props}>
    {children ?? <ChevronRight />}
  </li>
)
BreadcrumbSeparator.displayName = "BreadcrumbSeparator"

const BreadcrumbEllipsis = ({
  className,
  ...props
}) => (
  <span
    role="presentation"
    aria-hidden="true"
    className={cn("flex h-9 w-9 items-center justify-center", className)}
    {...props}>
    <MoreHorizontal className="h-4 w-4" />
    <span className="sr-only">More</span>
  </span>
)
BreadcrumbEllipsis.displayName = "BreadcrumbElipssis"

export {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbEllipsis,
}
