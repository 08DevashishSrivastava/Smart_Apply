// import React from "react";
// export const Card = React.forwardRef(function Card({ className = "", ...props }, ref) { return <div ref={ref} className={`rounded-lg border border-border bg-card text-card-foreground shadow-sm ${className}`} {...props} />; });
// export const CardHeader = ({ className = "", ...props }) => <div className={`flex flex-col space-y-1.5 p-6 ${className}`} {...props} />;
// export const CardTitle = ({ className = "", ...props }) => <h3 className={`text-2xl font-semibold leading-none tracking-tight ${className}`} {...props} />;
// export const CardDescription = ({ className = "", ...props }) => <p className={`text-sm text-muted-foreground ${className}`} {...props} />;
// export const CardContent = ({ className = "", ...props }) => <div className={`p-6 pt-0 ${className}`} {...props} />;
// export const CardFooter = ({ className = "", ...props }) => <div className={`flex items-center p-6 pt-0 ${className}`} {...props} />;


import * as React from "react"

import { cn } from "@/lib/utils"

const Card = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("rounded-xl border bg-card text-card-foreground shadow", className)}
    {...props} />
))
Card.displayName = "Card"

const CardHeader = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex flex-col space-y-1.5 p-6", className)}
    {...props} />
))
CardHeader.displayName = "CardHeader"

const CardTitle = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("font-semibold leading-none tracking-tight", className)}
    {...props} />
))
CardTitle.displayName = "CardTitle"

const CardDescription = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props} />
))
CardDescription.displayName = "CardDescription"

const CardContent = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("p-6 pt-0", className)} {...props} />
))
CardContent.displayName = "CardContent"

const CardFooter = React.forwardRef(({ className, ...props }, ref) => (
  <div
    ref={ref}
    className={cn("flex items-center p-6 pt-0", className)}
    {...props} />
))
CardFooter.displayName = "CardFooter"

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent }
