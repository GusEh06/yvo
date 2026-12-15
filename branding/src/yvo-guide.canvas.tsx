import { Page, Section, Text, Rows, Table, Callout, Image, Video, BulletList, NumberedList, CodeBlock, Properties, TableOfContents, Grid, Footnote, TextLink } from "grok/canvas";

export default function App() {
  return (
    <Page
      title="Yvo: guía de marca"
      summary="Segunda versión de la identidad de Yvo: el símbolo D (ojitos que miran al rumbo), modo oscuro azul noche, pantallas pensadas para negocios con tarifa fija y tokens para React."
      width="wide"
      palette={["#E8317F", "#FF9A3D", "#14B8A6"]}
    >
      <Image src="asset:hero.png" alt="Logo D de Yvo con el lema Ya voy, el texto de propuesta para negocios y la pantalla de seguimiento en un teléfono" ratio="1600/560" />

      <Section heading="Qué cambió en esta versión" id="cambios">
        <Text>El D quedó aprobado, junto con el ícono de la app y el video de seguimiento. Esta última ronda pulió dos cosas, y las demás decisiones de la versión anterior siguen.</Text>
        <Rows
          rows={[
            { title: "La “y” del wordmark está redibujada", detail: "La de la fuente tenía una muesca en la unión de la cola. Ahora son dos diagonales con la inclinación y el grosor de la “v”, y una cola recta de corte plano. Regeneré todas las variantes, en SVG y PNG." },
            { title: "El avatar tiene seis estados y está vivo", detail: "Respira, mira con saltos rápidos de ojo, parpadea sin patrón y reacciona distinto al buscar repartidor, ir en camino, llegar, retrasarse, entregar y descansar. Es un solo SVG con CSS y un componente de React con la prop state." },
            { title: "Hay un logo nuevo, el D", detail: "Es el C, con sus ojitos, pero con el comportamiento del A: respira, pulsa, mira alrededor y parpadea. Sin el punto del “o”, que era lo que no te gustaba. Lo recomiendo; el C queda de respaldo." },
            { title: "Se fueron las etiquetas y las burbujas", detail: "Ya no hay rótulos chiquitos en las esquinas, ni píldoras, ni el “En vivo”. La jerarquía sale del tamaño, el peso y la frase. Los estados son una palabra con color, y los botones son rectángulos con radio de 12 px." },
            { title: "El modo oscuro ahora es azul noche", detail: "Fondo #0B1224 en lugar de la berenjena. El magenta, el naranja y el jade siguen como acentos. La berenjena queda solo como color del texto sobre fondos claros y de la tinta del logo." },
            { title: "Las pantallas hablan primero a los negocios", detail: "Un panel con tarifa fija por envío y gasto mensual que se puede calcular de memoria, junto a la pantalla de seguimiento que ve el cliente final." },
          ]}
        />
        <Text>No investigué métricas ni precios del mercado todavía: primero el diseño. Todos los montos y nombres en las pantallas son ejemplos inventados, y la regla de tarifa fija es texto de muestra hasta que la definamos.</Text>
      </Section>

      <Callout>
        El D es el logo aprobado y el C queda archivado. Antes de enamorarte del nombre, revisa que esté libre: dominio y marca en las clases 39 (entregas) y 42 (software) del registro de marcas de Panamá. Yo no lo he verificado.
      </Callout>

      <TableOfContents
        items={[
          { label: "Concepto de marca" },
          { label: "Qué tomé de OpenBot y Grok Bot" },
          { label: "Nombre y wordmark" },
          { label: "Logo" },
          { label: "Color" },
          { label: "Tipografía" },
          { label: "Voz y tono" },
          { label: "Movimiento" },
          { label: "Pantallas y componentes" },
          { label: "Tokens para React" },
          { label: "Archivos y siguientes pasos" },
        ]}
      />

      <Section heading="Concepto de marca" id="concepto">
        <Text>Yvo es la respuesta que quieres oír cuando esperas un paquete: “ya voy”. Entregas a tarifa fija en Panamá, con un enlace que muestra al repartidor en el mapa, y una marca que se siente como alguien y no como un formulario. Su cliente principal es el negocio que no quiere sorpresas en el costo: sabe cuánto paga por cada envío y cuánto le saldrá el mes.</Text>
        <Properties
          items={[
            { label: "Promesa", value: "Un precio por envío que no cambia. Ruta a la vista. Alguien que da la cara." },
            { label: "Idea central", value: "Ya voy: avisar y cumplir, con calidez." },
            { label: "Lema", value: "Ya voy." },
            { label: "Descriptor", value: "Entregas a precio fijo para tu negocio, con cada envío a la vista." },
            { label: "Qué no es", value: "No es un asistente de IA ni un chatbot. La vida viene de la personalidad, el texto y el movimiento." },
          ]}
        />
        <Rows
          rows={[
            { title: "1. Cercano", detail: "Habla de tú y con nombre propio: “Marisol va en camino”, no “su pedido está en tránsito”." },
            { title: "2. Puntual y honesto", detail: "Da la hora real y avisa primero la mala noticia. Si hay tranque, lo dice." },
            { title: "3. Con chispa", detail: "Un toque de humor suave y un par de ojos que parpadean. Nunca payaso." },
            { title: "4. Tranquilo", detail: "No grita ni mete presión. Una sola exclamación por mensaje, reservada para “¡Entregado!”." },
            { title: "5. Panameño sin disfraz", detail: "Tranque, Vía Brasil, B/. 4.50. Local de verdad, sin caricatura." },
          ]}
        />
      </Section>

      <Section heading="Qué tomé de OpenBot y Grok Bot" id="referencias">
        <Text>Leí el texto y el CSS de las dos páginas de inicio y miré capturas de ambas. Tomé principios, no formas: Yvo no copia sus mascotas.</Text>
        <Section heading="OpenBot">
          <Text>Miré la <TextLink href="https://openbot.run/es">página de OpenBot en español</TextLink>.</Text>
          <Rows
            rows={[
              { title: "El logo tiene ojos que viven", detail: "En el CSS hay animaciones del logo: parpadeo de 0,19 s, “mirar alrededor” cada 6 s, sorpresa, guiño de 0,36 s y una de fiesta de 1,2 s. Yvo toma el parpadeo y la mirada, con los mismos tiempos y la curva .77, 0, .175, 1." },
              { title: "Los agentes son personas con nombre", detail: "Ada, Linus y Grace hablan en el chat con hora y frases cortas: “Todo bien. Ya lo fusioné.” Yvo hace lo mismo con el repartidor: tiene nombre, hora y verbo propio." },
              { title: "Titulares cortos y con voz", detail: "“Conoce a OpenBot”, “La máquina de agentes.”, “Siempre activo”. Frases de cinco palabras, con punto final. De ahí sale “Ya voy.”" },
              { title: "Un solo acento de luz sobre fondo sobrio", detail: "Fondo oscuro y un haz magenta y violeta. Yvo lo traduce a azul noche con el magenta como único brillo." },
              { title: "Inter y una mono, curvas suaves", detail: "Usan Inter Variable más una mono, con las curvas .23, 1, .32, 1 y .22, 1, .36, 1 para entrar. Yvo usa una grotesca con más carácter, pero conserva la mono para los datos y esas mismas curvas." },
            ]}
          />
        </Section>
        <Section heading="Grok Bot">
          <Text>Miré la <TextLink href="https://grok.com/product/bot">página de producto de Grok Bot</TextLink>.</Text>
          <Rows
            rows={[
              { title: "Cada bot es una figura imperfecta con dos ojitos", detail: "Blobs de colores distintos, cada uno con ojos de píldora. El carácter está en la silueta y la mirada. Yvo se distingue porque su silueta tiene rumbo: termina en punta, hacia donde va." },
              { title: "Un color por personalidad", detail: "En su CSS cada agente tiene un acento propio, y uno de ellos es un magenta (#EB4699). Yvo usa un solo color vivo, el magenta, y lo hace suyo." },
              { title: "Toman la iniciativa con datos concretos", detail: "“Morning! Four of your accounts renew next month, so I pulled their usage…” Dice qué hizo y con cuánto. Yvo: “Marisol llega en unos 12 min.”" },
              { title: "Estados con una palabra", detail: "“Working”, “Solved”, “Matched”, “PO differs”. Yvo usa Reservado, Recogido, En camino y Entregado." },
              { title: "Respiración y entrada suave", detail: "Animaciones llamadas gc-breathe, gc-pulse y fadeSlideUp; filas que entran en 0,35 s. Yvo usa 2,4 s para el pulso y 0,32 s para cambiar de estado." },
              { title: "Antes y después con un número", detail: "“10 days → 30 minutes”. Una sola cifra que cuenta la historia. Yvo la usa para el precio: B/. 4.50, sin sorpresas." },
            ]}
          />
        </Section>
        <Text>Lo que no tomamos: sus mascotas redondas, el fondo negro neutro como identidad ni el lenguaje de “equipo de agentes”. Yvo es una marca de entregas, no de IA.</Text>
      </Section>

      <Section heading="Nombre y wordmark" id="nombre">
        <Text>“Yvo” son tres letras que se dicen sin esfuerzo y que suenan a “ya voy”. Es una lectura de marca, no una etimología.</Text>
        <Table
          columns={["Lectura", "Qué aporta"]}
          rows={[
            ["Ya voy", "La frase de quien llega. Es cercana, local y promete acción."],
            ["Yo + voy", "Un servicio personal, de alguien que se hace responsable."],
            ["Tres letras", "Cabe en un ícono de app, en un enlace corto y en una moto."],
          ]}
        />
        <Text>Una advertencia: la “Y” inicial puede leerse “i griega”. Por eso el wordmark va en minúscula y el lema “Ya voy.” lo acompaña, para que se lea “i-vo”. El wordmark usa Bricolage Grotesque 700 convertida a trazos para la “v” y la “o”, así que no depende de ninguna fuente instalada. La “y” está dibujada a mano: sus dos brazos van en la misma diagonal y con el mismo grosor que la “v”, y la cola baja recta hasta un corte plano, sin muescas.</Text>
      </Section>

      <Section heading="Logo" id="logo">
        <Text>El D nace de tu comentario. Del C conserva los ojitos y la silueta de gota; del A, lo que te gustó: el reposo, el pulso y que se mire alrededor. La gota termina en una punta que señala hacia arriba y a la derecha, que es el rumbo del repartidor, y los ojos se desplazan hacia ese lado. Así también funciona como marcador de mapa, sin parecer un pin genérico.</Text>
        <Image src="asset:concepts.png" alt="Concepto D grande, recomendado, junto al C como respaldo; los conceptos A y B quedan archivados" ratio="1680/800" />
        <Table
          columns={["Concepto", "Fortaleza", "Riesgo"]}
          rows={[
            [{ text: "D, aprobado", tone: "success" }, "Ojitos como el C y vida como el A. La punta le da rumbo, se lee a 16 px y sirve de marcador en el mapa.", "Dos ojos y silueta redonda se parecen a otras mascotas; la punta y la mirada hacia el rumbo son lo que lo separa."],
            ["C, archivado", "El más tierno y directo.", "Más estático y más cercano a los blobs de OpenBot y Grok Bot."],
            ["A y B, archivados", "A: anillo con punto que late. B: una Y de ruta.", "A se leía como diana; B era genérico. Los archivos siguen en la carpeta."],
          ]}
        />
        <Image src="asset:logo-system.png" alt="Sistema del logo D: versión principal con espacio libre, sobre azul noche, sobre magenta, una tinta, ícono de app y tamaños mínimos" ratio="1680/900" />
        <Text>Reglas rápidas: el espacio libre es el ancho de un ojo por cada lado; el wordmark no baja de 80 px de ancho ni el símbolo de 20 px; las ondas del pulso solo desde 64 px; y sobre azul noche el cuerpo sube a magenta 400.</Text>
        <Image src="asset:expresiones.png" alt="Seis expresiones del símbolo D: neutra, buscando, mirando a la derecha, preocupada, contenta y dormida" ratio="1680/420" />
        <Text>Las expresiones son pocas y con función: buscando mientras asignamos repartidor, preocupado en un retraso, contento al entregar y dormido en los estados vacíos. No se usan como decoración.</Text>
        <Table
          columns={["Archivo", "Para qué"]}
          rows={[
            ["logo/yvo-d-wordmark.svg y .png", "Principal sobre blush o blanco"],
            ["logo/yvo-d-wordmark-dark.svg y .png", "Sobre azul noche; el cuerpo sube a #FF5C9E"],
            ["logo/yvo-d-wordmark-onmagenta.svg y .png", "Sobre magenta: cuerpo y letras blancos, ojos del color del fondo"],
            ["logo/yvo-d-wordmark-mono.svg y .png", "Una tinta: facturas, sellos, grabado"],
            ["logo/yvo-d-symbol.svg y .png, y -solo, -dark", "Avatar, mapa y carga, con o sin ondas"],
            ["logo/yvo-d-icon.svg, y yvo-d-icon-512, 192, 64 y 32 .png", "Ícono de app y favicon"],
            ["logo/yvo-d-symbol-animated.svg y -animated-dark.svg", "El avatar en camino con todo su comportamiento, en CSS puro"],
            ["logo/yvo-d-wordmark-animated.svg y -animated-dark.svg", "Wordmark con el avatar vivo"],
            ["logo/yvo-d-icon-animated.svg", "Ícono de app con parpadeo y mirada"],
            ["avatar/ (YvoAvatar.tsx, yvo-avatar.css, svg/)", "Avatar con seis estados para la app, ver Movimiento"],
            ["logo/yvo-d-expr-*.svg", "Seis expresiones"],
            ["logo/yvo-a-*, yvo-b-*, yvo-c-*", "Conceptos anteriores, por si quieres volver"],
          ]}
        />
      </Section>

      <Section heading="Color" id="color">
        <Text>La paleta es la que elegiste y no cambia. Lo nuevo es el fondo del modo oscuro, que pasa de berenjena a azul noche, y que el texto sobre fondos claros sigue siendo berenjena.</Text>
        <Image src="asset:palette.png" alt="Paleta con sus escalas, el azul noche del modo oscuro y la proporción de uso en modo claro y oscuro" ratio="1680/610" />
        <Table
          columns={["Color", "Hex", "Dónde va"]}
          rows={[
            ["Magenta 500", "#E8317F", "Marca: logo, punto del repartidor, ilustración, titulares grandes, íconos"],
            ["Magenta 600", "#CC2C73", "Acción: botones con texto blanco, enlaces, foco"],
            ["Magenta 400", "#FF5C9E", "Lo mismo, en modo oscuro"],
            ["Naranja 500", "#FF9A3D", "Solo destacados: punto de origen, aviso de retraso, sección activa. Nunca botón principal ni texto sobre claro"],
            ["Jade 500", "#14B8A6", "Entregado y éxito; texto berenjena encima en claro, navy en oscuro"],
            ["Blush", "#FFF4F7", "Fondo del modo claro y texto del modo oscuro"],
            ["Berenjena", "#2A1230", "Texto sobre fondos claros y tinta del logo. Ya no es fondo"],
            ["Azul noche", "#0B1224", "Fondo del modo oscuro. Tarjeta #121B31, menú #19243F, borde #26334F"],
            ["Rojo 600", "#B3261E", "Errores, siempre con ícono y texto. Rojo claro #FF9B91 en oscuro"],
          ]}
        />
        <Table
          columns={["Modo", "Fondo", "Texto", "Magenta", "Naranja", "Jade"]}
          rows={[
            ["Claro", "60 % blush", "25 % berenjena", "10 %", "3 %", "2 %"],
            ["Oscuro", "65 % azul noche", "20 % blush", "10 %", "3 %", "2 %"],
          ]}
        />
        <Text>El magenta nunca pasa del 10 %: si la pantalla se ve rosa, hay demasiado. En oscuro el azul tan profundo hace que el magenta destaque sin gritar.</Text>
        <Section heading="Qué pasó con la berenjena">
          <Text>Antes ponía el fondo oscuro y daba un tono rosado-morado a toda la interfaz. Ahora solo hace dos cosas: es el color del texto y los íconos sobre blush o blanco, y la tinta del logo en su versión principal y en la de una tinta. En modo oscuro no aparece: el texto es blush y el fondo es azul noche.</Text>
        </Section>
        <Section heading="Contraste en modo claro (WCAG AA: 4,5 para texto, 3 para gráficos)">
          <Table
            columns={["Combinación", "Ratio", "Uso"]}
            rows={[
              ["Berenjena sobre blush", { text: "15,9", tone: "success" }, "Texto principal"],
              ["Berenjena 65 % (#756176) sobre blush", { text: "5,2", tone: "success" }, "Texto secundario"],
              ["Blanco sobre Magenta 600", { text: "5,0", tone: "success" }, "Texto de botón"],
              ["Magenta 600 sobre blanco o blush", { text: "5,0 o 4,7", tone: "success" }, "Enlaces"],
              ["Magenta 700 sobre Magenta 50", { text: "5,5", tone: "success" }, "Texto sobre tintes"],
              ["Naranja 700 (#B55700) sobre blush", { text: "4,5", tone: "success" }, "Texto naranja, apenas pasa"],
              ["Jade 700 (#0E7E72) sobre blush", { text: "4,6", tone: "success" }, "Palabra “Entregado”"],
              ["Rojo 600 sobre blush", { text: "6,1", tone: "success" }, "Errores"],
              ["Borde de campo #B07A95 sobre blanco", { text: "3,5", tone: "success" }, "Contorno de inputs (mínimo 3)"],
              ["Magenta 500 sobre blush", { text: "3,8", tone: "warning" }, "Solo gráficos y texto de 24 px o más"],
              ["Blanco sobre Magenta 500", { text: "4,1", tone: "warning" }, "Solo texto grande"],
              ["Naranja 500 sobre blush", { text: "2,0", tone: "danger" }, "Nunca como texto"],
              ["Blanco sobre jade", { text: "2,5", tone: "danger" }, "Nunca: usa berenjena"],
            ]}
          />
        </Section>
        <Section heading="Contraste en modo oscuro (azul noche)">
          <Table
            columns={["Combinación", "Ratio", "Uso"]}
            rows={[
              ["Blush #FFF4F7 sobre #0B1224", { text: "17,4", tone: "success" }, "Texto principal (15,9 sobre tarjeta)"],
              ["#A4B0C8 sobre fondo, tarjeta y menú", { text: "8,5 · 7,8 · 7,1", tone: "success" }, "Texto secundario"],
              ["Magenta 400 #FF5C9E sobre fondo, tarjeta y menú", { text: "6,5 · 5,9 · 5,3", tone: "success" }, "Enlaces, foco y cifras destacadas"],
              ["Azul noche sobre Magenta 400", { text: "6,5", tone: "success" }, "Texto de botón"],
              ["Jade claro #5FD8CB sobre tarjeta", { text: "9,9", tone: "success" }, "Palabra “Entregado”"],
              ["Rojo claro #FF9B91 sobre tarjeta", { text: "8,4", tone: "success" }, "Errores"],
              ["Naranja 500 sobre fondo", { text: "8,8", tone: "success" }, "Destacados, también como texto"],
              ["Jade 500 sobre fondo", { text: "7,5", tone: "success" }, "Gráficos y relleno"],
              ["Magenta 500 sobre fondo", { text: "4,6", tone: "success" }, "Logo y gráficos"],
              ["Borde de campo #6B7DA3 sobre tarjeta o fondo", { text: "4,2 y 4,5", tone: "success" }, "Contorno de inputs (mínimo 3)"],
              ["Borde decorativo #26334F", { text: "1,4", tone: "warning" }, "Solo separa tarjetas; nunca sostiene información"],
            ]}
          />
        </Section>
        <Section heading="Cómo se construyeron los tonos">
          <BulletList
            items={[
              "Magenta 50, 100, 200 y 300: magenta mezclado con blanco al 90, 80, 60 y 40 %.",
              "Magenta 600, 700 y 800: magenta mezclado con berenjena al 15, 30 y 45 %, para oscurecerlo sin enfriarlo.",
              "Magenta 400 (#FF5C9E): aclarado a mano para el modo oscuro, hasta pasar 4,5 sobre todas las superficies.",
              "Azul noche: un azul de matiz 223 con muy poca luz. Tarjeta, menú y borde suben su luminosidad en pasos pequeños para que se note la capa sin sombras pesadas.",
              "Naranja 100 y Jade 100: el color al 20 y al 15 % sobre blanco. Naranja 700 y Jade 700 y 800: oscurecidos hasta llegar a 4,5 sobre su fondo.",
              "Texto secundario en claro: berenjena al 65 % sobre blush (#756176). En oscuro: #A4B0C8.",
            ]}
          />
        </Section>
      </Section>

      <Section heading="Tipografía" id="tipografia">
        <Image src="asset:type.png" alt="Muestras de Bricolage Grotesque para títulos, Figtree para texto y DM Mono para datos" ratio="1680/470" />
        <Rows
          rows={[
            { title: "Bricolage Grotesque, para titulares (700 y 800)", detail: "Una grotesca con detalles raros y calidez. Da personalidad sin ponerse infantil, y en pesos 700 a 800 aguanta titulares apretados. Descarté las redondeadas tipo Nunito porque harían ver a Yvo como una app para niños." },
            { title: "Figtree, para interfaz y texto (400 y 600)", detail: "Sans geométrica y amable, con aperturas abiertas que se leen bien a 14 y 16 px." },
            { title: "DM Mono, para datos (500)", detail: "Códigos de envío, minutos y montos. Una mono dice “dato exacto” y alinea las cifras, que importa cuando el panel es de dinero." },
          ]}
        />
        <Table
          columns={["Uso", "Fuente", "Tamaño / interlínea", "Peso", "Tracking"]}
          rows={[
            ["Hero web", "Bricolage", "64 / 64", "800", "-0,03 em"],
            ["Cifra del panel de negocio", "Bricolage", "56 / 56", "800", "-0,03 em"],
            ["H1", "Bricolage", "36 / 40", "700", "-0,02 em"],
            ["Titular de estado (app)", "Bricolage", "28 / 30", "700", "-0,02 em"],
            ["H2", "Bricolage", "24 / 28", "700", "-0,01 em"],
            ["Cuerpo", "Figtree", "16 / 24", "400", "0"],
            ["Texto pequeño", "Figtree", "14 / 20", "400", "0"],
            ["Botón y enlace", "Figtree", "14 / 16", "600", "0"],
            ["Código, minutos y montos", "DM Mono", "14 a 22", "500", "0"],
          ]}
        />
        <Text>Las tres son Google Fonts con licencia abierta. Nada de texto por debajo de 14 px, y 16 px en los campos para que iOS no haga zoom. No hay rótulos en mayúsculas con letras separadas: si algo necesita título, es una frase.</Text>
      </Section>

      <Section heading="Voz y tono" id="voz">
        <Text>Yvo habla como un vecino que hace bien su trabajo: dice quién, qué, cuándo y cuánto, en español de Panamá y de tú. Con un negocio, además, habla en cuentas claras.</Text>
        <BulletList
          items={[
            "Empieza por la noticia y deja el detalle para después.",
            "Sé concreto: minutos, calle, nombre y monto, no “pronto” ni “tarifa competitiva”.",
            "Las malas noticias van de frente y con lo que haremos.",
            "Una sola exclamación por mensaje, y solo para lo bueno.",
            "Sin emojis en mensajes del sistema, y sin culpar al usuario.",
            "Sé local sin forzarlo: tranque, Vía Brasil, B/. 4.50.",
          ]}
        />
        <Table
          columns={["En vez de", "Yvo dice"]}
          rows={[
            ["Su pedido ha sido recogido por el mensajero.", "Marisol ya tiene tu paquete."],
            ["¡Ups! Algo salió mal.", "Algo falló de nuestro lado. Tu envío está a salvo."],
            ["Estimado cliente, le informamos un retraso.", "Hay tranque en Vía Brasil. Marisol llega unos 10 min más tarde."],
            ["Tarifas dinámicas según demanda.", "B/. 4.50 por envío. La misma sin importar la hora ni el tráfico."],
            ["Error 403: acceso denegado.", "Este enlace ya no está activo."],
          ]}
        />
        <Section heading="Para el negocio">
          <Table
            columns={["Dónde", "Titular", "Detalle"]}
            rows={[
              ["Panel, arriba", "Este mes llevas B/. 234.00 en 52 envíos.", "Cada envío cuesta B/. 4.50. Hoy, mañana y el 31 de diciembre."],
              ["Panel, proyección", "Al ritmo de estas dos semanas, cerrarías diciembre en unos 118 envíos.", "Eso son B/. 531.00. Si mañana mandas 20 más, sumas B/. 90.00."],
              ["Panel, tarifa", "Tu tarifa: B/. 4.50 por envío.", "La misma sin importar la hora ni el tráfico."],
              ["Antes de pedir", "Este envío cuesta B/. 4.50.", "Sin extras. Lo ves moverse en el mapa apenas salga."],
              ["Factura", "Diciembre: 118 envíos × B/. 4.50", "Total B/. 531.00. Sin cargos por hora pico."],
              ["Aviso al negocio", "Entregamos el pedido de Carlos en Costa del Este.", "Todo en orden. Costó B/. 4.50."],
            ]}
          />
        </Section>
        <Section heading="Estados del seguimiento">
          <Table
            columns={["Estado", "Titular", "Detalle"]}
            rows={[
              ["Reservado", "Listo, tu envío quedó reservado", "Estamos buscando quién te lo lleva."],
              ["Asignado", "Marisol lo va a recoger", "Llega a Av. Balboa a las 3:10 p. m."],
              ["Recogido", "Marisol ya tiene tu paquete", "Arrancó la ruta. Te avisamos cuando esté cerca."],
              ["En camino", "Tu paquete va en camino", "Marisol llega en unos 12 min. Puedes cerrar esto, el enlace sigue vivo."],
              ["Ya casi", "Ya casi, Marisol llega", "Menos de 2 min. Ten a la mano a quien reciba."],
              ["Entregado", "¡Entregado!", "Llegó a las 3:42 p. m. Gracias por esperar."],
              ["Retraso", "Hay tranque en Vía Brasil", "Marisol va unos 10 min más tarde de lo previsto. Te avisamos apenas cambie algo."],
              ["Sin señal", "Perdimos a Marisol un momento", "Seguimos esperando su ubicación. El último punto fue hace 1 min."],
              ["No se pudo entregar", "No pudimos entregarlo", "Nadie abrió en la dirección y Marisol esperó unos minutos. ¿Lo intentamos otra vez?"],
            ]}
          />
        </Section>
        <Section heading="Estados vacíos">
          <Table
            columns={["Dónde", "Titular", "Detalle y botón"]}
            rows={[
              ["Negocio sin envíos", "Todavía no has mandado nada este mes", "Cuando mandes el primero, aquí verás cuánto llevas. · Mandar un envío"],
              ["Cliente sin envíos", "Aquí todavía no hay envíos", "Cuando pidas el primero, lo verás moverse en el mapa."],
              ["Repartidor sin trabajo", "Todo tranquilo por ahora", "Te avisamos apenas caiga un envío cerca de ti."],
              ["Enlace vencido", "Este enlace ya no está activo", "Si el envío es reciente, pídele a quien te lo mandó que te comparta otro."],
              ["Búsqueda sin resultado", "No encontramos ese envío", "Revisa el código, que se ve así: YV-4F7K2."],
            ]}
          />
        </Section>
        <Section heading="Errores">
          <Table
            columns={["Caso", "Titular", "Detalle"]}
            rows={[
              ["Dirección no válida", "No encontramos esa dirección en el mapa", "Prueba con el nombre del edificio o un punto de referencia."],
              ["GPS apagado (repartidor)", "No podemos ver dónde estás", "Activa la ubicación para que tu cliente te vea en el mapa. Solo se comparte mientras llevas un envío."],
              ["Sin conexión", "Se fue la señal", "Seguimos guardando tu ruta y la subimos cuando vuelvas a tener conexión."],
              ["Pago rechazado", "No pudimos cobrar la tarjeta", "Revisa los datos o prueba con otra. Tu envío sigue reservado mientras tanto."],
              ["Error nuestro", "Algo falló de nuestro lado", "Tu envío está a salvo. Intenta otra vez en un momento y, si sigue, escríbenos."],
            ]}
          />
        </Section>
        <Section heading="Notificaciones">
          <Table
            columns={["Para quién", "Mensaje"]}
            rows={[
              ["Cliente, en camino", "Marisol va en camino con tu paquete. Llega en unos 12 min. Míralo en vivo."],
              ["Cliente, cerca", "Marisol está cerca. Ten a la mano a quien reciba."],
              ["Cliente, entregado", "¡Entregado! Tu paquete llegó a las 3:42 p. m."],
              ["Negocio", "Entregamos el pedido de Carlos en Costa del Este. Costó B/. 4.50."],
              ["Repartidor", "Nuevo envío cerca de ti: Av. Balboa a Costa del Este. ¿Lo tomas?"],
            ]}
          />
        </Section>
        <Text>Los nombres, lugares, horas y precios de estos textos son ejemplos para la guía. La tarifa de B/. 4.50 y la promesa de no variar por hora o tráfico son texto de muestra: son decisiones de negocio que aún hay que definir.</Text>
      </Section>

      <Section heading="Movimiento" id="movimiento">
        <Text>Yvo se mueve con un propósito: informar y dar compañía. Todo el comportamiento vive en el propio SVG, en CSS puro y sin librerías.</Text>
        <Section heading="El avatar, vivo">
          <Text>El avatar es el corazón de la marca, así que nunca está quieto del todo. Respira, se aprieta y se estira al ritmo de lo que hace, mira con saltos rápidos y pausas como los ojos de verdad, y parpadea sin patrón. Cada estado del envío tiene su propia entrada y su propio bucle.</Text>
          <Image src="asset:avatar-estados.png" alt="Los seis estados del avatar con tres poses cada uno: buscando repartidor, en camino, llegando, retraso, entregado y reposo" ratio="1680/784" />
          <Video src="asset:yvo-d-estados.mp4" alt="Los seis estados del avatar en movimiento, a la vez, durante doce segundos" ratio="16/9" />
          <Table
            columns={["Estado", "Reacción al entrar", "Qué hace en bucle"]}
            rows={[
              ["Buscando repartidor", "Se infla un poco, 0,5 s.", "Barre con la mirada de lado a lado y hacia arriba; la cabeza la sigue con un pequeño retraso, en ciclos de 4,6 s. Ondas rápidas, como un radar, cada 1,6 s."],
              ["En camino", "Arranca con un tirón hacia adelante, 0,55 s.", "Trota cada 1,15 s, respira cada 4,4 s y mira al rumbo con pausas y tres vistazos por ciclo de 7,3 s: izquierda, arriba y derecha. Una onda cada 2,4 s."],
              ["Llegando", "Se agacha y salta, 0,5 s.", "Ojos 12 % más grandes, saltitos cada 0,62 s y una onda cada 1,1 s. Mira al frente y, de vez en cuando, baja la vista a la calle."],
              ["Retraso", "Una sacudida corta, 0,8 s.", "Cejas preocupadas y pupilas más chicas. Mira con nervio entre el camino, el piso y el cielo, parpadea más seguido, suspira cada 3,4 s y se balancea. Las ondas son naranja y lentas."],
              ["Entregado", "Se agacha, salta 22 unidades y cae con un aplastón, 1,1 s. Se vuelve jade y suelta una onda.", "Ojos cerrados de contento. Menea el cuerpo y da dos saltitos cada 3,2 s."],
              ["Reposo", "Se desinfla despacio, 1,2 s.", "Párpados caídos, respira hondo cada 5,4 s, cabecea y, cada 9 s, se sobresalta: abre los ojos de golpe y mira al frente."],
            ]}
          />
          <Image src="asset:avatar-estados-dark.png" alt="Los seis estados del avatar sobre azul noche" ratio="1680/364" />
        </Section>
        <Section heading="Cómo se mueven los ojos">
          <BulletList
            items={[
              "Saccades: la mirada salta en unos 150 ms con una curva que arranca rápido y frena, y luego se queda fija entre 0,5 y 3 s. En esa fijación hay una microderiva de un par de unidades, para que nunca sea una pausa muerta.",
              "La cara completa se desplaza un 35 % de lo que se mueve la pupila, así que al mirar a un lado parece que gira la cabeza.",
              "Cada pupila tiene un destello de luz que viaja con ella.",
              "El parpadeo tarda unos 0,23 s: 90 ms en cerrar y 140 ms en abrir. Cada estado tiene su propio compás (9,1, 7,7, 11 y 5,3 s), hay un doble parpadeo y el ojo derecho va 20 ms detrás, para que no se vea mecánico.",
              "Los párpados son tapas del color del cuerpo, con el borde en tinta. Por eso los ojos medio cerrados del reposo se ven como párpados y no como ojos aplastados.",
              "Los estados se cambian con transiciones de 280 a 320 ms en párpados, tamaño de los ojos y color; el cuerpo pasa de magenta a jade sin saltos.",
            ]}
          />
        </Section>
        <Section heading="Para la app">
          <Text>El avatar viene como un componente de React con la prop state, y también como SVG autocontenido: el CSS va dentro del archivo, así que sirve en una etiqueta img, en un fondo o en línea. Hay un demo con botones para probar todos los estados y el modo oscuro.</Text>
          <Table
            columns={["Archivo", "Para qué"]}
            rows={[
              ["avatar/YvoAvatar.tsx", "Componente con state (searching, enRoute, near, delayed, delivered, idle), theme, size, label, paused, className y style"],
              ["avatar/yvo-avatar.css", "Todo el comportamiento; lo importa el componente"],
              ["avatar/svg/yvo-avatar-<estado>.svg y -dark.svg", "Doce SVG autocontenidos, uno por estado y tema"],
              ["avatar/yvo-avatar.svg", "El avatar en camino, listo para usar"],
              ["avatar/demo.html", "Demo con botones; ábrelo en cualquier navegador"],
              ["motion/yvo-d-estados.mp4", "El clip de los seis estados"],
            ]}
          />
          <CodeBlock language="tsx" maxHeight={300}>{"import { YvoAvatar } from \"./avatar/YvoAvatar\";\n\n// El estado cambia con la prop; cada cambio dispara la reacción de entrada de ese estado.\n<YvoAvatar state=\"enRoute\" size={96} />\n<YvoAvatar state=\"delivered\" size={96} />\n<YvoAvatar state=\"delayed\" theme=\"dark\" size={96} />\n\n// Sin React: un <img> con el SVG autocontenido\n// <img src=\"avatar/svg/yvo-avatar-near.svg\" width=\"96\" height=\"96\" alt=\"Yvo está llegando\" />"}</CodeBlock>
          <BulletList
            items={[
              "Se anima con @property (Chrome 85 o más, Safari 16.4 o más, Firefox 128 o más). En un navegador anterior, la mirada salta sin suavizar, pero todo lo demás funciona.",
              "Con prefers-reduced-motion se apagan todas las animaciones y cada estado se queda en su pose: cejas en el retraso, ojos contentos en el entregado, párpados caídos en el reposo.",
              "Con paused, o data-paused en el SVG, se congela. Úsalo en listas largas para animar solo lo que se ve.",
              "El componente no corre JavaScript para animar: solo cambia el atributo data-state.",
              "No lo compilé dentro de un proyecto de React: lo escribí contra los tipos de React y lo probé como SVG y CSS en el navegador.",
            ]}
          />
        </Section>
        <Section heading="Reglas generales de movimiento">
        <Table
          columns={["Movimiento", "Duración", "Curva", "Detalle"]}
          rows={[
            ["Onda del repartidor", "2400 ms, en bucle", "cubic-bezier(.22, 1, .36, 1)", "Dos ondas desfasadas 800 ms que se abren desde el cuerpo y se desvanecen. Más rápida al llegar y naranja en el retraso."],
            ["Saccade", "150 ms", "cubic-bezier(.12, .9, .2, 1)", "Arranque rápido y frenada suave; luego, microderiva."],
            ["Parpadeo", "unos 230 ms", "cubic-bezier(.45, 0, .55, 1)", "Tapa superior e inferior; el ojo derecho va 20 ms después."],
            ["Cambio de estado", "320 ms", "cubic-bezier(.22, 1, .36, 1)", "El titular entra con opacidad 0 a 1 y sube 10 px."],
            ["Entregado", "1100 ms, más 1300 ms de onda", "cubic-bezier(.22, 1, .36, 1)", "Agacharse, saltar, caer aplastado y reposar; la onda jade se abre detrás."],
            ["Ruta que se pinta", "continuo con el GPS", "cubic-bezier(.77, 0, .175, 1)", "El tramo recorrido es sólido y el pendiente va en puntos."],
            ["Botón al pulsar", "120 ms", "ease-out", "scale .97"],
            ["Tarjeta al pasar el cursor", "200 ms", "cubic-bezier(.22, 1, .36, 1)", "Sube 2 px y gana sombra."],
            ["Carga", "1600 ms, lineal", "linear", "Franja suave sobre un esqueleto."],
            ["Notificación en pantalla", "320 ms entra, 200 ms sale", "cubic-bezier(.22, 1, .36, 1)", "Desde abajo, con opacidad."],
          ]}
        />
        <BulletList
          items={[
            "Se anima un solo avatar a la vez en una pantalla: el del repartidor en el mapa, o el de la carga.",
            "El pulso no finge datos: si el GPS lleva más de 30 segundos sin actualizar, el avatar pasa a reposo y el texto lo dice.",
            "En el mapa, los ojos miran hacia el rumbo real del repartidor.",
            "Solo se animan transform, opacidad y variables del avatar, para mantener 60 fps en teléfonos modestos.",
            "Con prefers-reduced-motion los cambios son instantáneos. El estado se sigue viendo en texto y color.",
          ]}
        />
        </Section>
      </Section>

      <Section heading="Pantallas y componentes" id="pantallas">
        <Text>Dos pantallas cuentan el producto. El panel es de quien paga, el negocio; el seguimiento es de quien espera, sin cuenta y desde un enlace. El negocio es el foco, así que va primero.</Text>
        <Section heading="Panel del negocio">
          <Text>La cifra es lo primero que se lee: cuánto llevas y en cuántos envíos. Debajo, una frase que explica el modelo: cada envío cuesta lo mismo. El gráfico no son barras abstractas: cada cuadrito es un envío de B/. 4.50, así que sumarlos es la cuenta. Los cuadritos con borde son lo que se espera si sigues al mismo ritmo.</Text>
          <Image src="asset:dashboard-light.png" alt="Panel de Casa Maruja en modo claro: este mes llevas B/. 234.00 en 52 envíos, cada cuadrito es un envío de B/. 4.50, proyección del mes y lista de los envíos de hoy" ratio="1440/900" />
          <Image src="asset:dashboard-dark.png" alt="El mismo panel en modo oscuro azul noche" ratio="1440/900" />
          <BulletList
            items={[
              "Sin tarjetas de métricas en fila ni íconos en círculos: un titular, un gráfico y una lista.",
              "El estado de cada envío es una palabra con color (En camino, Entregado), no una píldora.",
              "El monto de cada fila es B/. 4.50. La repetición es el mensaje.",
              "La proyección está escrita en una frase, con el cálculo a la vista.",
              "Nada de cifras de mercado ni promedios inventados: son datos de ejemplo de una pastelería ficticia, Casa Maruja.",
            ]}
          />
        </Section>
        <Section heading="Seguimiento para quien espera">
          <Image src="asset:tracking-board.png" alt="Pantalla de seguimiento de Yvo en tres momentos: en camino, ya casi en modo oscuro azul noche y entregado" ratio="1600/860" />
          <Grid columns={2}>
            <Video src="asset:tracking-demo.mp4" poster="asset:tracking-poster.png" alt="La pantalla de seguimiento en movimiento: el personaje D avanza por la ruta mirando hacia su rumbo, pulsa, llega y se vuelve jade con los ojos contentos" ratio="1/2" width={300} />
            <BulletList
              items={[
                "El repartidor en el mapa es el D: la punta apunta al rumbo y los ojos miran hacia allá.",
                "El mapa va de blush a rosa suave, con el agua en jade claro, para que la ruta magenta sea lo único vivo. En oscuro, azul noche.",
                "El origen es naranja y el destino berenjena; el repartidor, magenta.",
                "El titular dice qué pasa; los minutos van en DM Mono.",
                "Una línea de tiempo en texto con tres horas: recogido, salió, llega.",
                "Debajo, la persona (Marisol), un enlace para escribirle y un botón de 12 px de radio.",
              ]}
            />
          </Grid>
        </Section>
        <Section heading="Componentes">
          <Image src="asset:components.png" alt="Botones, estados como palabras con color, campos, tarjeta de envío con B/. 4.50, notificación, estado vacío con el personaje dormido y app del repartidor en modo claro y azul noche" ratio="1752/1245" />
          <Table
            columns={["Componente", "shadcn/ui", "HeroUI", "Ajuste de marca"]}
            rows={[
              ["Botón", "Button", "Button", "Rectángulo de 12 px de radio, texto 600, color primary. Sin píldoras"],
              ["Estado del envío", "texto con clase", "texto con clase", "Una palabra con color, sin contenedor. No uses Badge ni Chip"],
              ["Campo", "Input", "Input", "Borde #B07A95 (claro) o #6B7DA3 (oscuro), radio 12 px, error con ícono y texto"],
              ["Tarjeta", "Card", "Card", "Radio 16 px, sombra con tinte magenta en claro, sin sombra en oscuro"],
              ["Aviso", "Sonner", "addToast", "Entra desde abajo en 320 ms"],
              ["Disponible", "Switch", "Switch", "Jade cuando está activo"],
            ]}
          />
        </Section>
      </Section>

      <Section heading="Tokens para React" id="tokens">
        <Text>Los colores semánticos siguen los nombres de shadcn/ui, así que los componentes salen ya con la marca. Funciona con Tailwind v4; el modo oscuro es la clase dark. Cambió el modo oscuro entero y el radio base, que bajó de 16 a 12 px.</Text>
        <Section heading="yvo-tokens.css">
          <CodeBlock language="css" maxHeight={460}>{"/* ===== Yvo · tokens de marca v1 · \"Magenta tropical\" =====\n   Compatible con shadcn/ui (Tailwind v4: valores de color completos).\n   Dark mode: clase .dark en <html>. */\n:root {\n  /* — Escalas de marca — */\n  --yvo-magenta-50:  #FDEAF2;\n  --yvo-magenta-100: #FAD6E5;\n  --yvo-magenta-200: #F6ADCC;\n  --yvo-magenta-300: #F183B2;\n  --yvo-magenta-400: #FF5C9E;  /* acción en dark mode */\n  --yvo-magenta-500: #E8317F;  /* ★ color de marca */\n  --yvo-magenta-600: #CC2C73;  /* botones y enlaces en light (texto blanco 5.0:1) */\n  --yvo-magenta-700: #AF2867;  /* hover / texto sobre tintes */\n  --yvo-magenta-800: #92235B;  /* pressed */\n  --yvo-orange-100:  #FFEBD8;\n  --yvo-orange-500:  #FF9A3D;  /* solo secciones y destacados */\n  --yvo-orange-700:  #B55700;  /* texto naranja sobre claro (4.5:1) */\n  --yvo-jade-100:    #DCF4F2;\n  --yvo-jade-500:    #14B8A6;  /* entregado / éxito */\n  --yvo-jade-700:    #0E7E72;  /* texto jade sobre claro */\n  --yvo-jade-800:    #0A6A60;  /* texto jade sobre jade-100 */\n  --yvo-blush:       #FFF4F7;\n  --yvo-aubergine:   #2A1230;  /* solo texto sobre fondos claros y tinta del logo */\n  --yvo-night:       #0B1224;  /* fondo del modo oscuro */\n  --yvo-red-600:     #B3261E;  /* error: rojo con más naranja que el magenta */\n  --yvo-red-100:     #FDE8E6;\n\n  /* — Semánticos (modo claro) — */\n  --background: #FFF4F7;\n  --foreground: #2A1230;\n  --card: #FFFFFF;\n  --card-foreground: #2A1230;\n  --popover: #FFFFFF;\n  --popover-foreground: #2A1230;\n  --primary: #CC2C73;\n  --primary-foreground: #FFFFFF;\n  --secondary: #FDEAF2;\n  --secondary-foreground: #AF2867;\n  --muted: #FDEAF2;\n  --muted-foreground: #756176;\n  --accent: #FFEBD8;\n  --accent-foreground: #2A1230;\n  --destructive: #B3261E;\n  --border: #FBD1E1;\n  --input: #B07A95;  /* borde de campo: 3.5:1 sobre blanco (WCAG 1.4.11) */\n  --ring: #E8317F;\n  --success: #14B8A6;\n  --success-foreground: #2A1230;\n  --success-soft: #DCF4F2;\n  --success-text: #0A6A60;\n  --brand: #E8317F;           /* logo, punto del repartidor, ilustración */\n  --highlight: #FF9A3D;       /* naranja: secciones y destacados */\n\n  /* — Forma y sombra — */\n  --radius: .75rem;           /* 12 px: botones y campos. Tarjetas 16 px. Nada de píldoras para estados */\n  --shadow-card: 0 1px 2px rgba(42,18,48,.06), 0 12px 32px -12px rgba(204,44,115,.22);\n  --shadow-pop:  0 18px 40px -14px rgba(42,18,48,.35);\n\n  /* — Tipografía — */\n  --font-display: \"Bricolage Grotesque\", ui-sans-serif, system-ui, sans-serif;\n  --font-sans: \"Figtree\", ui-sans-serif, system-ui, sans-serif;\n  --font-mono: \"DM Mono\", ui-monospace, SFMono-Regular, monospace;\n\n  /* — Movimiento — */\n  --ease-out-soft: cubic-bezier(.22, 1, .36, 1);\n  --ease-in-out:   cubic-bezier(.77, 0, .175, 1);\n  --ease-pop:      cubic-bezier(.32, 0, .35, 1.28);\n  --dur-instant: 120ms;\n  --dur-quick:   200ms;\n  --dur-base:    320ms;\n  --dur-slow:    560ms;\n  --dur-pulse:   2400ms;\n  --dur-look:    6000ms;\n}\n\n.dark {\n  /* v2: azul noche en lugar de berenjena. Magenta, naranja y jade siguen igual. */\n  --background: #0B1224;\n  --foreground: #FFF4F7;\n  --card: #121B31;\n  --card-foreground: #FFF4F7;\n  --popover: #19243F;\n  --popover-foreground: #FFF4F7;\n  --primary: #FF5C9E;\n  --primary-foreground: #0B1224;\n  --secondary: #1E2B4A;\n  --secondary-foreground: #FFF4F7;\n  --muted: #121B31;\n  --muted-foreground: #A4B0C8;\n  --accent: #FF9A3D;\n  --accent-foreground: #0B1224;\n  --destructive: #FF9B91;\n  --border: #26334F;\n  --input: #6B7DA3;\n  --ring: #FF5C9E;\n  --success: #14B8A6;\n  --success-foreground: #0B1224;\n  --success-soft: rgba(20,184,166,.16);\n  --success-text: #5FD8CB;\n  --brand: #FF5C9E;\n  --highlight: #FF9A3D;\n  --shadow-card: 0 1px 2px rgba(0,0,0,.4), 0 14px 32px -14px rgba(0,0,0,.7);\n}\n\n@media (prefers-reduced-motion: reduce) {\n  :root { --dur-pulse: 0ms; --dur-look: 0ms; --dur-base: 1ms; --dur-slow: 1ms; }\n}\n"}</CodeBlock>
        </Section>
        <Section heading="index.css (Tailwind v4 y shadcn/ui)">
          <CodeBlock language="css" maxHeight={420}>{"/* index.css — Tailwind v4 + shadcn/ui */\n@import \"tailwindcss\";\n@import \"./yvo-tokens.css\";\n@custom-variant dark (&:is(.dark *));\n\n@theme inline {\n  --color-background: var(--background);   --color-foreground: var(--foreground);\n  --color-card: var(--card);               --color-card-foreground: var(--card-foreground);\n  --color-popover: var(--popover);         --color-popover-foreground: var(--popover-foreground);\n  --color-primary: var(--primary);         --color-primary-foreground: var(--primary-foreground);\n  --color-secondary: var(--secondary);     --color-secondary-foreground: var(--secondary-foreground);\n  --color-muted: var(--muted);             --color-muted-foreground: var(--muted-foreground);\n  --color-accent: var(--accent);           --color-accent-foreground: var(--accent-foreground);\n  --color-destructive: var(--destructive); --color-border: var(--border);\n  --color-input: var(--input);             --color-ring: var(--ring);\n  --color-success: var(--success);         --color-brand: var(--brand);   --color-highlight: var(--highlight);\n  --radius-lg: var(--radius);  --radius-xl: calc(var(--radius) + 4px);  /* tarjetas = 16 px */\n  --font-display: var(--font-display);  --font-sans: var(--font-sans);  --font-mono: var(--font-mono);\n  --ease-out-soft: cubic-bezier(.22, 1, .36, 1);\n  --animate-yvo-pulse: yvo-pulse var(--dur-pulse) var(--ease-out-soft) infinite;\n  --animate-yvo-rise: yvo-rise var(--dur-base) var(--ease-out-soft) both;\n}\n@keyframes yvo-pulse { 0% { transform: scale(.55); opacity: .55 } 80%, 100% { transform: scale(1.15); opacity: 0 } }\n@keyframes yvo-rise  { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }"}</CodeBlock>
        </Section>
        <Section heading="tailwind.config.ts (HeroUI)">
          <CodeBlock language="typescript" maxHeight={420}>{"// tailwind.config.ts — HeroUI\nimport { heroui } from \"@heroui/react\";\nexport default {\n  content: [\"./index.html\", \"./src/**/*.{ts,tsx}\", \"./node_modules/@heroui/theme/dist/**/*.js\"],\n  darkMode: \"class\",\n  plugins: [heroui({\n    layout: { radius: { small: \"8px\", medium: \"12px\", large: \"16px\" }, fontSize: { medium: \"1rem\" } },\n    themes: {\n      light: { colors: {\n        background: \"#FFF4F7\", foreground: \"#2A1230\",\n        content1: \"#FFFFFF\", divider: \"#FBD1E1\",\n        primary:   { DEFAULT: \"#CC2C73\", foreground: \"#FFFFFF\" },\n        secondary: { DEFAULT: \"#FF9A3D\", foreground: \"#2A1230\" },\n        success:   { DEFAULT: \"#14B8A6\", foreground: \"#2A1230\" },\n        danger:    { DEFAULT: \"#B3261E\", foreground: \"#FFFFFF\" },\n        focus: \"#E8317F\",\n      }},\n      dark: { colors: {\n        background: \"#0B1224\", foreground: \"#FFF4F7\",\n        content1: \"#121B31\", divider: \"#26334F\",\n        primary:   { DEFAULT: \"#FF5C9E\", foreground: \"#0B1224\" },\n        secondary: { DEFAULT: \"#FF9A3D\", foreground: \"#0B1224\" },\n        success:   { DEFAULT: \"#14B8A6\", foreground: \"#0B1224\" },\n        danger:    { DEFAULT: \"#FF9B91\", foreground: \"#0B1224\" },\n        focus: \"#FF5C9E\",\n      }},\n    },\n  })],\n};"}</CodeBlock>
        </Section>
      </Section>

      <Section heading="Archivos y siguientes pasos" id="archivos">
        <Properties
          items={[
            { label: "Logos D", value: "/workspace/yvo-branding/logo/yvo-d-*" },
            { label: "Avatar (React y SVG)", value: "/workspace/yvo-branding/avatar/" },
            { label: "Tokens", value: "/workspace/yvo-branding/tokens/" },
            { label: "Panel y seguimiento", value: "/workspace/yvo-branding/ui/ (HTML y PNG)" },
            { label: "Tableros", value: "/workspace/yvo-branding/boards/" },
            { label: "Clips", value: "/workspace/yvo-branding/motion/" },
          ]}
        />
        <NumberedList
          items={[
            "Branding cerrado con el D. Los matices que quieras ajustar los vamos viendo con la app delante.",
            "Rediseñar el panel del negocio, que quedó genérico: lo siguiente en la lista.",
            "Revisa dominio y marca antes de gastar en material impreso.",
            "Después del diseño, investigo con calma a los negocios que quieren costos que no cambien y ajusto el texto con lo que encuentre.",
            "Para la presentación del miércoles, sirven el panel, el tablero de seguimiento y el clip del seguimiento.",
          ]}
        />
      </Section>

      <Footnote>Hecho por Grok Bot el 14 de diciembre de 2026, con lo que leí en OpenBot y Grok Bot. Los nombres, horas y montos de las pantallas y los textos son ficticios.</Footnote>
    </Page>
  );
}
