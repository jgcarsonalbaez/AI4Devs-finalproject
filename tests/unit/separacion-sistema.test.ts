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
// ⚠️ D-126 CAMBIÓ EL OBJETO DE ESTA SUITE, Y LA CABECERA SE REESCRIBIÓ POR ESO
// Hasta el 01/12/2026 esta suite probaba `consultarComoSistema`,
// `listarOrganizacionesComoSistema` y la lista `TABLAS_DEL_SISTEMA`: consultas
// a TABLAS con la credencial del sistema. D-126 le quitó a esa credencial la
// lectura de tablas, así que las tres se quitaron del módulo —ya no pueden
// funcionar— y con ellas sus casos P1, N1, N2, P2, P3 y N3.
// **La medición de mutantes que esta cabecera declaraba se reescribió, no se
// heredó:** M1 (quitar el filtro de organización), M2 (no comprobar la
// organización) y M3 (no comprobar la tabla) describían código que ya no
// existe, y dejarlos escritos habría sido afirmar una medición sobre nada.
// Es el paso 2 del control G6 aplicado a una prueba: el texto viejo funda la
// confianza en lo que mide, no solo documenta.
//
// ROJO PRIMERO, Y MEDIDO 1 A 1 (01/12/2026). Los casos de las cinco
// operaciones nuevas se escribieron antes de los envoltorios y se vieron en
// rojo. Con ellos puestos pasaron, y después se rompió cada control, uno por
// uno, declarando antes qué casos debían caer:
//
//   M4 tratar cualquier error como CT001 .................. N4 N5
//   M5 no comprobar la forma de la respuesta .............. N6
//   M6 no comprobar el instante ........................... N8
//   M7 no comprobar los minutos ........................... N7
//   M8 no comprobar la organización en las operaciones .... N10 N13 N16
//   M9 tratar un error de lectura como lista vacía ........ N11
//   M10 tratar un tipo desconocido como «no es aviso» ..... N15
//   M11 admitir un rango al revés ......................... N14
//   M12 leer una respuesta no booleana del turno .......... N17
//
// M4 y M10 son los que más valen, y por la misma razón: los dos convierten un
// fallo en una afirmación falsa. M4 responde «vuelve a pedirlo» a un fallo de
// privilegio; M10 deja fuera un aviso, y una asignación sin su aviso SE
// REPORTA aunque la persona avisara. M9 es la misma familia: «no pude leer»
// leído como «no hay nada».
//
// LO QUE ESTA SUITE NO PRUEBA. Que la base de verdad devuelva solo las filas
// de la organización pedida: aquí el cliente es falso y lo que se prueba es
// que el código NOMBRE la organización al pedir la operación y que lea bien lo
// que vuelve. Que la operación filtre lo prueba, contra el motor,
// `tests/base/prueba-lecturas-de-la-ejecucion.py`. Para la credencial del
// sistema esa prueba NO sustituye a esta ni al revés: la base no corta a esa
// credencial, así que las dos capas son la operación y este código.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  TOPE_DE_FILAS,
  asignacionesDeLaOrganizacion,
  movimientosDeLaOrganizacion,
  organizacionesDeLaEjecucion,
  registrarAviso,
  registrarNoReportado,
  soltarTurnoDeLaOrganizacion,
  tomarTurnoDeLaOrganizacion,
} from "@/lib/datos/separacion";

const ORG_A = "11111111-1111-4111-8111-111111111111";

type Resultado = { data: unknown; error: { message: string; code?: string } | null };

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

const ORG_B = "22222222-2222-4222-8222-222222222222";
const ASIG_1 = "33333333-3333-4333-8333-333333333333";
const CLIENTE_1 = "44444444-4444-4444-8444-444444444444";

describe("organizacionesDeLaEjecucion: la única lectura sin organización, y se dice", () => {
  it("P10 pide la operación sin argumentos y separa organizaciones de parámetros", async () => {
    const { cliente, anotado } = operacionesFalsas({
      data: [
        { organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "margen_minutos", valor: 30, vigente_desde: "2026-01-01" },
        { organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "intervalo_minutos", valor: 5, vigente_desde: "2026-01-01" },
        { organizacion_id: ORG_B, zona_horaria: "America/Lima", clave: "margen_minutos", valor: 15, vigente_desde: "2026-02-01" },
      ],
      error: null,
    });
    const r = await organizacionesDeLaEjecucion(cliente);
    expect(anotado.nombre).toBe("organizaciones_de_la_ejecucion");
    expect(anotado.argumentos).toEqual({});
    // La organización no se repite aunque traiga varios parámetros.
    expect(r.organizaciones).toEqual([
      { id: ORG_A, zonaHoraria: "America/Panama" },
      { id: ORG_B, zonaHoraria: "America/Lima" },
    ]);
    expect(r.parametros).toHaveLength(3);
  });

  it("P11 una organización SIN parámetros aparece igual: hay que poder nombrarla", async () => {
    const { cliente } = operacionesFalsas({
      data: [{ organizacion_id: ORG_B, zona_horaria: "America/Lima", clave: null, valor: null, vigente_desde: null }],
      error: null,
    });
    const r = await organizacionesDeLaEjecucion(cliente);
    expect(r.organizaciones).toEqual([{ id: ORG_B, zonaHoraria: "America/Lima" }]);
    expect(r.parametros).toEqual([]);
  });

  it("P12 sin organizaciones devuelve las dos listas vacías, y no es un error", async () => {
    const { cliente } = operacionesFalsas({ data: [], error: null });
    await expect(organizacionesDeLaEjecucion(cliente))
      .resolves.toEqual({ organizaciones: [], parametros: [] });
  });

  it("N11 un error de la base se detiene; NO se devuelve lista vacía", async () => {
    const { cliente } = operacionesFalsas({
      data: null,
      error: { message: "permission denied for function organizaciones_de_la_ejecucion", code: "42501" },
    });
    // Es el control que importa: «no pude leer» leído como «no hay nada»
    // dejaría a todas las organizaciones sin procesar en silencio.
    await expect(organizacionesDeLaEjecucion(cliente)).rejects.toThrow(/no se pudo leer/i);
  });

  it("N12 un campo que no se puede leer se detiene y se NOMBRA", async () => {
    const malas: Record<string, unknown>[][] = [
      [{ organizacion_id: "no-es-uuid", zona_horaria: "America/Panama", clave: null, valor: null, vigente_desde: null }],
      [{ organizacion_id: ORG_A, zona_horaria: "", clave: null, valor: null, vigente_desde: null }],
      [{ organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "margen_minutos", valor: 1.5, vigente_desde: "2026-01-01" }],
      [{ organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "margen_minutos", valor: 30, vigente_desde: "2026-1-1" }],
      // Media fila: la clave viene y el valor no. Un nulo PARCIAL no significa
      // «sin parámetros», así que no se salta: se detiene.
      [{ organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "margen_minutos", valor: null, vigente_desde: null }],
    ];
    for (const data of malas) {
      const { cliente } = operacionesFalsas({ data, error: null });
      await expect(organizacionesDeLaEjecucion(cliente)).rejects.toThrow(/no se puede leer/i);
    }
  });

  it("N13 una respuesta que no es una lista se detiene: no se interpreta", async () => {
    for (const data of [null, "texto", { organizacion_id: ORG_A }]) {
      const { cliente } = operacionesFalsas({ data, error: null });
      await expect(organizacionesDeLaEjecucion(cliente)).rejects.toThrow(/no devolvió una lista/i);
    }
  });
});

describe("asignacionesDeLaOrganizacion: la organización es obligatoria", () => {
  const fila = {
    asignacion_id: ASIG_1,
    cliente_id: CLIENTE_1,
    alias_del_cliente: "Cliente A",
    zona_horaria_del_cliente: "America/Panama",
    inicio: "2026-11-01",
    fin: null,
    hora_inicio: "08:00:00",
    hora_fin: "17:00:00",
    dias_laborables: [1, 2, 3, 4, 5],
  };

  it("P13 nombra la organización al pedir la operación y lee la asignación", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: [fila], error: null });
    const r = await asignacionesDeLaOrganizacion(cliente, ORG_A);
    expect(anotado.nombre).toBe("asignaciones_de_la_organizacion");
    expect(anotado.argumentos).toEqual({ organizacion: ORG_A });
    expect(r).toEqual([{
      id: ASIG_1,
      clienteId: CLIENTE_1,
      aliasDelCliente: "Cliente A",
      zonaHorariaDelCliente: "America/Panama",
      inicio: "2026-11-01",
      fin: null,
      horaInicio: "08:00:00",
      horaFin: "17:00:00",
      diasLaborables: [1, 2, 3, 4, 5],
    }]);
  });

  it("N25 una lista en el tope de la API se detiene, porque puede venir cortada; una menos pasa (D-154)", async () => {
    const lista = (cuantas: number) => operacionesFalsas({ data: Array(cuantas).fill(fila), error: null }).cliente;
    await expect(asignacionesDeLaOrganizacion(lista(1000), ORG_A)).rejects.toThrow(/tope de 1000 filas/);
    await expect(asignacionesDeLaOrganizacion(lista(999), ORG_A)).resolves.toHaveLength(999);
  });

  it("N26 el tope del código es el `max_rows` de la configuración: si se separan, N25 no protege nada", () => {
    // N25 y N18 usan un cliente falso, así que siguen verdes aunque el tope real
    // cambie. Con `max_rows` en 500, la API devolvería 500 filas, 500 < 1000, y la
    // lista cortada pasaría por completa: el defecto que D-154 cerraba. Visto
    // fallar el 08/12/2026 con `max_rows = 500` (hallazgo 1 de la ronda 1 del
    // tramo 10). LÍMITE: lee la configuración del repositorio, que es la de la base
    // local; la de un proyecto desplegado se fija en su panel y esto no la ve.
    // Si `max_rows` aparece más de una vez —por ejemplo, en una sección de un
    // proyecto remoto—, no se sabe cuál comparar: se detiene en vez de elegir.
    // Y la única tiene que estar en la sección `[api]`, que es la que fija el tope
    // de la API: una clave con ese nombre en otra sección no es ese tope. Antes se
    // leía en cualquier sección, y con `max_rows` movido a `[db]` la prueba seguía
    // verde (hallazgo 1 de la ronda 2 del tramo 10; rojo visto el 09/12/2026). La
    // sección va desde su cabecera hasta la siguiente cabecera, sea cual sea,
    // también sangrada, que TOML admite: con `^\[` una `[api.tls]` sangrada no
    // cerraba la sección y un `max_rows` de esa subsección se leía como de
    // `[api]` (revisión interna de la ronda 2; visto en verde así y en rojo
    // después, el 09/12/2026).
    const configuracion = readFileSync(join(__dirname, "..", "..", "supabase", "config.toml"), "utf8");
    expect(configuracion.match(/^\s*max_rows\s*=/gm) ?? [], "max_rows debe aparecer una sola vez").toHaveLength(1);
    const api = /^\[api\][ \t]*$([\s\S]*?)(?=^[ \t]*\[|(?![\s\S]))/m.exec(configuracion);
    expect(api, "supabase/config.toml no tiene la sección [api]").not.toBeNull();
    const declarado = /^max_rows\s*=\s*(\d+)\s*$/m.exec(api![1]);
    expect(declarado, "la sección [api] de supabase/config.toml no declara max_rows").not.toBeNull();
    expect(Number(declarado![1])).toBe(TOPE_DE_FILAS);
  });

  it("N10 sin una organización válida no se pide la operación", async () => {
    for (const mala of ["", "no-es-un-identificador"]) {
      const { cliente, anotado } = operacionesFalsas({ data: [], error: null });
      await expect(asignacionesDeLaOrganizacion(cliente, mala)).rejects.toThrow(/organizaci/i);
      // Y no llegó a pedirse: se detiene ANTES de llamar.
      expect(anotado.nombre).toBe("");
    }
  });

  it("N9 un campo con OTRA FORMA se detiene y se nombra", async () => {
    const malas = [
      { ...fila, fin: "01/12/2026" },
      { ...fila, inicio: "2026-11-01T00:00:00Z" },
      { ...fila, hora_inicio: "8:00" },
      { ...fila, dias_laborables: [] },
      { ...fila, dias_laborables: [1, 2.5] },
      { ...fila, alias_del_cliente: "" },
      { ...fila, cliente_id: "no-es-uuid" },
    ];
    for (const f of malas) {
      const { cliente } = operacionesFalsas({ data: [f], error: null });
      await expect(asignacionesDeLaOrganizacion(cliente, ORG_A)).rejects.toThrow(/no se puede leer/i);
    }
  });

  it("P19 un `fin` nulo SÍ es válido: significa «sin fecha de fin», y se conserva nulo", async () => {
    const { cliente } = operacionesFalsas({ data: [{ ...fila, fin: null }], error: null });
    await expect(asignacionesDeLaOrganizacion(cliente, ORG_A))
      .resolves.toMatchObject([{ fin: null }]);
  });

  it("N24 LÍMITE DECLARADO: una fecha IMPOSIBLE pasa esta capa, y la regla la detiene", async () => {
    // Esto NO es un hueco, y el caso existe para que quede medido y no se
    // «arregle» duplicando la regla. Aquí se comprueba la FORMA; el calendario
    // es de `diaBienEscrito`, que es su único dueño. La fecha imposible llega
    // hasta la clasificación, se detiene ahí con mensaje propio, y su radio es
    // la asignación que la trae. Lo probó el rojo del 01/12/2026: este caso se
    // escribió esperando que la capa de lectura la rechazara, y no lo hace.
    const { cliente } = operacionesFalsas({ data: [{ ...fila, fin: "2026-13-45" }], error: null });
    await expect(asignacionesDeLaOrganizacion(cliente, ORG_A))
      .resolves.toMatchObject([{ fin: "2026-13-45" }]);
  });
});

describe("movimientosDeLaOrganizacion: avisos y no reportados, separados por tipo", () => {
  it("P14 pide el rango y separa los dos tipos", async () => {
    const { cliente, anotado } = operacionesFalsas({
      data: [
        { tipo: "aviso", asignacion_id: ASIG_1, fecha: "2026-12-01", recibido_en: "2026-12-01T13:30:00+00:00" },
        { tipo: "no-reportado", asignacion_id: ASIG_1, fecha: "2026-11-30", recibido_en: null },
      ],
      error: null,
    });
    const r = await movimientosDeLaOrganizacion(cliente, ORG_A, "2026-11-30", "2026-12-01");
    expect(anotado.nombre).toBe("movimientos_de_la_organizacion");
    expect(anotado.argumentos).toEqual({ organizacion: ORG_A, desde: "2026-11-30", hasta: "2026-12-01" });
    expect(r.avisos).toEqual([{
      asignacionId: ASIG_1,
      fecha: "2026-12-01",
      recibidoEn: new Date("2026-12-01T13:30:00+00:00"),
    }]);
    expect(r.noReportados).toEqual([{ asignacionId: ASIG_1, fecha: "2026-11-30" }]);
  });

  it("N15 un tipo que no se conoce se detiene: NO se trata como «no es un aviso»", async () => {
    // El control que más vale de esta operación: un aviso que no se vea hace
    // que se reporte a quien sí avisó.
    const { cliente } = operacionesFalsas({
      data: [{ tipo: "aviso_inicio", asignacion_id: ASIG_1, fecha: "2026-12-01", recibido_en: null }],
      error: null,
    });
    await expect(movimientosDeLaOrganizacion(cliente, ORG_A, "2026-12-01", "2026-12-01"))
      .rejects.toThrow(/tipo que no se conoce/i);
  });

  it("N14 un rango al revés se detiene; no se reordena ni se pide vacío", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: [], error: null });
    await expect(movimientosDeLaOrganizacion(cliente, ORG_A, "2026-12-02", "2026-12-01"))
      .rejects.toThrow(/al revés/i);
    expect(anotado.nombre).toBe("");
  });

  it("N16 sin organización, o con fechas que no son AAAA-MM-DD, no se pide la operación", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: [], error: null });
    await expect(movimientosDeLaOrganizacion(cliente, "", "2026-12-01", "2026-12-01"))
      .rejects.toThrow(/organizaci/i);
    await expect(movimientosDeLaOrganizacion(cliente, ORG_A, "01/12/2026", "2026-12-01"))
      .rejects.toThrow(/AAAA-MM-DD/);
    await expect(movimientosDeLaOrganizacion(cliente, ORG_A, "2026-12-01", "sin fecha"))
      .rejects.toThrow(/AAAA-MM-DD/);
    expect(anotado.nombre).toBe("");
  });

  it("N18 un instante de aviso ilegible se detiene", async () => {
    const { cliente } = operacionesFalsas({
      data: [{ tipo: "aviso", asignacion_id: ASIG_1, fecha: "2026-12-01", recibido_en: "no es fecha" }],
      error: null,
    });
    await expect(movimientosDeLaOrganizacion(cliente, ORG_A, "2026-12-01", "2026-12-01"))
      .rejects.toThrow(/no se puede leer/i);
  });
});

describe("el turno: una organización no se procesa dos veces a la vez", () => {
  it("P15 tomar el turno pasa la organización y la caducidad, y devuelve sí o no", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: true, error: null });
    await expect(tomarTurnoDeLaOrganizacion(cliente, ORG_A, 15)).resolves.toBe(true);
    expect(anotado.nombre).toBe("tomar_turno_de_la_organizacion");
    expect(anotado.argumentos).toEqual({ organizacion: ORG_A, caducidad_minutos: 15 });

    const { cliente: ocupado } = operacionesFalsas({ data: false, error: null });
    await expect(tomarTurnoDeLaOrganizacion(ocupado, ORG_A, 15)).resolves.toBe(false);
  });

  it("N17 una respuesta que no es sí ni no se detiene: no se interpreta", async () => {
    for (const data of [null, "true", 1, undefined]) {
      const { cliente } = operacionesFalsas({ data, error: null });
      await expect(tomarTurnoDeLaOrganizacion(cliente, ORG_A, 15))
        .rejects.toThrow(/responder sí o no/i);
    }
  });

  it("N19 una caducidad que no es entero positivo no se envía a la base", async () => {
    for (const mala of [0, -5, 1.5, Number.NaN]) {
      const { cliente, anotado } = operacionesFalsas({ data: true, error: null });
      await expect(tomarTurnoDeLaOrganizacion(cliente, ORG_A, mala)).rejects.toThrow(/caducidad/i);
      expect(anotado.nombre).toBe("");
    }
  });

  it("P16 soltar el turno pide la operación con la organización, y nada más", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: null, error: null });
    await expect(soltarTurnoDeLaOrganizacion(cliente, ORG_A)).resolves.toBeUndefined();
    expect(anotado.nombre).toBe("soltar_turno_de_la_organizacion");
    expect(anotado.argumentos).toEqual({ organizacion: ORG_A });
  });

  it("N20 soltar sin organización válida no pide la operación", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: null, error: null });
    await expect(soltarTurnoDeLaOrganizacion(cliente, "")).rejects.toThrow(/organizaci/i);
    expect(anotado.nombre).toBe("");
  });
});

describe("registrarNoReportado: los tres resultados, y ninguno más", () => {
  const peticion = {
    asignacionId: ASIG_1,
    dia: "2026-12-01",
    detectadoEn: new Date("2026-12-01T14:05:00.000Z"),
    minutosRetraso: 35,
  };

  it("P17 pasa los cuatro argumentos con los nombres de la operación", async () => {
    const { cliente, anotado } = operacionesFalsas({
      data: [{ resultado: "creado", no_reportado_id: "66666666-6666-4666-8666-666666666666" }],
      error: null,
    });
    const r = await registrarNoReportado(cliente, peticion);
    expect(anotado.nombre).toBe("registrar_no_reportado");
    expect(anotado.argumentos).toEqual({
      asignacion: ASIG_1,
      dia: "2026-12-01",
      detectado: "2026-12-01T14:05:00.000Z",
      retraso: 35,
    });
    expect(r).toEqual({ resultado: "creado", noReportadoId: "66666666-6666-4666-8666-666666666666" });
  });

  it("P18 «ya-estaba» y «ya-aviso» son resultados, no fallos", async () => {
    const { cliente: a } = operacionesFalsas({
      data: [{ resultado: "ya-estaba", no_reportado_id: "66666666-6666-4666-8666-666666666666" }],
      error: null,
    });
    await expect(registrarNoReportado(a, peticion)).resolves.toMatchObject({ resultado: "ya-estaba" });

    // «ya-aviso» no trae identificador, y eso es correcto: no se creó nada.
    const { cliente: b } = operacionesFalsas({
      data: [{ resultado: "ya-aviso", no_reportado_id: null }],
      error: null,
    });
    await expect(registrarNoReportado(b, peticion)).resolves.toEqual({ resultado: "ya-aviso" });
  });

  it("N21 un resultado que no es uno de los tres se detiene", async () => {
    const { cliente } = operacionesFalsas({
      data: [{ resultado: "quizas", no_reportado_id: null }],
      error: null,
    });
    await expect(registrarNoReportado(cliente, peticion))
      .rejects.toThrow(/resultado que no se conoce/i);
  });

  it("N22 unos minutos nulos NO significan «puntual» aquí: se detienen", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: null, error: null });
    await expect(
      // @ts-expect-error se prueba a propósito lo que el tipo ya prohíbe
      registrarNoReportado(cliente, { ...peticion, minutosRetraso: null }),
    ).rejects.toThrow(/obligatoria/i);
    expect(anotado.nombre).toBe("");
  });

  it("N23 un día mal escrito o un instante ilegible no se envían a la base", async () => {
    const { cliente, anotado } = operacionesFalsas({ data: null, error: null });
    await expect(registrarNoReportado(cliente, { ...peticion, dia: "01/12/2026" }))
      .rejects.toThrow(/AAAA-MM-DD/);
    await expect(registrarNoReportado(cliente, { ...peticion, detectadoEn: new Date("x") }))
      .rejects.toThrow(/instante/i);
    expect(anotado.nombre).toBe("");
  });
});

describe("registrarAviso: la única llamada a la operación de registro", () => {
  const peticion = {
    asignacionId: "33333333-3333-4333-8333-333333333333",
    dia: "2026-12-01",
    recibidoEn: new Date("2026-12-01T13:30:00.000Z"),
    minutosRetraso: null,
    // El inicio comprometido viaja con la petición desde D-128: la base lo
    // comprueba contra el día y la hora de inicio de la asignación, y con él
    // comprueba la clasificación.
    inicioComprometido: new Date("2026-12-01T13:00:00.000Z"),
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
      inicio: "2026-12-01T13:00:00.000Z",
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
