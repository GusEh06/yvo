import * as React from 'react'
import * as CheckboxPrimitive from '@radix-ui/react-checkbox'

import { cn } from '@/lib/utils'

function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-border bg-card text-white outline-none focus-visible:border-magenta focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 data-[state=checked]:border-magenta data-[state=checked]:bg-magenta',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="inline-flex"><svg viewBox="0 0 16 16" aria-hidden="true" className="h-3.5 w-3.5"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  )
}

export { Checkbox }
