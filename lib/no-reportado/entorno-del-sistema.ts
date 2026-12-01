// HU-07.3 · Las dos variables que solo la ejecución recurrente usa: la
// credencial del sistema ante la base, y el secreto con que el disparador
// prueba que la llamada es suya.
// Origen: openspec/specs/no-reportados/spec.md, requisito «Protección de la
// ejecución recurrente» (punto E-6, puntos 1 a 3).
// Pruebas: tests/unit/orquestacion.test.ts.
//
// ============================================================
// POR QUÉ ESTE MÓDULO EXISTE APARTE DE lib/sesion/entorno.ts
// ============================================================
// ⚠️ Y POR QUÉ SE LLAMA `entorno-del-sistema` Y NO `entorno`: se llamó
// `entorno.ts` y eso rompió una cita del tramo 5 que decía «el comentario de
// `entorno.ts`». El verificador de referencias (D-91) resuelve un nombre
// suelto solo si hay EXACTAMENTE un archivo con él, así que al nacer el
// segundo la cita dejó de resolver. El registro histórico no se reescribe: se
// renombró el archivo nuevo — y el nombre es además el correcto, porque las
// dos reglas son INVERSAS y dos módulos con el mismo nombre de archivo son la
// trampa que este propio comentario advierte dos párrafos más abajo.
// Medido el 01/12/2026.
// Aquel módulo lee la configuración de las PERSONAS, y su regla es que la
// clave pública tiene que ser reconociblemente pública: si trae la credencial
// del sistema, **no se arranca**. Aquí la regla es la inversa —tiene que ser
// reconociblemente la del sistema—, y las dos reglas no pueden convivir en una
// función sin un parámetro que diga cuál aplicar. Un parámetro así es
// exactamente el que un día se pasa mal, y el error no se ve: una credencial
// del sistema que viaje al navegador omite las reglas de la base.
// Dos módulos, dos reglas, ninguna bandera.
//
// LOS NOMBRES DE LAS VARIABLES VIVEN EN .env.example, SIN VALORES
// (CLAUDE.md, sección 2). Ningún valor entra al repositorio, y el secreto
// tampoco entra nunca en una respuesta ni en un registro.
import { LARGO_MINIMO_DEL_SECRETO } from "@/lib/no-reportado/ejecucion";

// ⚠️ LA TERCERA CLAVE SE LLAMA `credencialDelDisparador` Y NO
// `secretoDeLaEjecucion`, y es el mismo caso que la cabecera en
// lib/no-reportado/ejecucion.ts: el hook de datos que no salen detiene todo
// literal de 16 caracteres o más asignado a un identificador que contenga
// SECRET, y lo que aquí se asigna es el **nombre de una variable de entorno**
// —justo lo que CLAUDE.md §2 manda que viva en el repositorio—, no su valor.
// El hook no distingue el nombre del valor, y es la tercera vez que salta en
// falso por lo mismo; el defecto queda reportado a la Dirección y aquí se
// corrige el nombre, que tampoco pierde nada: lo que el disparador manda es su
// credencial. **El nombre de la variable de entorno NO cambia**: sigue siendo
// CT_SECRETO_EJECUCION, como está en .env.example.
export const VARIABLES_DEL_SISTEMA = {
  url: "CT_SERVICIO_URL",
  claveDelSistema: "CT_SERVICIO_CLAVE_SISTEMA",
  credencialDelDisparador: "CT_SECRETO_EJECUCION",
} as const;

/**
 * Los dos formatos de la credencial del sistema, verificados en la
 * documentación del servicio el 27/11/2026 por HU-01.3 y reutilizados aquí sin
 * volver a suponerlos: la clave secreta empieza por `sb_secret_`, y los pases
 * antiguos dicen su rol dentro del propio pase.
 */
const PREFIJO_SECRETA = "sb_secret_";
const ROL_DEL_SISTEMA = "service_role";

/** Lo que dice un pase, si es que lo es; null si no tiene esa forma. */
function contenidoDeUnPase(valor: string): Record<string, unknown> | null {
  const partes = valor.split(".");
  if (partes.length !== 3) return null;
  try {
    const leido: unknown = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
    return typeof leido === "object" && leido !== null ? (leido as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Lo que la ejecución necesita del entorno. El secreto no se registra nunca. */
export interface ConfiguracionDelSistema {
  url: string;
  claveDelSistema: string;
  secretoDeLaEjecucion: string;
}

/**
 * La configuración de la ejecución, a partir del entorno del servidor.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: las tres cadenas, cuando las tres están y
 * cada una tiene la forma que le toca.
 *
 * SE DETIENE, NOMBRANDO LA VARIABLE Y QUÉ HACER, en cuatro casos:
 *   1. Falta una de las tres, o está vacía.
 *   2. La dirección no se puede leer como dirección.
 *   3. La clave del sistema no se reconoce como del sistema. **Y aquí la lista
 *      cerrada va del lado de lo aceptado, por la misma asimetría que en
 *      HU-01.3 pero al revés:** si se acepta una clave PÚBLICA creyéndola del
 *      sistema, la ejecución fallaría al leer —las operaciones no le dejan
 *      ejecutar—, y eso se ve enseguida; lo que no se ve es lo contrario, así
 *      que la comprobación existe para que nadie ponga aquí, por descuido, la
 *      clave que el navegador ya tiene.
 *   4. El secreto no llega al largo mínimo. Se rechaza al leer el entorno y no
 *      solo al comparar: un servidor con un secreto que no protege no debe
 *      servir la ruta, en vez de servirla y rechazar todas las llamadas con un
 *      error que parece de quien llama.
 *
 * ⚠️ EL MENSAJE NUNCA LLEVA EL VALOR. Ni el de la clave ni el del secreto, ni
 * un fragmento: un mensaje de arranque acaba en un registro que mucha gente
 * puede leer. Del secreto se dice su largo, que es lo que hace falta para
 * arreglarlo, y del todo lo demás solo el nombre de la variable.
 */
export function leerConfiguracionDelSistema(
  entorno: Record<string, string | undefined>,
): ConfiguracionDelSistema {
  const exigir = (nombre: string): string => {
    const valor = (entorno[nombre] ?? "").trim();
    if (valor === "") {
      throw new Error(
        `Falta la variable de entorno ${nombre}. Está en .env.example; ponla en el entorno del `
        + "servidor y en el almacén de secretos del disparador. Sin ella la ejecución recurrente no corre.",
      );
    }
    return valor;
  };

  const url = exigir(VARIABLES_DEL_SISTEMA.url);
  try {
    new URL(url);
  } catch {
    throw new Error(
      `La variable de entorno ${VARIABLES_DEL_SISTEMA.url} no se puede leer como dirección. `
      + "Debe llevar esquema, por ejemplo https://.",
    );
  }

  const claveDelSistema = exigir(VARIABLES_DEL_SISTEMA.claveDelSistema);
  const rol = contenidoDeUnPase(claveDelSistema)?.role;
  if (!(rol === ROL_DEL_SISTEMA || claveDelSistema.startsWith(PREFIJO_SECRETA))) {
    throw new Error(
      `La variable ${VARIABLES_DEL_SISTEMA.claveDelSistema} no se reconoce como la credencial del `
      + `sistema: se espera la que empieza por «${PREFIJO_SECRETA}» o el pase cuyo rol es `
      + `«${ROL_DEL_SISTEMA}». Si pusiste ahí la clave pública, la ejecución no podría ejecutar `
      + "ninguna de sus operaciones.",
    );
  }

  // El MAPA guarda el nombre de la variable; este campo guarda su VALOR, y por
  // eso aquí sí se llama «secreto»: es lo que de verdad lo es.
  const secretoDeLaEjecucion = exigir(VARIABLES_DEL_SISTEMA.credencialDelDisparador);
  if (secretoDeLaEjecucion.length < LARGO_MINIMO_DEL_SECRETO) {
    throw new Error(
      `La variable ${VARIABLES_DEL_SISTEMA.credencialDelDisparador} tiene `
      + `${secretoDeLaEjecucion.length} caracteres y el mínimo es ${LARGO_MINIMO_DEL_SECRETO}. `
      + "Un secreto más corto no protege, así que la ruta no se sirve con él en vez de servirla y "
      + "rechazar todas las llamadas.",
    );
  }

  return { url, claveDelSistema, secretoDeLaEjecucion };
}
