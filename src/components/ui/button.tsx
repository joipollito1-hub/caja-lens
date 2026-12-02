"use client"

import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-[#F5F5F7] text-[#09090B] hover:bg-white rounded-lg shadow-sm font-medium",
        destructive:
          "bg-[#FF453A] text-white hover:bg-[#FF453A]/90 rounded-lg",
        outline:
          "border border-white/[0.1] bg-white/[0.03] text-[#F5F5F7] hover:bg-white/[0.08] rounded-lg",
        secondary:
          "bg-[#1C1C21] text-[#F5F5F7] hover:bg-[#27272D] rounded-lg",
        ghost: "hover:bg-white/[0.06] hover:text-white rounded-lg",
        link: "text-[#0A84FF] underline-offset-4 hover:underline",
        magenta:
          "bg-[#0A84FF] text-white hover:bg-[#0077ED] rounded-lg shadow-sm transition-colors",
        magentaOutline:
          "border border-[#0A84FF]/60 text-[#0A84FF] hover:bg-[#0A84FF] hover:text-white rounded-lg",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3",
        lg: "h-11 rounded-md px-8",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
