import * as React from 'react'
import { DayPicker } from 'react-day-picker'
import { es } from 'react-day-picker/locale'

import { cn } from '@/lib/utils'

/** Calendario de marca: español, semana desde el lunes, selección y foco en magenta. */
function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      locale={es}
      weekStartsOn={1}
      showOutsideDays
      className={cn('p-3', className)}
      classNames={{
        months: 'relative',
        month: 'space-y-3',
        month_caption: 'flex h-9 items-center justify-center',
        caption_label: 'text-base font-medium',
        nav: 'absolute inset-x-0 top-0 flex justify-between',
        button_previous: 'inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
        button_next: 'inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40',
        chevron: 'h-4 w-4 fill-current',
        month_grid: 'border-collapse',
        weekdays: 'flex',
        weekday: 'w-10 text-sm font-normal text-muted-foreground',
        week: 'mt-1 flex',
        day: 'h-10 w-10 p-0 text-center',
        day_button: 'amount h-10 w-10 rounded-lg text-base hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        selected: '[&>button]:bg-magenta [&>button]:text-white [&>button]:hover:bg-magenta',
        today: '[&>button]:font-semibold [&>button]:underline [&>button]:underline-offset-4',
        outside: 'text-muted-foreground opacity-50',
        disabled: 'opacity-30 [&>button]:cursor-not-allowed [&>button]:hover:bg-transparent',
        hidden: 'invisible',
        ...classNames,
      }}
      {...props}
    />
  )
}

export { Calendar }
