// HU-01.3 · La página a la que se llega al entrar. Provisional, y lo dice.
// La pantalla del consultor —el botón único del aviso, con el cliente y la
// hora— es de HU-06.4, y la pantalla de inicio según rol quedó fuera del
// recorte v4 (HU-02.3 diferido, HU-02.CA-11).
//
// Aquí no se muestra ningún dato de negocio: solo que la sesión está abierta.
// Quién es quien pregunta lo da el layout del grupo, que exige la sesión.
export const metadata = { title: "Inicio · Controlador de Tiempo" };

export default function Inicio() {
  return (
    <main className="flex flex-col gap-2 p-6">
      <h1 className="text-xl font-semibold">Controlador de Tiempo</h1>
      <p className="text-sm text-slate-600">
        Tu sesión está abierta. El botón para avisar el inicio llega con su pantalla (HU-06.4).
      </p>
    </main>
  );
}
