// HU-06.4 · La confirmación de un aviso que existe. La misma al registrarlo y al
// volver a abrir la pantalla. La hora ya viene en la zona del cliente.
export function Confirmado({ hora, cliente }: Readonly<{ hora: string; cliente: string }>) {
  return (
    <p role="status" className="rounded-lg bg-emerald-50 p-4 text-base text-emerald-900">
      Tu inicio con <strong>{cliente}</strong> quedó registrado a las <strong>{hora}</strong>, hora
      del cliente.
    </p>
  );
}
