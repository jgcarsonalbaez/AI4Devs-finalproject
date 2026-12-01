# Corrida local de los tres trabajos del `ci.yml` — tramo 8, 01/12/2026

Evidencia que pide la **dispensa D-120** mientras la integración continua no pueda correr en el
fork: el verde que cierra una tarea se toma de la corrida LOCAL de los tres trabajos del `ci.yml`,
bajo las versiones del ejecutor y con evidencia escrita.

**Qué cubre esta corrida:** los commits del tramo 8 hechos el 01/12/2026 — `H-5`, el ajuste D-118
de HU-06.3 y la **parte de HU-07.3 que no toca la base** (la rejilla de la ejecución recurrente y
su credencial propia). **No cubre** HU-06.3 entera ni HU-07.3 entera, que no están construidas.

Fecha y hora verificadas con `date`: **martes 01/12/2026, entre las 01:50 y las 02:30 EST**
(06:50–07:30 UTC). Máquina 2. La última corrida, la que da las cifras de abajo, es la de las 02:30,
con la rama en `996b479`.

---

## ⚠️ Lo primero, porque cambia el motivo de la dispensa

**La integración continua VOLVIÓ a correr en el fork.** La corrida `46589371677` se ejecutó sobre
`6c99e5d` con sus tres trabajos en verde, y ese commit es del 01/12/2026 — después del
30/11/2026, que es cuando D-120 se autorizó por la deshabilitación de Actions.

Así que **la causa externa que motivó D-120 puede haber desaparecido**, y la dispensa estaría en el
caso del control que sobrevive a su motivo: sigue produciendo evidencia correcta, pero su razón
caducó. **No se da por cerrada aquí:** cerrarla es de la Dirección, y pide comprobar que una
corrida nueva arranca (lo que exige empujar la rama, que necesita su aprobación expresa por la
sección 6 del `CLAUDE.md`). Queda planteado con el dato medido.

Mientras eso se decida, esta corrida local vale como la evidencia que D-120 pide.

---

## 1. Guardarraíles — 5 de 5 en verde

| Paso | Resultado |
|---|---|
| `tests/harness/prueba-datos-que-no-salen.py` | el hook bloquea lo que debe y deja pasar lo que debe |
| `tests/harness/prueba-instalar-guardarrailes.py` | el instalador instala lo que debe y el pre-commit detiene lo que debe |
| `tests/harness/prueba-verificar-referencias.py` | 66 de 66 casos |
| `tests/harness/prueba-comprobar-guardias.py` | 21 de 21 casos |
| `scripts/verificar-referencias.py --base origin/feature/entrega-1-JC` | 28 documentos vivos · 84 archivos en el índice · **3732 referencias · 0 rotas** · inmutabilidad frente a la base |

## 2. Aplicación — en verde

| Paso | Resultado |
|---|---|
| `pnpm lint` | sin hallazgos |
| `pnpm typecheck` | sin errores |
| `pnpm test` | **295 pruebas en verde**, 14 saltadas (las dos suites de integración, que corren en el trabajo de base). Eran 272; las 23 nuevas son `tests/unit/ejecucion.test.ts`, de HU-07.3 |
| `pnpm build` | compila |

## 3. Base — 21 de 21 en verde

| Paso | Resultado |
|---|---|
| `scripts/base/correr-validaciones.py` | **9 validaciones, todas sus filas OK** |
| `scripts/base/comprobar-estructura.py` | sin fallas (1 esquema · 8 tablas · 0 vistas · 6 funciones con privilegios del dueño) |
| `tests/base/prueba-scripts-base.py` | 30 de 30 |
| `tests/base/prueba-comprobacion-estructura.py` | 35 de 35 |
| `tests/base/prueba-validacion-organizacion.py` | 31 de 31 |
| `tests/base/prueba-acceso-organizacion.py` | 40 de 40 |
| `tests/base/prueba-usuario.py` | 43 de 43 |
| `tests/base/prueba-validacion-usuario.py` | 30 de 30 |
| `tests/base/prueba-sesion.py` | 24 de 24 |
| `tests/base/prueba-validacion-sesion.py` | 11 de 11 |
| `tests/base/prueba-aviso-modelo.py` | 56 de 56 |
| `tests/base/prueba-validacion-aviso-modelo.py` | 25 de 25 |
| `tests/base/prueba-validacion-vigencia-del-pase.py` | 8 de 8 |
| `tests/base/prueba-usuario-rol.py` | **78 de 78** (eran 74; los cuatro nuevos son N31, P26, N32 y P27, de D-118) |
| `tests/base/prueba-validacion-usuario-rol.py` | 42 de 42 |
| `tests/base/prueba-candados-concurrencia.py` | **3 de 3**, y también 3 de 3 bajo una espera de candado ajena (`H-5`) |
| `tests/base/prueba-datos-de-arranque.py` | 30 de 30 |
| `tests/base/prueba-autorizacion.py` | 9 de 9 |
| `tests/base/prueba-no-reportado.py` | 70 de 70 |
| `tests/base/prueba-matriz-permisos.py` | 79 de 79 |
| `tests/base/prueba-separacion-datos.py` | 71 de 71 |
| `pnpm vitest run tests/integration` con `CT_BASE_LOCAL=1` y `CT_INTEGRACION_EXIGIDA=1` | **14 de 14** en las dos suites |
| `scripts/comprobar-guardias-integracion.py` | las 2 suites ejecutaron su guardia y fallaron por ella |

---

## 4. Lo que esta corrida NO prueba

D-120 ya declara cuatro límites del paliativo —entorno limpio, independencia, el `--base` elegido a
mano y que nadie detiene la unión de forma automática—. A ellos se suman, para esta corrida en
concreto:

1. **La versión de Python no es la del ejecutor.** El `ci.yml` fija **3.12** y aquí corrió **3.9.6**
   (`python3 --version`, 01/12/2026). D-120 dice que el paliativo corre «bajo las versiones del
   ejecutor» y esta vez no se cumplió: 3.12 no está instalado en esta máquina. Las pruebas del
   harness nacieron en 3.9, así que su verde no sorprende; lo que **no** queda probado es que
   pasen en 3.12, que es lo que el fork corre. *No se instaló `python@3.12` a esta hora porque
   instalar software en la máquina no es parte de lo autorizado para este avance.*
   Node (**v26.5.0**) y pnpm (**11.13.1**) sí cumplen lo que el `ci.yml` pide.
2. **La comprobación de inmutabilidad corrió con un solo `--base`**, el de la rama de la entrega,
   que es el que corresponde a un empuje a una rama de tramo (D-97). El evento no se eligió solo:
   lo elegí yo, que es el tercer límite de D-120.
3. **Nada de esto prueba el tramo 8 completo.** HU-06.3 tiene construido solo su ajuste D-118;
   HU-07.3, solo las dos piezas que no tocan la base. Falta la operación de registro del aviso y
   falta la orquestación de la ejecución recurrente con su ruta protegida.
   ⚠️ **Y una prueba en verde de una pieza no dice nada de la que falta:** las 23 de
   `ejecucion.test.ts` cubren la rejilla y la credencial, no la clasificación organización por
   organización. Leer este verde como «HU-07.3 va bien» es el error que este repositorio ya midió
   en el tramo 7 — un conjunto de casos solo prueba lo que toca.
4. **Nada de esto ha pasado por el revisor adversarial.** La ronda del tramo 8 no se ha lanzado, y
   no debe lanzarse hasta que el tramo esté construido: D-74 da **una** ronda por tramo y las dos
   excepciones ya se gastaron en el tramo 7 (D-117 y D-121).
