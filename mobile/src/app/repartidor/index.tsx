import { InicioRol } from '@/componentes/InicioRol';
import { primerNombre } from '@/lib/texto';

export default function InicioRepartidor() {
  return (
    <InicioRol
      rol="repartidor"
      saludo={(sesion) => `Hola, ${primerNombre(sesion.nombre)}`}
      apoyo={(sesion) => sesion.detalle}
      seccion="Para hoy"
      frase={(n) => (n === 1 ? 'Tienes 1 entrega asignada.' : `Tienes ${n} entregas asignadas.`)}
      vacioTitulo="Nada asignado"
      vacioDetalle="Cuando te toque una entrega, la vas a ver en esta pantalla."
    />
  );
}
