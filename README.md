# SSV — Sistema de seguros médicos privados

Primer incremento académico de Arquitectura de Software. Monolito en capas, Node.js 22, Express, MongoDB y Mongoose; interfaz HTML/CSS/JS sin compilación. No es un sistema clínico de producción. Usar únicamente datos ficticios.

## Instalación

1. Instalar Node.js 22 o superior y MongoDB Community, o disponer de una instancia MongoDB accesible. Iniciar el servicio MongoDB. Opcionalmente, con Docker: `docker run -d --name ssv-mongo -p 127.0.0.1:27017:27017 mongo:8`.
2. Abrir una terminal en la carpeta SSV (donde se encuentra package.json).
3. Ejecutar `npm install`.
4. Copiar `.env.example` a `.env` (`Copy-Item .env.example .env` en PowerShell; `cp .env.example .env` en Linux/macOS). Escribir una contraseña de al menos ocho caracteres en `ADMIN_PASSWORD`. El correo inicial está en `ADMIN_EMAIL`. No publicar .env.
5. Ejecutar `npm start` y abrir http://localhost:3000. El administrador se crea al arrancar si no existe; cambiar ADMIN_PASSWORD después no modifica una cuenta existente.

MongoDB crea las colecciones e índices al inicio. La aplicación espera a que se inicialicen los índices antes de aceptar solicitudes. No es necesario crear las colecciones manualmente. Para MongoDB remoto, configurar MONGODB_URI con una base de datos y credenciales propias. El servidor HTTP escucha solo en localhost.

## Demostración de los cinco flujos

- Registrar un usuario ficticio desde el formulario, iniciar sesión y observar el estado pendiente.
- Cerrar sesión, entrar como administrador y aprobar la solicitud. Registrar una clínica con horario (por ejemplo 08:00–17:00), crear un especialista y asociarlo a esa clínica.
- Entrar como especialista con las credenciales creadas por el administrador. Registrar disponibilidad futura, dentro del mes actual, por ejemplo 09:00–11:00 con duración de 20 minutos. La fecha/hora elegida debe estar en el futuro.
- Entrar como usuario aprobado, presentar un comprobante ficticio PDF/PNG/JPEG de hasta 1 MB, con referencia y monto positivos. Entrar como administrador, descargar y revisar el comprobante y aprobarlo.
- Entrar como usuario, buscar turnos de la clínica y especialista en esa fecha y reservar uno. Comprobar que desaparece de la disponibilidad y que el especialista ve la cita. Intentar reservar sin cobertura, duplicar una referencia o registrar horarios superpuestos para comprobar errores.

## Decisiones y alcance

- Una cuenta por correo; cédula de afiliado única con validación de formato de diez dígitos (no se verifica identidad ni dígito de control). Contraseñas con hash scrypt asíncrono y sal aleatoria; sesiones opacas con hash y expiración de ocho horas. Los permisos se consultan en cada solicitud. No se implementan rate limiting, MFA, recuperación de contraseña ni despliegue público.
- Clínica como entidad, sin cuenta. Horario de apertura y cierre único diario para este incremento. Disponibilidad por fecha, sin recurrencia ni edición. Se permite trabajar en varias clínicas, pero no con intervalos superpuestos. Zona horaria Ecuador continental UTC-05.
- Pago mensual: un pago aprobado por afiliado y mes, referencia única, revisión manual. La cobertura habilita citas del mismo mes calendario; no se define prima contractual ni se integra banco. Se almacena el comprobante como data URL en MongoDB; la API valida el MIME declarado, el base64 y un máximo de 1 000 000 de bytes decodificados. No se inspecciona el contenido ni se valida el pago con el banco. Usar archivos de demostración.
- La búsqueda excluye los cruces tanto con el especialista consultado como con las citas del afiliado. Cada reserva se inserta con índices únicos multiclave por especialista/fecha/minuto y afiliado/fecha/minuto, que evitan solapamientos concurrentes sin transacciones. Cancelaciones y reprogramaciones quedan fuera de alcance.
- No se guardan historiales médicos ni datos clínicos reales en este incremento. No incluye edición/desactivación de clínicas, reportes, correo o diseño definitivo.

## Arquitectura

`public/` (vistas) → `presentation/routes` → `presentation/controllers` → `application/use-cases` → `persistence/repositories` → `persistence/models` → MongoDB.

`domain/rules.js` contiene reglas independientes de Express y Mongoose. La aplicación usa un repositorio recibido como argumento, lo que facilita pruebas con dobles. `src/app.js` compone las capas; `src/index.js` inicia la conexión y el servidor. Ningún controlador accede directamente a MongoDB. `docs/openapi.yaml` documenta las rutas HTTP, formatos, estados y ejemplos. `docs/bitacora.md` registra los incrementos.

## Pruebas

`npm test` ejecuta las pruebas unitarias con el ejecutor integrado de Node.js (alternativa a Vitest permitida por la consigna). No requiere MongoDB ni dependencias externas.

`npm run test:integration` ejecuta los cinco flujos HTTP, validaciones de rol, conflictos de agenda y persistencia tras reiniciar el servidor HTTP y reconectar MongoDB. Requiere `npm install`, `.env` y MongoDB activo. El servidor usa un puerto temporal y un reloj de negocio fijo, por lo que la prueba puede ejecutarse cualquier día del mes.

`npm run test:performance` comprueba el objetivo de registro: diez registros consecutivos, un cliente, MongoDB local o de prueba, API ya iniciada; mide cada solicitud HTTP hasta leer su respuesta y exige un máximo de 2000 ms. No mide la interfaz ni demuestra rendimiento bajo carga concurrente.

Para ambas suites con MongoDB, `TEST_MONGODB_URI` debe apuntar a una base exclusiva llamada `ssv_test`. **Se borran los registros de las colecciones del proyecto en esa base al iniciar y al finalizar.** Ejecutar las suites secuencialmente. Los resultados de la auditoría local están en [la bitácora](docs/bitacora.md).

## Entrega GitHub

Crear repositorio, revisar que `.env` no se incluya, subir los archivos y entregar enlace, rama y commit reales en Moodle. El ZIP no contiene historial Git ni credenciales reales. La bitácora debe continuar actualizándose con los resultados de la ejecución local y los commits efectivos.
