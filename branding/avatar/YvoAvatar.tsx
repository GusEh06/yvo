import { useId, type CSSProperties } from "react";
import "./yvo-avatar.css";

/** Estados del avatar de Yvo. Cada uno tiene su propia reacción de entrada y su comportamiento en bucle. */
export type YvoAvatarState = "searching" | "enRoute" | "near" | "delayed" | "delivered" | "idle";

export interface YvoAvatarProps {
  /** searching: buscando repartidor · enRoute: en camino · near: llegando · delayed: retraso · delivered: entregado · idle: reposo. */
  state?: YvoAvatarState;
  /** "dark" para fondos azul noche (#0B1224). */
  theme?: "light" | "dark";
  /** Tamaño en px o cualquier medida CSS. */
  size?: number | string;
  /** Texto para lectores de pantalla. Si lo omites, se usa el del estado. */
  label?: string;
  /** Congela la animación (por ejemplo, fuera de pantalla). */
  paused?: boolean;
  className?: string;
  style?: CSSProperties;
}

const LABELS: Record<YvoAvatarState, string> = {
  "searching": "Yvo busca un repartidor",
  "enRoute": "Yvo va en camino",
  "near": "Yvo está llegando",
  "delayed": "Yvo va con retraso",
  "delivered": "Yvo entregó tu paquete",
  "idle": "Yvo descansa"
};

export function YvoAvatar({ state = "enRoute", theme = "light", size = 120, label, paused = false, className, style }: YvoAvatarProps) {
  const id = "yvo" + useId().replace(/[^a-zA-Z0-9]/g, "");
  return (
    <svg
      className={className ? "yvo-avatar " + className : "yvo-avatar"}
      data-state={state}
      data-theme={theme}
      data-paused={paused ? "true" : undefined}
      viewBox="-8 -8 216 216"
      width={size}
      height={size}
      style={style}
      role="img"
      aria-label={label ?? LABELS[state]}
    >
      <g className="av-halos"><circle className="av-halo a" cx="100" cy="100" r="86"/><circle className="av-halo b" cx="100" cy="100" r="86"/></g><g className="av-enter"><g className="av-sway"><g className="av-move"><g className="av-breath"><g className="av-squash"><path className="av-body" d="M173.5 26.5 L152.5 112.8 A54 54 0 1 1 87.2 47.5 Z"/><g className="av-face"><path className="av-brow" d="M69.2 69.8 L95.2 61.8"/><path className="av-brow" d="M139.2 69.8 L113.2 61.8"/><clipPath id={`${id}-cll`}><ellipse cx="84.24" cy="93.76" rx="15" ry="20"/></clipPath><clipPath id={`${id}-cbl`}><ellipse cx="84.24" cy="93.76" rx="15.7" ry="20.7"/></clipPath><g className="av-eye l"><ellipse className="sclera" cx="84.24" cy="93.76" rx="15" ry="20"/><g clipPath={`url(#${id}-cll)`}><g className="av-pupil"><circle className="p" cx="84.24" cy="93.76" r="8.5"/><circle className="c" cx="81.44" cy="90.56" r="2.6"/></g></g><g clipPath={`url(#${id}-cbl)`}><g className="av-lid"><rect x="67.24" y="70.76" width="34" height="46"/><line className="edge" x1="67.24" y1="116.76" x2="101.24" y2="116.76"/></g><g className="av-lid2"><rect x="67.24" y="70.76" width="34" height="46"/></g></g></g><clipPath id={`${id}-clr`}><ellipse cx="124.24" cy="93.76" rx="15" ry="20"/></clipPath><clipPath id={`${id}-cbr`}><ellipse cx="124.24" cy="93.76" rx="15.7" ry="20.7"/></clipPath><g className="av-eye r"><ellipse className="sclera" cx="124.24" cy="93.76" rx="15" ry="20"/><g clipPath={`url(#${id}-clr)`}><g className="av-pupil"><circle className="p" cx="124.24" cy="93.76" r="8.5"/><circle className="c" cx="121.44" cy="90.56" r="2.6"/></g></g><g clipPath={`url(#${id}-cbr)`}><g className="av-lid"><rect x="107.24" y="70.76" width="34" height="46"/><line className="edge" x1="107.24" y1="116.76" x2="141.24" y2="116.76"/></g><g className="av-lid2"><rect x="107.24" y="70.76" width="34" height="46"/></g></g></g><path className="av-arc" d="M70.2 99.8 Q84.2 77.8 98.2 99.8"/><path className="av-arc" d="M110.2 99.8 Q124.2 77.8 138.2 99.8"/></g></g></g></g></g></g>
    </svg>
  );
}

export default YvoAvatar;
