// import React, { createContext, useContext } from "react";
// const FormContext = createContext({});
// export const Form = ({ children, ...props }) => <FormContext.Provider value={{}}><form {...props}>{children}</form></FormContext.Provider>;
// export const FormField = ({ name, children }) => <FormContext.Provider value={{ name }}>{children}</FormContext.Provider>;
// export function useFormField() { const field = useContext(FormContext); const id = field.name || "field"; return { name: field.name, formItemId: `${id}-form-item`, formDescriptionId: `${id}-form-item-description`, formMessageId: `${id}-form-item-message` }; }
// export const FormItem = ({ className = "", ...props }) => { const { formItemId } = useFormField(); return <div id={formItemId} className={`space-y-2 ${className}`} {...props} />; };
// export const FormLabel = ({ className = "", ...props }) => { const { formItemId } = useFormField(); return <label htmlFor={formItemId} className={`text-sm font-medium ${className}`} {...props} />; };
// export const FormControl = ({ children }) => { const { formItemId, formDescriptionId, formMessageId } = useFormField(); return React.cloneElement(children, { id: formItemId, "aria-describedby": `${formDescriptionId} ${formMessageId}` }); };
// export const FormDescription = ({ className = "", ...props }) => { const { formDescriptionId } = useFormField(); return <p id={formDescriptionId} className={`text-sm text-muted-foreground ${className}`} {...props} />; };
// export const FormMessage = ({ children, className = "", ...props }) => { const { formMessageId } = useFormField(); return children ? <p id={formMessageId} role="alert" className={`text-sm font-medium text-destructive ${className}`} {...props}>{children}</p> : null; };


import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { Controller, FormProvider, useFormContext } from "react-hook-form";

import { cn } from "@/lib/utils"
import { Label } from "@/components/ui/label"

const Form = FormProvider

const FormFieldContext = React.createContext({})

const FormField = (
  {
    ...props
  }
) => {
  return (
    <FormFieldContext.Provider value={{ name: props.name }}>
      <Controller {...props} />
    </FormFieldContext.Provider>
  );
}

const useFormField = () => {
  const fieldContext = React.useContext(FormFieldContext)
  const itemContext = React.useContext(FormItemContext)
  const { getFieldState, formState } = useFormContext()

  const fieldState = getFieldState(fieldContext.name, formState)

  if (!fieldContext) {
    throw new Error("useFormField should be used within <FormField>")
  }

  const { id } = itemContext

  return {
    id,
    name: fieldContext.name,
    formItemId: `${id}-form-item`,
    formDescriptionId: `${id}-form-item-description`,
    formMessageId: `${id}-form-item-message`,
    ...fieldState,
  }
}

const FormItemContext = React.createContext({})

const FormItem = React.forwardRef(({ className, ...props }, ref) => {
  const id = React.useId()

  return (
    <FormItemContext.Provider value={{ id }}>
      <div ref={ref} className={cn("space-y-2", className)} {...props} />
    </FormItemContext.Provider>
  );
})
FormItem.displayName = "FormItem"

const FormLabel = React.forwardRef(({ className, ...props }, ref) => {
  const { error, formItemId } = useFormField()

  return (
    <Label
      ref={ref}
      className={cn(error && "text-destructive", className)}
      htmlFor={formItemId}
      {...props} />
  );
})
FormLabel.displayName = "FormLabel"

const FormControl = React.forwardRef(({ ...props }, ref) => {
  const { error, formItemId, formDescriptionId, formMessageId } = useFormField()

  return (
    <Slot
      ref={ref}
      id={formItemId}
      aria-describedby={
        !error
          ? `${formDescriptionId}`
          : `${formDescriptionId} ${formMessageId}`
      }
      aria-invalid={!!error}
      {...props} />
  );
})
FormControl.displayName = "FormControl"

const FormDescription = React.forwardRef(({ className, ...props }, ref) => {
  const { formDescriptionId } = useFormField()

  return (
    <p
      ref={ref}
      id={formDescriptionId}
      className={cn("text-[0.8rem] text-muted-foreground", className)}
      {...props} />
  );
})
FormDescription.displayName = "FormDescription"

const FormMessage = React.forwardRef(({ className, children, ...props }, ref) => {
  const { error, formMessageId } = useFormField()
  const body = error ? String(error?.message ?? "") : children

  if (!body) {
    return null
  }

  return (
    <p
      ref={ref}
      id={formMessageId}
      className={cn("text-[0.8rem] font-medium text-destructive", className)}
      {...props}>
      {body}
    </p>
  );
})
FormMessage.displayName = "FormMessage"

export {
  useFormField,
  Form,
  FormItem,
  FormLabel,
  FormControl,
  FormDescription,
  FormMessage,
  FormField,
}
