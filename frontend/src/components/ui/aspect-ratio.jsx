// import React from "react";
// export function AspectRatio({ ratio = 1, children, className = "", ...props }) { return <div className={`relative w-full ${className}`} style={{ aspectRatio: ratio }} {...props}>{children}</div>; }


import * as AspectRatioPrimitive from "@radix-ui/react-aspect-ratio"

const AspectRatio = AspectRatioPrimitive.Root

export { AspectRatio }
