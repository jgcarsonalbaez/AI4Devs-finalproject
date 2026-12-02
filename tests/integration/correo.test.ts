// HU-07.4 · El canal SMTP contra el buzón de prueba: un correo llega, y llega
// como lo pide la especificación.
// Origen: D-144 y D-147 (H-4: un correo de ejemplo llega a un buzón);
// openspec/specs/no-reportados/spec.md, «Contenido mínimo del correo».
//
// Lo que NO prueba, dicho: la entrega por un proveedor real, ni el cifrado, que
// el buzón de prueba no ofrece.
//
// Necesita la base local levantada, que trae el buzón: SMTP en 54325 e interfaz
// en 54324 (supabase/config.toml). Sin CT_BASE_LOCAL=1 no corre.
//
//   CT_BASE_LOCAL=1 pnpm vitest run tests/integration/correo.test.ts
import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { canalDelEntorno } from "@/lib/no-reportado/canal-smtp";
import { armarCorreos } from "@/lib/no-reportado/correo";

const ACTIVA = process.env.CT_BASE_LOCAL === "1";
const EXIGIDA = process.env.CT_INTEGRACION_EXIGIDA === "1";
const BUZON = "http://127.0.0.1:54324/api/v1";
const ENTORNO = {
  CT_CORREO_SERVIDOR: "127.0.0.1", CT_CORREO_PUERTO: "54325",
  CT_CORREO_CIFRADO: "ninguno", CT_CORREO_REMITENTE: "avisos@example.com",
};

describe.runIf(EXIGIDA)("esta suite no se salta donde es obligatoria", () => {
  it("I0 donde se exige, la base local está declarada y la suite corre", () => {
    expect(ACTIVA).toBe(true);
  });
});

describe.skipIf(!ACTIVA)("el canal SMTP con el buzón de prueba", () => {
  it("P1 llega un solo mensaje, a quien es, con el asunto, el texto exacto y ninguna parte con formato", async () => {
    const para = `supervision-${randomUUID()}@example.com`;
    const [correo] = armarCorreos([{
      noReportadoId: randomUUID(), fecha: "2026-12-02", minutosRetraso: 65,
      nombre: "<b>Ana Núñez</b>", telefono: "+507 6000-0001", aliasDelCliente: "<img src=x>",
      horaComprometida: "08:00", supervisorId: randomUUID(), supervisorCorreo: para,
    }], "2026-12-02");
    await canalDelEntorno(ENTORNO).enviar(correo);

    const hallados = await (await fetch(`${BUZON}/search?query=${encodeURIComponent(`to:${para}`)}`)).json();
    expect(hallados.messages).toHaveLength(1);
    const mensaje = await (await fetch(`${BUZON}/message/${hallados.messages[0].ID}`)).json();
    expect(mensaje.Subject).toBe("Inicios no reportados, 02/12/2026");
    expect(mensaje.From.Address).toBe("avisos@example.com");
    expect(mensaje.To.map((d: { Address: string }) => d.Address)).toEqual([para]);
    expect([mensaje.Cc ?? [], mensaje.Bcc ?? [], mensaje.Attachments ?? []]).toEqual([[], [], []]);
    expect(mensaje.HTML).toBe("");
    expect(mensaje.Text.replaceAll("\r\n", "\n").trimEnd()).toBe(correo.texto.trimEnd());
    const crudo = await (await fetch(`${BUZON}/message/${hallados.messages[0].ID}/raw`)).text();
    expect(crudo).toMatch(/^Content-Type: text\/plain/im);
    expect(crudo).not.toMatch(/multipart|text\/html/i);
  });

  it("N1 si el servidor de correo no responde, el envío falla: no se da por aceptado", async () => {
    // El puerto 1 de esta máquina no tiene servidor de correo.
    await expect(canalDelEntorno({ ...ENTORNO, CT_CORREO_PUERTO: "1" })
      .enviar({ para: "x@example.com", asunto: "a", texto: "t", noReportados: [] })).rejects.toThrow();
  });
});
