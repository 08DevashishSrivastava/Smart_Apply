// import React from "react";
// export function InputOTP({ maxLength = 6, value = "", onChange, className = "", ...props }) { return <input inputMode="numeric" autoComplete="one-time-code" maxLength={maxLength} value={value} onChange={(e) => onChange?.(e.target.value.replace(/\D/g, "").slice(0, maxLength))} className={`h-10 w-40 rounded-md border border-input bg-background px-3 text-center font-mono tracking-[0.5em] ${className}`} {...props} />; }
// export const InputOTPGroup = ({ children, ...props }) => <div className="flex" {...props}>{children}</div>;
// export const InputOTPSlot = ({ children, className = "", ...props }) => <span className={`flex h-10 w-10 items-center justify-center border-y border-r first:border-l ${className}`} {...props}>{children}</span>;
// export const InputOTPSeparator = () => <span className="px-2">-</span>;


import * as React from "react"
import { OTPInput, OTPInputContext } from "input-otp"
import { Minus } from "lucide-react"

import { cn } from "@/lib/utils"

const InputOTP = React.forwardRef(({ className, containerClassName, ...props }, ref) => (
  <OTPInput
    ref={ref}
    containerClassName={cn("flex items-center gap-2 has-[:disabled]:opacity-50", containerClassName)}
    className={cn("disabled:cursor-not-allowed", className)}
    {...props} />
))
InputOTP.displayName = "InputOTP"

const InputOTPGroup = React.forwardRef(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center", className)} {...props} />
))
InputOTPGroup.displayName = "InputOTPGroup"

const InputOTPSlot = React.forwardRef(({ index, className, ...props }, ref) => {
  const inputOTPContext = React.useContext(OTPInputContext)
  const { char, hasFakeCaret, isActive } = inputOTPContext.slots[index]

  return (
    <div
      ref={ref}
      className={cn(
        "relative flex h-9 w-9 items-center justify-center border-y border-r border-input text-sm shadow-sm transition-all first:rounded-l-md first:border-l last:rounded-r-md",
        isActive && "z-10 ring-1 ring-ring",
        className
      )}
      {...props}>
      {char}
      {hasFakeCaret && (
        <div
          className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-4 w-px animate-caret-blink bg-foreground duration-1000" />
        </div>
      )}
    </div>
  );
})
InputOTPSlot.displayName = "InputOTPSlot"

const InputOTPSeparator = React.forwardRef(({ ...props }, ref) => (
  <div ref={ref} role="separator" {...props}>
    <Minus />
  </div>
))
InputOTPSeparator.displayName = "InputOTPSeparator"

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator }
