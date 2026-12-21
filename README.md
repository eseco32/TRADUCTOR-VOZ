# TRADUCTOR-VOZ 1.3

Traductor por voz y texto, pensado para Chrome en Android y Chrome/Edge en Windows. Aplicación web progresiva (PWA) con interfaz adaptable y lectura de traducciones.

## Cómo usar
1. Seleccioná el idioma de entrada y el de salida.
2. Escribí texto o tocá **Escuchar**, concedé permiso al micrófono si se solicita y hablá. La traducción se intenta automáticamente.
3. Tocá **Parar** para finalizar el reconocimiento. Si la traducción falla, tocá **Traducir / reintentar**.
4. **Leer** utiliza las voces disponibles en el navegador; **Copiar** copia o selecciona el texto de salida.

## Instalación
- En GitHub Pages, publicá todos los archivos de esta versión juntos desde la raíz de la rama elegida. La dirección habitual es https://eseco32.github.io/TRADUCTOR-VOZ/.
- Abrí la dirección con **HTTPS**. Si el navegador ofrece la instalación, el botón **Instalar aplicación** abre su diálogo nativo. En caso contrario, muestra instrucciones para instalar desde el menú.
- Android: Chrome → menú ⋮ → Instalar aplicación / Añadir a pantalla de inicio.
- Windows: Edge → menú ⋯ → Aplicaciones → Instalar este sitio como una aplicación. Chrome también dispone de opciones de instalación.
- Para probar localmente, desde esta carpeta ejecutá `python -m http.server 8000` y visitá `http://localhost:8000/`. No abras index.html con doble clic si querés probar el registro del Service Worker.

## Actualizaciones
El Service Worker funciona desde HTTPS o localhost. Si la versión 1.0 ya está instalada, cerrá todas las ventanas/pestañas del traductor y volvé a abrirlo para permitir que se active la nueva versión. Desde la versión 1.1 se muestra un aviso y se puede actualizar manualmente. Al recargar no se conserva el texto de la sesión. Para una publicación posterior, incrementá CACHE_NAME en sw.js y actualizá el rótulo de versión.

## Conexión y privacidad
La interfaz se guarda localmente. La versión 1.2 sustituye el servidor LibreTranslate por MyMemory (`https://api.mymemory.translated.net/get`). En modo automático se utiliza el motor local de Chrome si está disponible y listo; de lo contrario el texto se envía a MyMemory. Su API pública gratuita tiene una cuota anónima de 5.000 caracteres diarios, sujeta a sus condiciones y disponibilidad. El correo es opcional y solo se envía al servicio si el usuario lo guarda y activa. No se incluye ningún correo personal ni clave privada en el repositorio. Los textos largos se dividen en fragmentos UTF-8 y se guardan los resultados en memoria durante la sesión para evitar repetir consultas. Elegí En dispositivo y tocá Traducir / reintentar para intentar descargar un idioma en un navegador compatible. El reconocimiento de voz y la lectura dependen del navegador y del dispositivo.

## Nueva versión 1.3: MyMemory
- Abrí **Configurar correo para ampliar el límite gratuito**, debajo del traductor.
- Ingresá una dirección propia y seleccioná **Guardar y usar correo**. MyMemory anuncia 5.000 caracteres diarios anónimos y 50.000 con un correo válido; la aceptación y el límite efectivo dependen del servicio. No se requiere un pago.
- El correo se guarda en el almacenamiento local del navegador y se agrega a las consultas MyMemory mediante el parámetro `de`. No se publica en GitHub ni se usa en traducciones locales. **Quitar correo** lo elimina del almacenamiento si está disponible. En dispositivos compartidos, quitá el correo antes de dejar de usar la aplicación.
- Los idiomas y el motor elegidos se guardan en cada navegador. No se guardan de forma persistente las frases, traducciones ni audio.
- El contador es una **estimación local**, incluye los caracteres enviados o intentados al servidor (aunque falle la conexión) y no incluye traducciones locales, de mismo idioma o recuperadas de la caché. La fecha se reinicia al cambiar el día según la hora local. No es el saldo de MyMemory, no se sincroniza entre dispositivos y puede diferir del consumo real. Se avisa al llegar al 80% del límite anunciado, pero no se bloquean consultas por este contador.
- Documentación y límites: https://mymemory.translated.net/doc/usagelimits.php. Condiciones: https://mymemory.translated.net/terms-and-conditions.

## Cambios de la 1.2
- MyMemory reemplaza a LibreTranslate, que dejó de responder en la prueba del usuario.
- Motor de traducción local opcional en navegadores compatibles; modo automático que prefiere un idioma local ya listo.
- Manejo explícito de límites, fragmentos de texto largos y resultados de voz provisionales.
- Nueva versión del Service Worker para activar correctamente la actualización.

## Cambios de la 1.1
- Manifiesto con iconos PNG válidos 192, 512 y maskable, identidad estable y alcance relativo.
- Botón de instalación y ayuda integrada.
- Interfaz adaptable y estados de conectividad, voz y guardado offline.
- Escritura y traducción manual, reintentos, tiempos de espera y cancelación de peticiones obsoletas.
- Caché limitada a los recursos del traductor y actualizaciones controladas.

## Pruebas
Ejecutá `node tests/smoke.cjs` para verificar el manifiesto, dimensiones de iconos, eventos de instalación, traducción/reintentos con respuestas simuladas, correo opcional, preferencias locales, contador y la lógica de caché. Las pruebas son simuladas; la disponibilidad de MyMemory y del motor local depende de la conexión y el navegador. La instalación real y el acceso al micrófono y servicios deben probarse en cada dispositivo.
