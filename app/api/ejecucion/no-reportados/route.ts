// HU-07.3 · La ruta que el disparador programado llama cada 5 minutos.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
// recurrente» (HU-07.CA-1, CA-15, RNF-3, D-51) y «Protección de la ejecución
// recurrente» (punto E-6).
// Pruebas: tests/unit/ruta-ejecucion.test.ts.
//
// ============================================================
// LA RUTA HACE CUATRO COSAS, EN ESTE ORDEN, Y NINGUNA MÁS
// ============================================================
//   1. Comprueba la credencial del sistema. Sin ella no se lee nada.
//   2. Toma el instante de la llamada, UNA sola vez.
//   3. Llama al recorrido con ese instante.
//   4. Devuelve los conteos.
//
// POR QUÉ LA CREDENCIAL SE COMPRUEBA ANTES DE LEER LA CONFIGURACIÓN DE LA BASE
// —y no al revés—: así una llamada sin credencial no distingue, por el error
// que recibe, un servidor bien configurado de uno mal configurado. Las dos
// responden lo mismo.
// ⚠️ Pero el secreto ESPERADO sí hay que leerlo antes de comparar, y ahí está
// el único sitio donde el orden importa de verdad: si la variable falta,
// `leerConfiguracionDelSistema` se detiene, y la respuesta tiene que seguir
// siendo 401 y no 500. Un 500 ahí le diría a quien llama sin credencial que el
// servidor está a medias, que es información que no le toca. Por eso la
// lectura va dentro del mismo `try` que la comparación y su fallo se trata
// como «no autorizada».
//
// POR QUÉ SOLO POST
// La llamada CAMBIA el estado del sistema: crea no reportados. Una ruta que
// escribiera respondiendo a GET se dispararía con un enlace, un prefetch del
// navegador o un rastreador. Next.js responde 405 por sí solo a los métodos
// que este fichero no exporta, así que no hay que escribir nada para eso.
//
// POR QUÉ NO SE GUARDA EN CACHÉ
// `dynamic = "force-dynamic"` porque el resultado depende del instante y del
// estado de la base, y una respuesta servida de caché sería una ejecución que
// no ocurrió informando de que ocurrió.
//
// ============================================================
// QUÉ RESPONDE, EN TODO SU DOMINIO
// ============================================================
//   · 401 sin cuerpo útil: la llamada no trae el secreto, trae uno
//     incorrecto, o el servidor no tiene secreto configurado. Los tres casos
//     responden IGUAL a propósito: quien llama sin credencial no tiene por qué
//     poder distinguirlos. Lo decide `credencialValida`, que además no deja que
//     el tiempo de la comparación filtre cuántos caracteres coinciden.
//   · 200 con los conteos por organización: la ejecución corrió. Que una
//     organización haya fallado NO cambia el código: el requisito dice que las
//     demás se procesan igual y que la respuesta nombra a la que falló, así
//     que el fallo de una es parte de una ejecución correcta, no un error de
//     la llamada.
//   · 500 con un mensaje fijo: se detuvo la llamada entera —no se pudo leer el
//     instante, o no se pudo leer la lista de organizaciones—. El mensaje del
//     motor NO viaja: queda en el registro del servidor.
//
// ⚠️ NINGUNA RESPUESTA LLEVA DATOS DE PERSONAS (punto E-6). Eso lo garantiza
// la forma de `ResultadoDeLaEjecucion`, que solo tiene identificadores de
// organización, conteos y tiempos. Esta ruta no añade ningún campo.
// ⚠️ ESTE FICHERO SOLO PUEDE EXPORTAR LO QUE EL CONTRATO DE RUTA DE NEXT.JS
// NOMBRA: los métodos HTTP y un puñado de opciones como `dynamic`. Cualquier
// otra exportación hace fallar la compilación —«is not a valid Route export
// field»—, así que la cabecera del secreto vive en lib/no-reportado/ejecucion,
// con las demás reglas de la credencial. Estaba aquí, las pruebas pasaban y
// `pnpm build` falló: medido el 01/12/2026.
import { NextResponse } from "next/server";
import { CABECERA_DE_LA_CREDENCIAL, credencialValida } from "@/lib/no-reportado/ejecucion";
import { leerConfiguracionDelSistema } from "@/lib/no-reportado/entorno-del-sistema";
import { crearClienteDelSistema } from "@/lib/no-reportado/cliente-del-sistema";
import { ejecutar } from "@/lib/no-reportado/orquestacion";
import { canalDelEntorno } from "@/lib/no-reportado/canal-smtp";

export const dynamic = "force-dynamic";

/** El mismo cuerpo para los tres casos de rechazo. No dice cuál de los tres fue. */
const NO_AUTORIZADA = { error: "No autorizada." } as const;

export async function POST(peticion: Request): Promise<NextResponse> {
  // --- 1. La credencial. Leer el secreto esperado y comparar, en el mismo
  // `try`: si la variable falta, se responde 401 igual, no 500.
  let configuracion;
  try {
    configuracion = leerConfiguracionDelSistema(process.env);
    if (!credencialValida(peticion.headers.get(CABECERA_DE_LA_CREDENCIAL),
                          configuracion.secretoDeLaEjecucion)) {
      return NextResponse.json(NO_AUTORIZADA, { status: 401 });
    }
  } catch (error) {
    // El servidor está mal configurado. Se registra para nosotros y se
    // responde como a cualquier llamada sin credencial.
    console.error("La ejecución recurrente no pudo leer su configuración.", error);
    return NextResponse.json(NO_AUTORIZADA, { status: 401 });
  }

  // --- 2. El instante, UNA sola vez, y de aquí no se vuelve a mirar el reloj.
  const ahora = new Date();

  // --- 3 y 4. El recorrido y sus conteos.
  try {
    const resultado = await ejecutar(crearClienteDelSistema(configuracion), ahora, {
      canal: canalDelEntorno(process.env),
    });
    return NextResponse.json(resultado, { status: 200 });
  } catch (error) {
    // Radio: la llamada entera. Solo llega aquí lo que el recorrido declara
    // que la detiene: el instante ilegible y la lectura de organizaciones.
    console.error("La ejecución recurrente se detuvo.", error);
    return NextResponse.json(
      { error: "La ejecución no se pudo completar. Está registrado en el servidor." },
      { status: 500 },
    );
  }
}
