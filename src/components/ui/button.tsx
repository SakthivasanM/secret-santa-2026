import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A84B] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.99]",
  {
    variants: {
      variant: {
        default:
          "bg-[#B91C31] text-white shadow-sm hover:bg-[#991527] hover:shadow-md",
        navy: "bg-[#101827] text-white shadow-sm hover:bg-[#1f2937] hover:shadow-md",
        gold: "bg-[#D6A84B] text-[#101827] shadow-sm hover:bg-[#c59638] hover:shadow-md",
        outline:
          "border border-[#101827]/15 bg-white text-[#101827] hover:bg-[#F3F4F6] hover:border-[#101827]/25",
        ghost:
          "text-[#101827] hover:bg-[#101827]/5 hover:text-[#B91C31]",
        destructive:
          "bg-red-600 text-white shadow-sm hover:bg-red-700",
        link: "text-[#B91C31] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-lg px-3 text-xs",
        lg: "h-12 rounded-xl px-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
