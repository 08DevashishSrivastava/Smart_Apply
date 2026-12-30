// import React from "react";
// import { Toaster as LocalToaster } from "./toaster";
// export const toast = (message, options = {}) => { if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("smartapply:toast", { detail: { id: Date.now(), message, ...options } })); };
// toast.success = (message, options = {}) => toast(message, { ...options, type: "success" });
// toast.error = (message, options = {}) => toast(message, { ...options, type: "error" });
// toast.info = (message, options = {}) => toast(message, { ...options, type: "info" });
// export function Toaster(props) { return <LocalToaster {...props} />; }


import { useTheme } from "next-themes"
import { Toaster as Sonner, toast } from "sonner"

const Toaster = ({
  ...props
}) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme}
      className="toaster group"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props} />
  );
}

export { Toaster, toast }
