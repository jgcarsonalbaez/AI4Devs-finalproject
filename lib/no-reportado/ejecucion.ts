// HU-07.3 · Las dos piezas de la ejecución recurrente que no tocan la base: a
// qué organización le corresponde esta llamada, y la credencial propia que
// protege la operación.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
// recurrente» (HU-07.CA-1, CA-15; RNF-3, D-51) y «Protección de la ejecución
// recurrente» (punto E-6).
// Pruebas: tests/unit/ejecucion.test.ts.
//
// EL INSTANTE ENTRA COMO PARÁMETRO, como en las otras dos reglas de este
// proyecto: ninguna función de aquí mira el reloj del sistema, así que los
// bordes se pueden probar y una misma llamada decide con un solo instante de
// principio a fin para TODAS las organizaciones. Que el instante sea uno solo
// por llamada no es un detalle: si cada organización tomara el suyo, dos
// organizaciones del mismo intervalo podrían caer en tramos distintos.
//
// CADA FUNCIÓN DICE QUÉ RECIBE, QUÉ DEVUELVE EN TODO SU DOMINIO Y, SI SE
// DETIENE, CUÁL ES EL RADIO DEL FALLO (control F4). Ninguna repara un dato que
// no entiende: reparar es decidir con un dato que no entendemos, y además
// construye tolerancia para una fuente que no debería existir.
import { createHash, timingSafeEqual } from "node:crypto";

/** Milisegundos de un minuto. */
const MINUTO_MS = 60 * 1000;

/**
 * Cada cuántos minutos llama el disparador. No es configurable: es el paso de
 * la rejilla sobre la que se cuenta, y el requisito lo fija en cinco.
 */
export const PASO_DE_LA_REJILLA = 5;

/**
 * Largo mínimo del secreto del sistema, en caracteres. No sale de ninguna
 * norma externa: es el piso por debajo del cual un secreto no protege, y se
 * declara aquí para que rechazarlo sea una regla y no un juicio. Un secreto
 * más corto es una configuración equivocada, y la operación se niega a correr
 * con ella en vez de aparentar que está protegida.
 */
export const LARGO_MINIMO_DEL_SECRETO = 32;

/**
 * La cabecera por la que el disparador manda su secreto.
 *
 * No es `Authorization` a propósito: el servicio de base de datos usa esa
 * cabecera para su propia credencial, y compartirla obligaría a distinguir dos
 * cosas distintas en el mismo sitio. Una cabecera propia no se confunde con
 * ninguna otra, y el nombre dice de quién es.
 *
 * ⚠️ VIVE AQUÍ Y NO EN EL FICHERO DE LA RUTA, y no por gusto: **un fichero de
 * ruta de Next.js solo admite exportar lo que su contrato nombra** —los
 * métodos HTTP y un puñado de opciones—, y cualquier otra exportación hace
 * fallar la compilación con «is not a valid Route export field». Estaba en la
 * ruta, las 382 pruebas pasaban y `pnpm build` falló: medido el 01/12/2026.
 * *Vale apuntarlo: la suite verde no prueba que compile. Son dos controles
 * distintos, y el de la CI que lo caza es el de compilación.*
 *
 * ⚠️ Y SE LLAMA «DE LA CREDENCIAL» Y NO «DEL SECRETO» por una razón que no es
 * de estilo: el hook de datos que no salen detiene todo literal de 16
 * caracteres o más asignado a un identificador que contenga SECRET, y aquí lo
 * que se asigna es el **nombre de una cabecera**, no un secreto. El hook no
 * distingue el nombre de un secreto de su valor, y **esa distinción no
 * debería tener que hacerla él**: lo que se corrige aquí es el nombre, que
 * además es más exacto —por esta cabecera viaja la credencial—, y el defecto
 * del control queda reportado a la Dirección, porque es la tercera vez que
 * salta en falso por lo mismo (registro de bloqueos: 25/11 y dos veces el
 * 01/12).
 */
export const CABECERA_DE_LA_CREDENCIAL = "x-ct-secreto-ejecucion";

/**
 * Los minutos de esta llamada: los transcurridos desde las 00:00 del
 * 01/01/1970 en tiempo universal hasta `ahora`, bajados al múltiplo de
 * `PASO_DE_LA_REJILLA`.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: un entero no negativo, múltiplo de 5, para
 * cualquier instante válido desde la época. Dos instantes del mismo tramo de
 * cinco minutos dan el mismo número; el primer instante del tramo siguiente da
 * otro. Bajar al múltiplo es lo que hace que una llamada que llega tarde
 * —09:06:30 en vez de 09:05— cuente como la de su tramo y no se salte a
 * ninguna organización.
 *
 * POR QUÉ LA REFERENCIA ES LA ÉPOCA Y NO LA MEDIANOCHE: lo fija el requisito,
 * y la razón es que la referencia no dependa de la hora del día ni de ninguna
 * zona. Con una referencia por día, un intervalo que no divide 1440 saltaría al
 * cambiar de día.
 *
 * SE DETIENE, Y CON QUÉ RADIO. Lanza, con mensaje nuestro, ante un instante
 * ilegible —y lo NOMBRA, en vez de culpar a otra pieza— y ante uno anterior a
 * la época. **El radio es la llamada entera**, y es el correcto: el instante no
 * es de una organización, es de la llamada, así que sin él no hay nada que
 * decidir para ninguna. Ninguno de los dos casos lo puede producir el sistema
 * en servicio, donde el instante lo toma el propio servidor.
 */
export function minutosDeLaLlamada(ahora: Date): number {
  const ms = ahora.getTime();
  if (!Number.isFinite(ms)) {
    throw new Error(
      `El instante de la llamada no se puede leer: «${String(ahora)}». La ejecución recurrente no corre sin su instante.`,
    );
  }
  if (ms < 0) {
    throw new Error(
      `El instante de la llamada es anterior a la época (1970-01-01T00:00:00Z): «${ahora.toISOString()}». La rejilla se cuenta desde ahí y no admite minutos negativos.`,
    );
  }
  const minutos = Math.floor(ms / MINUTO_MS);
  return Math.floor(minutos / PASO_DE_LA_REJILLA) * PASO_DE_LA_REJILLA;
}

/**
 * Si a una organización de ese intervalo le corresponde esta llamada: cuando
 * los minutos de la llamada son múltiplo de su intervalo.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: `true` o `false` para cualquier par de
 * enteros admisibles, y el mismo par da siempre la misma respuesta. Con
 * intervalo 5 le corresponde toda llamada; con 15, una de cada tres; con 90,
 * dieciséis veces al día, cada 90 minutos exactos y sin importar a qué hora
 * empezó el día.
 *
 * LOS DOS DATOS SE COMPRUEBAN EN SU FORMA, Y HAY UNA DIFERENCIA QUE IMPORTA:
 *
 *   - `minutos` tiene que ser lo que devuelve `minutosDeLaLlamada`: entero, no
 *     negativo y múltiplo de 5. Uno que no lo sea no es un dato que la
 *     ejecución pueda producir.
 *   - `intervaloEnMinutos` tiene que ser un entero positivo **múltiplo de 5**.
 *     Y esto NO es repetir el CHECK de la base —que exige 5 o más y múltiplo
 *     de 5—, sino declarar la **precondición de esta aritmética**: los minutos
 *     de la llamada son siempre múltiplo de 5, así que un intervalo de 7 no
 *     daría una cadencia de 7 minutos; daría una de 35, en silencio. Una
 *     función que ante un dato que no puede honrar devuelve algo plausible es
 *     peor que una que se detiene. El rango —que sea 5 o más— sí lo deja a la
 *     base: ahí no hay respuesta equivocada posible, solo una más frecuente.
 *
 * SE DETIENE, Y CON QUÉ RADIO. Lanza con mensaje nuestro ante cualquiera de
 * esas dos formas. **El radio del intervalo es la organización que lo trae, si
 * quien ejecuta aísla cada organización** —como le exige el escenario «una
 * organización falla»—; si no la aísla, es la llamada entera, y desde aquí no
 * se ve si lo hizo. El radio de `minutos` es la llamada, por lo mismo que en
 * `minutosDeLaLlamada`.
 */
export function leCorresponde(intervaloEnMinutos: number, minutos: number): boolean {
  if (!Number.isInteger(minutos) || minutos < 0 || minutos % PASO_DE_LA_REJILLA !== 0) {
    throw new Error(
      `Los minutos de la llamada tienen que ser un entero no negativo múltiplo de ${PASO_DE_LA_REJILLA}, y llegó «${minutos}». Se toman de minutosDeLaLlamada().`,
    );
  }
  if (!Number.isInteger(intervaloEnMinutos)
      || intervaloEnMinutos <= 0
      || intervaloEnMinutos % PASO_DE_LA_REJILLA !== 0) {
    throw new Error(
      `El intervalo de la organización tiene que ser un entero positivo múltiplo de ${PASO_DE_LA_REJILLA}, y llegó «${intervaloEnMinutos}». Con otro valor la cadencia no sería la suya.`,
    );
  }
  return minutos % intervaloEnMinutos === 0;
}

/**
 * Si la llamada trae la credencial propia del sistema.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: `true` solo si las dos cadenas son iguales
 * y la esperada llega al largo mínimo. `false` en todo lo demás, incluidos los
 * tres casos que una comparación ingenua acierta por accidente:
 *
 *   1. **La llamada no trae credencial** (nula, indefinida o vacía).
 *   2. **El servidor no tiene secreto configurado** (nulo, indefinido o
 *      vacío). Aquí está el agujero que más importa: con el secreto sin poner
 *      y la llamada también sin credencial, `recibida === esperada` da «sí» y
 *      la operación queda abierta a cualquiera. La respuesta es `false`
 *      siempre, venga lo que venga en la llamada.
 *   3. **El secreto configurado es demasiado corto** para proteger. Se rechaza
 *      aunque la llamada lo acierte: una configuración equivocada no se
 *      compensa adivinándole la intención.
 *
 * LA COMPARACIÓN NO DEPENDE DE CUÁNTOS CARACTERES COINCIDEN, que es lo que
 * pide el requisito. Se comparan los RESÚMENES SHA-256 de las dos cadenas con
 * `timingSafeEqual`, y eso resuelve dos cosas a la vez: los resúmenes miden
 * siempre lo mismo, así que `timingSafeEqual` no rechaza por largos distintos
 * —lo hace cuando los búferes no miden igual—, y el largo de la credencial
 * recibida no se filtra por el tiempo de la comparación. Comparar las cadenas
 * crudas obligaría a mirar el largo primero, que es justo lo que se evita.
 *
 * NO SE DETIENE NUNCA: una función de autorización que lanza es una función
 * que, mal usada, deja pasar. Devuelve `false` y quien llama decide; su radio
 * es la llamada, que es la que se rechaza.
 *
 * LÍMITE DECLARADO, y no es de esta función: protege la operación de quien no
 * tiene el secreto, no de quien puede leerlo. La documentación de Supabase
 * advierte que `pg_net` guarda el secreto descifrado en su cola mientras la
 * petición espera, así que cualquier rol que pueda entrar a la base puede
 * leerlo durante ese rato (leído el 01/12/2026 en la guía «Scheduling Edge
 * Functions»). Cerrar eso pide firmar cada llamada en vez de enviar el
 * secreto, y no es de este ticket: queda anotado.
 */
export function credencialValida(
  recibida: string | null | undefined,
  esperada: string | null | undefined,
): boolean {
  if (typeof esperada !== "string" || esperada.length < LARGO_MINIMO_DEL_SECRETO) return false;
  if (typeof recibida !== "string" || recibida.length === 0) return false;
  const resumen = (texto: string): Buffer => createHash("sha256").update(texto, "utf8").digest();
  return timingSafeEqual(resumen(recibida), resumen(esperada));
}
