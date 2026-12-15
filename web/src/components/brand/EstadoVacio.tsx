import type { ReactNode } from 'react'

import { YvoAvatar, type YvoAvatarState } from '@/brand/avatar/YvoAvatar'
import { useTheme } from '@/components/theme/ThemeProvider'
import { cn } from '@/lib/utils'

type Props = {
  avatar?: YvoAvatarState
  titulo: string
  texto?: string
  /** h1 si es lo principal de la pantalla, h2 dentro de una sección, p si solo acompaña. */
  nivel?: 'h1' | 'h2' | 'p'
  /** Avisa a quien usa lector de pantalla cuando aparece o cambia. */
  anunciar?: boolean
  compacto?: boolean
  className?: string
  children?: ReactNode
}

/** Vacío con alma (DESIGN.md §6): avatar, una frase corta y, si hace falta, una acción. */
export function EstadoVacio({ avatar = 'idle', titulo, texto, nivel = 'p', anunciar = false, compacto = false, className, children }: Props) {
  const { theme } = useTheme()
  const Titulo = nivel
  return (
    <div
      className={cn('flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:gap-6', className)}
      role={anunciar ? 'status' : undefined}
    >
      <YvoAvatar state={avatar} theme={theme} size={compacto ? 72 : 104} />
      <div className="min-w-0">
        <Titulo className={cn('display', compacto ? 'text-2xl' : 'text-3xl md:text-4xl')}>{titulo}</Titulo>
        {texto ? <p className="mt-2 max-w-md text-xl">{texto}</p> : null}
        {children ? <div className="mt-4">{children}</div> : null}
      </div>
    </div>
  )
}
