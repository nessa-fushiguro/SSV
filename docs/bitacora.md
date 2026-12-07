# Bitácora de incrementos — SSV

Versión inicial 0.1.0, preparada el 07/12/2026. Registro de construcción del prototipo, sin inventar commits ni ejecuciones externas.

| Fecha | Incremento / driver | Componentes | Pruebas y resultado | Pendiente |
|---|---|---|---|---|
| 07/12/2026 | 0 — Mantenibilidad y separación | src/app.js, src/index.js, presentation, persistence, package.json | Revisión de sintaxis JS | Instalar dependencias y arrancar MongoDB |
| 07/12/2026 | 1 — CU01, seguridad y registro ≤2 s | auth.js, rules.js, Account, Session, interfaz de acceso | Unitarias: registro pendiente, hash y autorización | Medir HTTP y comprobar persistencia |
| 07/12/2026 | 2 — CU02, integridad de red médica | operations.js, Clinic, Link, panel admin | Unitarias: alta, asociación y rol | Ejecutar integración y duplicados reales |
| 07/12/2026 | 3 — CU03, integridad de horarios | Schedule, addRange, panel especialista | Unitarias: intervalos, horarios ajenos y solapamiento | Comprobar actualización atómica en MongoDB |
| 07/12/2026 | 4 — CU04, pagos y autorización | Payment, submitPayment, reviewPayment, paneles | Unitarias: comprobante pendiente y acceso prohibido | Verificar índices y revisión HTTP |
| 07/12/2026 | 5 — CU05, disponibilidad e integridad | Appointment, available, book, paneles | Unitarias: rechazo sin cobertura; prueba concurrente escrita | Ejecutar integración real |
| 07/12/2026 | Documentación y reproducibilidad | README, OpenAPI, tests | Sintaxis JS y lectura YAML | Subir a GitHub y registrar commit real |

Los criterios de rendimiento, disponibilidad en producción y seguridad clínica completa no están certificados. Se eligió una política mensual provisional para conectar pagos y citas. No se implementa historial clínico en esta entrega.

## Auditoría local — 07/12/2026

- Entorno de verificación: Node.js 26.12.1, npm 11.20.0, Express 5.3.0, Mongoose 8.24.12, MongoDB 8.0.34 y Firefox 161.0 sin interfaz gráfica. Los datos ficticios se escribieron únicamente en `ssv_test`.
- CU01 y CU02: se confirmó el alta pendiente, la aprobación administrativa, el control de permisos, la unicidad de cédula y el alta y enlace de clínica y especialista. Se pasó scrypt al modo asíncrono conservando el formato de hashes existentes.
- CU03 y CU05: se comprobó que un horario concurrente superpuesto y una reserva simultánea producen un éxito y un conflicto. Se corrigieron la normalización de identificadores y la búsqueda de turnos que se cruzaban con una cita propia. El panel de búsqueda muestra especialistas asignados a la clínica elegida.
- CU04: la API aplica el límite al archivo decodificado, valida el base64 y exige montos de al menos un centavo con hasta dos decimales. Se comprobó la referencia única, el acceso administrativo al comprobante y la restricción de un pago aprobado por mes y afiliado.
- `npm test`: 10 pruebas aprobadas. `npm run test:integration`: 2 pruebas aprobadas; el flujo consulta la cita y el pago persistidos tras reiniciar HTTP y reconectar MongoDB. `npm run test:performance`: 10 altas HTTP secuenciales, entre 32,0 y 84,5 ms en la última ejecución (objetivo: máximo 2000 ms).
- `npm start` y prueba puntual en Firefox: solicitud y aprobación de afiliación, alta y asignación del especialista, configuración de horario, presentación y aprobación del pago, reserva y visualización de la cita por el especialista.
- `npm audit --omit=dev --audit-level=moderate`: 0 vulnerabilidades reportadas por el registro en esta ejecución.
