// HU-07.4 · El canal de salida del reporte: correo por SMTP, con el servidor y el
// remitente configurables (D-144). Cambiar de proveedor es cambiar la
// configuración. Pruebas: tests/unit/correo.test.ts.
//
// Biblioteca: nodemailer 10.6.0, versión exacta. Se leyeron sus tipos
// (`dist/esm/smtp-connection/index.d.ts`, líneas 19 a 40, 02/12/2026):
// `requireTLS` manda sobre `ignoreTLS`, y sin ninguno de los dos el cifrado es
// «si se puede». Por eso aquí el cifrado siempre se dice: exigido, o ninguno.
//
// UN CANAL MAL CONFIGURADO NO DETIENE LA CLASIFICACIÓN: falla al enviar, el
// correo cuenta como fallido, y lo que no salió sale en la ejecución siguiente
// mientras no pasen 24 horas. RADIO: los correos de esa llamada.
import { createTransport } from "nodemailer";
import type { Canal } from "./correo";

export const VARIABLES_DEL_CORREO = {
  servidor: "CT_CORREO_SERVIDOR",
  puerto: "CT_CORREO_PUERTO",
  cifrado: "CT_CORREO_CIFRADO",
  remitente: "CT_CORREO_REMITENTE",
  usuario: "CT_CORREO_USUARIO",
  credencial: "CT_CORREO_CLAVE",
} as const;

const CIFRADOS = ["tls", "starttls", "ninguno"] as const;
/** Donde se admite «ninguno»: el mensaje no sale de la máquina. */
const LOCALES = ["127.0.0.1", "localhost", "::1"];
/** Tope de cada espera con el servidor de correo, en milisegundos. */
const ESPERA_EN_MS = 10_000;

export interface ConfiguracionDelCorreo {
  servidor: string;
  puerto: number;
  cifrado: (typeof CIFRADOS)[number];
  remitente: string;
  /** Nulo cuando el servidor no pide entrar. */
  acceso: { usuario: string; credencial: string } | null;
}

/**
 * La configuración del correo, a partir del entorno del servidor. Se detiene
 * nombrando la variable, NUNCA su valor, si falta una obligatoria, si una no se
 * entiende, si solo viene una de las dos del acceso, o si se pide no cifrar
 * hacia un servidor que no es esta misma máquina.
 */
export function leerConfiguracionDelCorreo(
  entorno: Record<string, string | undefined>,
): ConfiguracionDelCorreo {
  const V = VARIABLES_DEL_CORREO;
  const leer = (nombre: string): string => (entorno[nombre] ?? "").trim();
  const exigir = (nombre: string): string => {
    const valor = leer(nombre);
    if (valor === "") throw new Error(`Falta la variable de entorno ${nombre}. Está en .env.example.`);
    return valor;
  };

  const servidor = exigir(V.servidor);
  const puertoEscrito = exigir(V.puerto);
  const puerto = Number(puertoEscrito);
  if (!/^[0-9]{1,5}$/.test(puertoEscrito) || puerto < 1 || puerto > 65535) {
    throw new Error(`La variable ${V.puerto} tiene que ser un número de 1 a 65535.`);
  }
  const cifrado = CIFRADOS.find((c) => c === exigir(V.cifrado));
  if (!cifrado) throw new Error(`La variable ${V.cifrado} tiene que ser una de: ${CIFRADOS.join(", ")}.`);
  if (cifrado === "ninguno" && !LOCALES.includes(servidor)) {
    throw new Error(
      `La variable ${V.cifrado} solo puede pedir no cifrar hacia esta misma máquina: el correo lleva datos de personas.`,
    );
  }
  const remitente = exigir(V.remitente);
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+$/.test(remitente)) {
    throw new Error(`La variable ${V.remitente} tiene que ser una sola dirección de correo, sin nombre.`);
  }
  // Tal cual, sin recortar: un espacio en el borde puede ser parte de la clave. Un
  // salto de línea que se cuele en el secreto también viaja.
  const usuario = entorno[V.usuario] ?? "";
  const credencial = entorno[V.credencial] ?? "";
  if ((usuario === "") !== (credencial === "")) {
    throw new Error(`Las variables ${V.usuario} y ${V.credencial} van las dos o ninguna.`);
  }
  return { servidor, puerto, cifrado, remitente, acceso: usuario === "" ? null : { usuario, credencial } };
}

/** Lo que se le pide a la biblioteca. Aparte, para poder comprobarlo sin abrir una conexión. */
export function opcionesDeTransporte(config: ConfiguracionDelCorreo) {
  return {
    host: config.servidor,
    port: config.puerto,
    secure: config.cifrado === "tls",
    requireTLS: config.cifrado === "starttls",
    ignoreTLS: config.cifrado === "ninguno",
    connectionTimeout: ESPERA_EN_MS,
    greetingTimeout: ESPERA_EN_MS,
    socketTimeout: ESPERA_EN_MS,
    disableFileAccess: true,
    disableUrlAccess: true,
    ...(config.acceso ? { auth: { user: config.acceso.usuario, pass: config.acceso.credencial } } : {}),
  };
}

/** El canal de correo con la configuración del entorno, que se lee al enviar. */
export function canalDelEntorno(entorno: Record<string, string | undefined>): Canal {
  return {
    async enviar(correo) {
      const config = leerConfiguracionDelCorreo(entorno);
      // La dirección va como objeto: así no se interpreta como una lista.
      await createTransport(opcionesDeTransporte(config)).sendMail({
        from: config.remitente,
        to: { name: "", address: correo.para },
        subject: correo.asunto,
        text: correo.texto,
      });
    },
  };
}
