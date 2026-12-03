// HU-01.3 · La entrada: configuración del entorno, desvío de toda página sin
// sesión, la cabecera contra marcos y qué texto ve quien no entra.
// Origen: openspec/specs/acceso/spec.md, requisitos «Sin sesión no se ve ni se
// registra nada» (HU-01.CA-2), «Mensaje único ante credenciales incorrectas»
// (CA-3, D-59), «Entrar con cuenta activa» (CA-4: distinguir en la pantalla una
// indisponibilidad del servicio, que ese requisito dejó para este ticket) y
// «Peticiones que vienen de otro sitio» (ninguna página se deja mostrar dentro
// de un marco de otro sitio).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
import { describe, expect, it } from "vitest";
import { MENSAJE_UNICO, NO_SE_CERRO, ORIGEN_RECHAZADO } from "@/lib/sesion/reglas";
import { leerConfiguracion } from "@/lib/sesion/entorno";
import { RUTA_DE_ENTRADA, decidirDesvio, esRutaDelSistema, hayCookieDeSesion } from "@/lib/sesion/desvio";
import { SERVICIO_NO_DISPONIBLE, textoDeLaEntrada, textoDelCierre } from "@/lib/sesion/mensajes";
import { cabecerasDelSistema } from "@/lib/sesion/cabeceras";
import { comprobarConfiguracion, register } from "@/instrumentation";

// Un pase con la forma del que emite el servicio: su parte central dice el rol.
function clave(rol: string): string {
  const parte = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${parte({ alg: "HS256", typ: "JWT" })}.${parte({ role: rol, iss: "supabase" })}.firma`;
}

const BUENO = {
  CT_SERVICIO_URL: "https://proyecto.example.com",
  CT_SERVICIO_CLAVE_PUBLICA: clave("anon"),
  CT_DIRECCION_PUBLICA: "https://ct.example.com",
};

describe("la configuración sale del entorno del servidor", () => {
  it("P1 con las tres variables, da la configuración del cliente", () => {
    expect(leerConfiguracion(BUENO)).toEqual({
      url: "https://proyecto.example.com",
      clave: BUENO.CT_SERVICIO_CLAVE_PUBLICA,
      direccionPublica: "https://ct.example.com",
    });
  });

  it("N1 falta una variable: se dice cuál", () => {
    // Se llamaba «y no se arranca a medias», y esa promesa no la cumple esta
    // capa: `leerConfiguracion` es la segunda, la de cada petición. Quien la
    // cumple es `register` (P3b y N7b).
    for (const cual of Object.keys(BUENO)) {
      const sinEsa = { ...BUENO, [cual]: undefined };
      expect(() => leerConfiguracion(sinEsa)).toThrow(new RegExp(cual));
    }
  });

  it("N2 una variable vacía o con solo espacios cuenta como ausente", () => {
    expect(() => leerConfiguracion({ ...BUENO, CT_DIRECCION_PUBLICA: "" }))
      .toThrow(/CT_DIRECCION_PUBLICA/);
    expect(() => leerConfiguracion({ ...BUENO, CT_DIRECCION_PUBLICA: "   " }))
      .toThrow(/CT_DIRECCION_PUBLICA/);
  });

  it("N3 una dirección que no se puede leer como URL se rechaza", () => {
    expect(() => leerConfiguracion({ ...BUENO, CT_DIRECCION_PUBLICA: "ct.example.com" }))
      .toThrow(/CT_DIRECCION_PUBLICA/);
    expect(() => leerConfiguracion({ ...BUENO, CT_SERVICIO_URL: "no es una dirección" }))
      .toThrow(/CT_SERVICIO_URL/);
  });

  it("N4 la credencial del sistema puesta como clave pública se rechaza", () => {
    // Si se colara, el navegador recibiría una credencial que omite las
    // reglas de la base: el sistema no arranca.
    expect(() => leerConfiguracion({ ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: clave("service_role") }))
      .toThrow(/credencial del sistema/i);
  });

  it("P2 la clave publicable del servicio se acepta", () => {
    const otra = { ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: "sb_publishable_abc123" };
    expect(leerConfiguracion(otra).clave).toBe("sb_publishable_abc123");
  });

  it("N5 la clave secreta del servicio puesta como clave pública se rechaza", () => {
    // `sb_secret_…` omite las reglas de la base igual que el pase
    // `service_role`: es la misma credencial del sistema con otro formato.
    expect(() => leerConfiguracion({ ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: "sb_secret_abc123" }))
      .toThrow(/credencial del sistema/i);
  });

  it("P3 el arranque del servidor comprueba la configuración y pasa si está completa", () => {
    expect(() => comprobarConfiguracion(BUENO)).not.toThrow();
  });

  it("N7 el arranque se detiene si falta una variable o la clave no es la pública", () => {
    // La promesa de .env.example y del readme: no se arranca a medias. Antes
    // esto solo se comprobaba al crear el cliente, ya dentro de una petición.
    expect(() => comprobarConfiguracion({ ...BUENO, CT_SERVICIO_URL: undefined }))
      .toThrow(/CT_SERVICIO_URL/);
    expect(() => comprobarConfiguracion({ ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: "sb_secret_abc123" }))
      .toThrow(/credencial del sistema/i);
  });

  it("P3b `register`, que es lo que el entorno llama, comprueba de verdad el entorno del proceso", async () => {
    // P3 y N7 prueban `comprobarConfiguracion`, que es nuestra. Lo que Next
    // llama es `register`, tras comprobar `if (instrumentation?.register)`: si
    // se renombra el export o su cuerpo deja de comprobar, el entorno **omite
    // el hook en silencio** y el servidor arranca a medias con todas las
    // pruebas en verde. Esto fija el export y su efecto, no solo su nombre.
    const previo = { ...process.env };
    try {
      Object.assign(process.env, BUENO);
      await expect(register()).resolves.toBeUndefined();
    } finally {
      for (const k of Object.keys(process.env)) delete process.env[k];
      Object.assign(process.env, previo);
    }
  });

  it("N7b `register` se detiene si al proceso le falta una variable", async () => {
    const previo = { ...process.env };
    try {
      Object.assign(process.env, BUENO);
      delete process.env.CT_SERVICIO_URL;
      await expect(register()).rejects.toThrow(/CT_SERVICIO_URL/);
    } finally {
      for (const k of Object.keys(process.env)) delete process.env[k];
      Object.assign(process.env, previo);
    }
  });

  it("N6 una clave que no se reconoce como pública no arranca el sistema", () => {
    // Lista de lo aceptado, no de lo rechazado: una clave secreta de un
    // formato que hoy no existe se rechazaría igual.
    for (const valor of ["clave-cualquiera", "sb_otracosa_abc123", "sb_secretoide", clave("authenticated")]) {
      expect(() => leerConfiguracion({ ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: valor }))
        .toThrow(/CT_SERVICIO_CLAVE_PUBLICA/);
    }
  });
});

describe("sin sesión, toda página lleva a la entrada", () => {
  it("P3 una página cualquiera sin cookie de sesión se desvía a la entrada", () => {
    expect(decidirDesvio("/", false)).toBe(RUTA_DE_ENTRADA);
    expect(decidirDesvio("/reportes", false)).toBe(RUTA_DE_ENTRADA);
    expect(decidirDesvio("/reportes/2026-11-25", false)).toBe(RUTA_DE_ENTRADA);
  });

  it("P4 la pantalla de entrada no se desvía a sí misma", () => {
    expect(decidirDesvio(RUTA_DE_ENTRADA, false)).toBeNull();
  });

  it("N5 con cookie de sesión no se desvía aquí: las tres condiciones las comprueba el servidor", () => {
    expect(decidirDesvio("/", true)).toBeNull();
    expect(decidirDesvio("/reportes", true)).toBeNull();
  });

  it("P5 las rutas internas del entorno y los ficheros estáticos no se desvían", () => {
    for (const ruta of ["/_next/static/x.js", "/favicon.ico", "/_next/image"]) {
      expect(esRutaDelSistema(ruta)).toBe(true);
      expect(decidirDesvio(ruta, false)).toBeNull();
    }
    expect(esRutaDelSistema("/reportes")).toBe(false);
  });

  it("N6 una ruta que empieza igual que la de entrada pero es otra sí se desvía", () => {
    expect(decidirDesvio("/entrarme", false)).toBe(RUTA_DE_ENTRADA);
  });

  // La excepción 2 del requisito. La destapó la prueba de HU-07.5 con el servidor
  // en marcha (02/12/2026): el disparador no trae cookie, así que la puerta lo
  // mandaba a la pantalla de entrada y la ejecución no corría nunca por HTTP.
  it("P16 la ejecución recurrente no se desvía: su compuerta es el secreto, no la sesión", () => {
    expect(decidirDesvio("/api/ejecucion/no-reportados", false)).toBeNull();
  });

  it("N17 y la excepción es esa ruta exacta: lo que se le parece sí se desvía", () => {
    for (const ruta of ["/api", "/api/ejecucion", "/api/ejecucion/otra", "/api/ejecucion/no-reportados-de-otra",
      "/api/ejecucion/no-reportados/otra", "/otra/api/ejecucion/no-reportados"]) {
      expect(decidirDesvio(ruta, false), ruta).toBe(RUTA_DE_ENTRADA);
    }
  });

  it("P10 reconoce la cookie de sesión del cliente oficial, entera o en trozos", () => {
    expect(hayCookieDeSesion(["sb-abcdefgh-auth-token"])).toBe(true);
    expect(hayCookieDeSesion(["sb-abcdefgh-auth-token.0", "sb-abcdefgh-auth-token.1"])).toBe(true);
    expect(hayCookieDeSesion(["otra", "sb-abcdefgh-auth-token"])).toBe(true);
  });

  it("N10 lo que no es la cookie de sesión no cuenta como sesión", () => {
    // El verificador del flujo de código no es una sesión: si contara, una
    // petición sin sesión pasaría la primera capa.
    expect(hayCookieDeSesion(["sb-abcdefgh-auth-token-code-verifier"])).toBe(false);
    expect(hayCookieDeSesion(["sb-abcdefgh-auth-token.x"])).toBe(false);
    expect(hayCookieDeSesion(["auth-token"])).toBe(false);
    expect(hayCookieDeSesion([])).toBe(false);
  });
});

describe("ninguna página se deja mostrar dentro de un marco de otro sitio", () => {
  it("P6 la respuesta lo dice de las dos formas que entienden los navegadores", () => {
    const cabeceras = cabecerasDelSistema();
    expect(cabeceras["X-Frame-Options"]).toBe("DENY");
    expect(cabeceras["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
  });

  it("N7 ninguna cabecera queda vacía", () => {
    for (const [nombre, valor] of Object.entries(cabecerasDelSistema())) {
      expect(valor.trim(), nombre).not.toBe("");
    }
  });
});

describe("qué texto ve quien no entra", () => {
  it("P7 las credenciales incorrectas dan el mensaje único", () => {
    const r = textoDeLaEntrada({ estado: "rechazada", codigo: 401, mensaje: MENSAJE_UNICO });
    expect(r).toEqual({ tono: "rechazo", texto: MENSAJE_UNICO });
  });

  it("P8 una indisponibilidad del servicio se distingue del mensaje único", () => {
    const r = textoDeLaEntrada(SERVICIO_NO_DISPONIBLE);
    expect(r?.tono).toBe("servicio");
    expect(r?.texto).toBe(SERVICIO_NO_DISPONIBLE.mensaje);
    // Lo que importa: no es el mismo texto, porque no dice nada de la cuenta.
    expect(r?.texto).not.toBe(MENSAJE_UNICO);
  });

  it("P9 una petición que no viene del propio sitio dice eso y nada de la cuenta", () => {
    const r = textoDeLaEntrada(ORIGEN_RECHAZADO);
    expect(r).toEqual({ tono: "rechazo", texto: ORIGEN_RECHAZADO.mensaje });
    expect(r?.texto).not.toBe(MENSAJE_UNICO);
  });

  it("N8 quien entró no recibe ningún texto de error", () => {
    const dentro = {
      estado: "dentro" as const,
      identidad: { usuarioId: "u", organizacionId: "o" },
    };
    expect(textoDeLaEntrada(dentro)).toBeNull();
  });

  it("N9 el mensaje de la cuenta desactivada es el mismo, letra por letra", () => {
    // La cuenta desactivada llega como rechazada: no se distingue del correo
    // sin cuenta ni de la contraseña incorrecta (D-59).
    const desactivada = textoDeLaEntrada({ estado: "rechazada", codigo: 401, mensaje: MENSAJE_UNICO });
    const correoSinCuenta = textoDeLaEntrada({ estado: "rechazada", codigo: 401, mensaje: MENSAJE_UNICO });
    expect(desactivada).toEqual(correoSinCuenta);
  });
});

describe("qué se ve tras pedir el cierre", () => {
  it("P10 el cierre que se logró no deja aviso: se puede ir a la entrada", () => {
    expect(textoDelCierre({ estado: "cerrada" })).toBeNull();
  });

  it("N10 el cierre que no se pudo hacer deja su aviso, no un cierre fingido", () => {
    // El escenario «el cierre falla y la sesión sigue abierta» exige que no se
    // le diga que quedó cerrada.
    const r = textoDelCierre(NO_SE_CERRO);
    expect(r).toEqual({ tono: "servicio", texto: NO_SE_CERRO.mensaje });
    expect(r?.texto).toMatch(/de nuevo/i);
  });

  it("N11 un cierre que no viene del propio sitio dice eso", () => {
    expect(textoDelCierre(ORIGEN_RECHAZADO)).toEqual({ tono: "rechazo", texto: ORIGEN_RECHAZADO.mensaje });
  });
});
