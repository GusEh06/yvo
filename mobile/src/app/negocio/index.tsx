import { InicioRol } from '@/componentes/InicioRol';

export default function InicioNegocio() {
  return (
    <InicioRol
      rol="negocio"
      saludo={(sesion) => sesion.detalle}
      apoyo={() => 'Los pedidos del local salen a tarifa fija.'}
      seccion="Despachos de hoy"
      frase={(n) => (n === 1 ? 'Tienes 1 despacho activo.' : `Tienes ${n} despachos activos.`)}
      vacioTitulo="No hay despachos"
      vacioDetalle="Cuando salga un pedido del local, aparece en esta pantalla."
      puedeCrear
    />
  );
}
