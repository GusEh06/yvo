import { InicioRol } from '@/componentes/InicioRol';
import { primerNombre } from '@/lib/texto';

export default function InicioPersona() {
  return (
    <InicioRol
      rol="persona"
      saludo={(sesion) => `Hola, ${primerNombre(sesion.nombre)}`}
      apoyo={() => 'Mandas un envío y lo sigues hasta que llega.'}
      seccion="Tus envíos"
      frase={(n) => (n === 1 ? 'Tienes 1 envío activo.' : `Tienes ${n} envíos activos.`)}
      vacioTitulo="Todavía no mandas nada"
      vacioDetalle="Cuando crees un envío, vas a poder seguirlo desde aquí."
      puedeCrear
    />
  );
}
