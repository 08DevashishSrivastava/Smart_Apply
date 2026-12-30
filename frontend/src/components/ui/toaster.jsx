// import React, { useEffect, useState } from "react";
// import { Toast, ToastDescription, ToastTitle, ToastViewport } from "./toast";
// export function Toaster({ duration = 4000, ...props }) { const [items, setItems] = useState([]); useEffect(() => { const receive = (event) => { const item = event.detail; setItems((current) => [...current, item]); window.setTimeout(() => setItems((current) => current.filter((x) => x.id !== item.id)), item.duration || duration); }; window.addEventListener("smartapply:toast", receive); return () => window.removeEventListener("smartapply:toast", receive); }, [duration]); return <ToastViewport {...props}>{items.map((item) => <Toast key={item.id} variant={item.type === "error" ? "destructive" : "default"}><ToastTitle>{item.title || (item.type === "success" ? "Success" : item.type === "error" ? "Error" : "Notification")}</ToastTitle><ToastDescription>{item.message}</ToastDescription></Toast>)}</ToastViewport>; }


import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
              {description && (
                <ToastDescription>{description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}

