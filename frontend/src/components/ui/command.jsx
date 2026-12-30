// import React, { createContext, useContext, useMemo, useState } from "react";
// const CommandContext = createContext({ query: "", setQuery() {} });
// export function Command({ children, className = "", ...props }) { const [query, setQuery] = useState(""); return <CommandContext.Provider value={{ query, setQuery }}><div role="search" className={`flex flex-col overflow-hidden rounded-md border border-border bg-popover text-popover-foreground ${className}`} {...props}>{children}</div></CommandContext.Provider>; }
// export function CommandInput({ placeholder = "Search commands", ...props }) { const { query, setQuery } = useContext(CommandContext); return <input aria-label="Search commands" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} className="h-11 border-b bg-transparent px-3 outline-none" {...props} />; }
// export const CommandList = ({ className = "", ...props }) => <div role="listbox" className={`max-h-72 overflow-y-auto p-1 ${className}`} {...props} />;
// export const CommandEmpty = ({ children = "No results found.", ...props }) => <div className="py-6 text-center text-sm" {...props}>{children}</div>;
// export const CommandGroup = ({ heading, children, ...props }) => <div role="group" aria-label={heading} className="overflow-hidden p-1" {...props}>{heading && <div className="px-2 py-1.5 text-xs font-medium text-muted-foreground">{heading}</div>}{children}</div>;
// export function CommandItem({ children, value = typeof children === "string" ? children : "", onSelect, className = "", ...props }) { const { query } = useContext(CommandContext); if (query && !value.toLowerCase().includes(query.toLowerCase())) return null; return <button type="button" role="option" onClick={() => onSelect?.(value)} className={`flex w-full cursor-pointer items-center rounded-sm px-2 py-1.5 text-left text-sm hover:bg-accent ${className}`} {...props}>{children}</button>; }
// export const CommandShortcut = ({ className = "", ...props }) => <span className={`ml-auto text-xs tracking-widest text-muted-foreground ${className}`} {...props} />;
// export const CommandSeparator = ({ className = "", ...props }) => <div role="separator" className={`-mx-1 my-1 h-px bg-border ${className}`} {...props} />;
// export const CommandLoading = ({ children = "Loading", ...props }) => <div role="status" {...props}>{children}</div>;
// export const useCommandFilter = (items, query) => useMemo(() => items.filter((item) => String(item).toLowerCase().includes(query.toLowerCase())), [items, query]);


import * as React from "react"
import { Command as CommandPrimitive } from "cmdk"
import { Search } from "lucide-react"

import { cn } from "@/lib/utils"
import { Dialog, DialogContent } from "@/components/ui/dialog"

const Command = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive
    ref={ref}
    className={cn(
      "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
      className
    )}
    {...props} />
))
Command.displayName = CommandPrimitive.displayName

const CommandDialog = ({
  children,
  ...props
}) => {
  return (
    <Dialog {...props}>
      <DialogContent className="overflow-hidden p-0">
        <Command
          className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-group]]:px-2 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  );
}

const CommandInput = React.forwardRef(({ className, ...props }, ref) => (
  <div className="flex items-center border-b px-3" cmdk-input-wrapper="">
    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
    <CommandPrimitive.Input
      ref={ref}
      className={cn(
        "flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props} />
  </div>
))

CommandInput.displayName = CommandPrimitive.Input.displayName

const CommandList = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive.List
    ref={ref}
    className={cn("max-h-[300px] overflow-y-auto overflow-x-hidden", className)}
    {...props} />
))

CommandList.displayName = CommandPrimitive.List.displayName

const CommandEmpty = React.forwardRef((props, ref) => (
  <CommandPrimitive.Empty ref={ref} className="py-6 text-center text-sm" {...props} />
))

CommandEmpty.displayName = CommandPrimitive.Empty.displayName

const CommandGroup = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive.Group
    ref={ref}
    className={cn(
      "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground",
      className
    )}
    {...props} />
))

CommandGroup.displayName = CommandPrimitive.Group.displayName

const CommandSeparator = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive.Separator ref={ref} className={cn("-mx-1 h-px bg-border", className)} {...props} />
))
CommandSeparator.displayName = CommandPrimitive.Separator.displayName

const CommandItem = React.forwardRef(({ className, ...props }, ref) => (
  <CommandPrimitive.Item
    ref={ref}
    className={cn(
      "relative flex cursor-default gap-2 select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none data-[disabled=true]:pointer-events-none data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground data-[disabled=true]:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
      className
    )}
    {...props} />
))

CommandItem.displayName = CommandPrimitive.Item.displayName

const CommandShortcut = ({
  className,
  ...props
}) => {
  return (
    <span
      className={cn("ml-auto text-xs tracking-widest text-muted-foreground", className)}
      {...props} />
  );
}
CommandShortcut.displayName = "CommandShortcut"

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
}
