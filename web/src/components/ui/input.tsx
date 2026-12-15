import * as React from 'react'

import { cn } from '@/lib/utils'

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      className={cn(
        'flex h-12 w-full rounded-xl border border-border bg-card px-4 text-lg text-foreground shadow-none outline-none placeholder:text-muted-foreground focus-visible:border-magenta focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
