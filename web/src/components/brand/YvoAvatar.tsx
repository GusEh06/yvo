import { cn } from '@/lib/utils'

type YvoAvatarProps = {
  className?: string
}

/**
 * Isotipo provisional: una gota con ojos.
 * Cuando exista branding/YvoAvatar.tsx, este archivo es el que se reemplaza.
 */
export function YvoAvatar({ className }: YvoAvatarProps) {
  return (
    <svg viewBox="0 0 64 84" className={cn('text-magenta', className)} aria-hidden="true">
      <path
        fill="currentColor"
        d="M32 3C32 3 7 36 7 53a25 25 0 0 0 50 0C57 36 32 3 32 3z"
      />
      <ellipse cx="24" cy="52" rx="4" ry="4.6" fill="var(--blush)" />
      <ellipse cx="40" cy="52" rx="4" ry="4.6" fill="var(--blush)" />
      <circle cx="25.3" cy="52.4" r="1.7" fill="var(--eggplant)" />
      <circle cx="41.3" cy="52.4" r="1.7" fill="var(--eggplant)" />
    </svg>
  )
}
