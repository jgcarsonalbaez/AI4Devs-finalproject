// D-125 · La sección de `lib/datos/separacion.ts` por la que leen la ejecución
// recurrente (HU-07.3) y por la que se llama a la operación de registro
// (HU-06.3).
// Origen: openspec/specs/acceso/spec.md, requisito «Separación por organización
// en el código»; openspec/specs/no-reportados/spec.md, requisito «Ejecución
// recurrente»; D-124 y D-125.
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// POR QUÉ ESTO VIVE EN ESE MÓDULO Y NO EN UNO PROPIO (D-125)
// La ejecución recurrente lee con la credencial del sistema, que **no pasa por
// las reglas de la base**. Para ella el filtro del código es la ÚNICA capa que
// separa las organizaciones. Una lectura así, escondida en un módulo de
// ejecución, sería la única consulta del producto sin vigilancia estructural:
// la prueba P5 de `separacion.test.ts` pone en rojo cualquier `.from(` o
// `.rpc(` fuera de ese módulo, y es la que hace de esto un control y no una
// costumbre. Que estas funciones vivan ahí es lo que las deja vigiladas.
//
// ROJO PRIMERO, Y MEDIDO 1 A 1 (01/12/2026). La suite se escribió antes de las
// funciones: 14 de 14 en rojo. Con ellas, los 14 pasaron, así que se rompieron
// los siete controles de la sección, uno por uno, declarando antes qué casos
// debían caer. **Los siete cayeron exactamente donde se declaró:**
//
//   M1 quitar el filtro de organización ................... P1
//   M2 no comprobar la organización ....................... N1
//   M3 no comprobar la tabla .............................. N2
//   M4 tratar cualquier error como CT001 .................. N4 N5
//   M5 no comprobar la forma de la respuesta .............. N6
//   M6 no comprobar el instante ........................... N8
//   M7 no comprobar los minutos ........................... N7
//
// M4 es el que más vale: tratar cualquier error como CT001 haría que un fallo
// de privilegio se respondiera «vuelve a pedirlo», que es una confirmación
// falsa con otro nombre. Cae en dos casos, y el segundo es el que comprueba
// que el mensaje del motor no llega a quien pregunta.
//
// LO QUE ESTA SUITE NO PRUEBA. Que la base de verdad devuelva solo las filas
// de la organización pedida: aquí el cliente es falso y lo que se prueba es
// que el código ponga el filtro. Con la base real y dos organizaciones lo
// prueba `tests/integration/separacion.test.ts` (HU-03.3) — y para la
// credencial del sistema esa prueba NO sustituye a esta, porque la base no
// corta a esa credencial: si el filtro del código faltara, la base no lo
// taparía, lo dejaría pasar.
import { describe, expect, it } from "vitest";

import {
  TABLAS_DEL_SISTEMA,
  consultarComoSistema,
  listarOrganizacionesComoSistema,
  registrarAviso,
} from "@/lib/datos/separacion";

const ORG_A = "11111111-1111-4111-8111-111111111111";

type Resultado = { data: unknown; error: { message: string; code?: string } | null };

/** Cliente falso que anota la tabla y los filtros, como el de la otra suite. */
function clienteFalso(resultado: Resultado = { data: null, error: null }) {
  const anotado = { tabla: "", columnas: "", filtros: [] as [string, string][] };
  const consulta = {
    eq(columna: string, valor: string) {
      anotado.filtros.push([columna, valor]);
      return consulta;
    },
    async maybeSingle() {
      return resultado;
    },
  };
  const cliente = {
    from(tabla: string) {
      anotado.tabla = tabla;
      return {
        select(columnas = "*") {
          anotado.columnas = columnas;
          return consulta;
        },
      };
    },
  };
  return { cliente, anotado };
}

/** Cliente falso de operaciones: anota el nombre y los argumentos del `rpc`. */
function operacionesFalsas(resultado: Resultado) {
  const anotado = { nombre: "", argumentos: {} as Record<string, unknown> };
  return {
    anotado,
    cliente: {
      async rpc(nombre: string, argumentos: Record<string, unknown>) {
        anotado.nombre = nombre;
        anotado.argumentos = argumentos;
        return resultado;
      },
    },
  };
}

describe("consultarComoSistema: la organización es parámetro obligatorio", () => {
  it("P1 filtra por la organización que se le da, no por ninguna otra", () => {
    const { cliente, anotado } = clienteFalso();
    consultarComoSistema(cliente, ORG_A, "asignacion");
    expect(anotado.tabla).toBe("asignacion");
    expect(anotado.filtros).toEqual([["organizacion_id", ORG_A]]);
  });

  it("N1 sin una organización válida no arma ninguna consulta", () => {
    const { cliente } = clienteFalso();
    expect(() => consultarComoSistema(cliente, "", "asignacion")).toThrow(/organizaci/i);
    expect(() => consultarComoSistema(cliente, "no-es-un-identificador", "asignacion"))
      .toThrow(/organizaci/i);
  });

  it("N2 una tabla fuera de la lista no se consulta", () => {
    const { cliente } = clienteFalso();
    // @ts-expect-error se prueba a propósito lo que el tipo ya prohíbe
    expect(() => consultarComoSistema(cliente, ORG_A, "auth.users")).toThrow(/lista/i);
  });

  it("P2 la lista trae las seis tablas que la ejecución recurrente necesita", () => {
    expect([...TABLAS_DEL_SISTEMA].sort()).toEqual(
      ["asignacion", "aviso_inicio", "cliente", "no_reportado", "organizacion", "parametro"],
    );
  });
});

describe("listarOrganizacionesComoSistema: la única lectura sin filtro, y se dice", () => {
  it("P3 lee la tabla de organizaciones sin filtro de organización", () => {
    const { cliente, anotado } = clienteFalso();
    listarOrganizacionesComoSistema(cliente, "id, zona_horaria");
    expect(anotado.tabla).toBe("organizacion");
    expect(anotado.columnas).toBe("id, zona_horaria");
    expect(anotado.filtros).toEqual([]);
  });

  it("N3 y ninguna otra tabla se puede leer por esta puerta", () => {
    // La función no recibe la tabla: está fijada. Si alguien la hiciera
    // parametrizable, este caso dejaría de tener sentido y habría que
    // volver a decidirlo. Lo que se comprueba es que la puerta sin filtro
    // sirva para UNA tabla y no para cualquiera.
    expect(listarOrganizacionesComoSistema.length).toBeLessThanOrEqual(2);
  });
});

describe("registrarAviso: la única llamada a la operación de registro", () => {
  const peticion = {
    asignacionId: "33333333-3333-4333-8333-333333333333",
    dia: "2026-12-01",
    recibidoEn: new Date("2026-12-01T13:30:00.000Z"),
    minutosRetraso: null,
  };

  it("P4 pasa los cuatro argumentos con los nombres de la operación y devuelve el aviso", async () => {
    const { cliente, anotado } = operacionesFalsas({
      data: [{
        aviso_id: "55555555-5555-4555-8555-555555555555",
        aviso_fecha: "2026-12-01",
        aviso_recibido_en: "2026-12-01T13:30:00+00:00",
        aviso_minutos_retraso: null,
        ya_existia: false,
      }],
      error: null,
    });
    const r = await registrarAviso(cliente, peticion);
    expect(anotado.nombre).toBe("registrar_aviso_inicio");
    expect(anotado.argumentos).toEqual({
      asignacion: peticion.asignacionId,
      dia: "2026-12-01",
      recibido: "2026-12-01T13:30:00.000Z",
      retraso: null,
    });
    expect(r).toEqual({
      estado: "registrado",
      aviso: {
        id: "55555555-5555-4555-8555-555555555555",
        fecha: "2026-12-01",
        recibidoEn: "2026-12-01T13:30:00+00:00",
        minutosRetraso: null,
        yaExistia: false,
      },
    });
  });

  it("P5 un aviso que ya existía llega con ya_existia verdadero", async () => {
    const { cliente } = operacionesFalsas({
      data: [{
        aviso_id: "55555555-5555-4555-8555-555555555555",
        aviso_fecha: "2026-12-01",
        aviso_recibido_en: "2026-12-01T13:00:00+00:00",
        aviso_minutos_retraso: 7,
        ya_existia: true,
      }],
      error: null,
    });
    const r = await registrarAviso(cliente, peticion);
    expect(r).toMatchObject({ estado: "registrado", aviso: { yaExistia: true, minutosRetraso: 7 } });
  });

  it("P6 el rechazo CT001 se traduce a «volver a pedir», no a un fallo", async () => {
    const { cliente } = operacionesFalsas({
      data: null,
      error: { message: "El aviso llega como puntual, pero ya existe el no reportado…", code: "CT001" },
    });
    const r = await registrarAviso(cliente, peticion);
    expect(r).toMatchObject({ estado: "volver-a-pedir" });
  });

  it("N4 cualquier otro error de la base se detiene y NO se disfraza de éxito", async () => {
    const { cliente } = operacionesFalsas({
      data: null,
      error: { message: "permission denied for function registrar_aviso_inicio", code: "42501" },
    });
    await expect(registrarAviso(cliente, peticion)).rejects.toThrow(/no se pudo registrar/i);
  });

  it("N5 el mensaje del motor no llega a quien pregunta, pero queda como causa", async () => {
    const delMotor = "permission denied for function registrar_aviso_inicio";
    const { cliente } = operacionesFalsas({ data: null, error: { message: delMotor, code: "42501" } });
    try {
      await registrarAviso(cliente, peticion);
      throw new Error("tenía que haberse detenido");
    } catch (e) {
      expect((e as Error).message).not.toContain(delMotor);
      // La causa es el objeto de error de la base, no una cadena: se lee su
      // `message`. `String(objeto)` daría «[object Object]» y el caso pasaría
      // o fallaría por una razón que no es la que mide (medido el 01/12/2026).
      const causa = (e as { cause?: { message?: string } }).cause;
      expect(causa?.message).toBe(delMotor);
    }
  });

  it("N6 una respuesta sin la forma esperada se detiene: no se interpreta", async () => {
    for (const data of [null, [], [{ aviso_id: 7 }], [{ aviso_id: "x", aviso_fecha: 1 }], "texto"]) {
      const { cliente } = operacionesFalsas({ data, error: null });
      await expect(registrarAviso(cliente, peticion)).rejects.toThrow(/no se pudo leer/i);
    }
  });

  it("N7 un retraso que no es entero no se envía a la base", async () => {
    const { cliente } = operacionesFalsas({ data: null, error: null });
    await expect(registrarAviso(cliente, { ...peticion, minutosRetraso: 1.5 }))
      .rejects.toThrow(/minutos/i);
  });

  it("N8 un instante ilegible no se envía a la base", async () => {
    const { cliente } = operacionesFalsas({ data: null, error: null });
    await expect(registrarAviso(cliente, { ...peticion, recibidoEn: new Date("no es fecha") }))
      .rejects.toThrow(/instante/i);
  });
});
