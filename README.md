# TRADUCTOR-VOZ 1.2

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
El Service Worker funciona desde HTTPS o localhost. Si la versión 1.0 ya está instalada, cerrá todas las ventanas/pestañas del traductor y volvé a abrirlo para permitir que se active la nueva versión. En futuras actualizaciones la versión 1.1 muestra un aviso y permite actualizar manualmente. Al recargar no se conserva el texto de la sesión. Para una publicación posterior, incrementá CACHE_NAME en sw.js y actualizá el rótulo de versión.

## Conexión y privacidad
La interfaz se guarda localmente. La versión 1.2 sustituye el servidor LibreTranslate por MyMemory (`https://api.mymemory.translated.net/get`). En modo automático se utiliza el motor local de Chrome si está disponible y listo; de lo contrario el texto se envía a MyMemory. Su API pública gratuita tiene una cuota anónima de 5.000 caracteres diarios, sujeta a sus condiciones y disponibilidad. No se incluye correo ni clave privada. Los textos largos se dividen en fragmentos UTF-8 y se guardan los resultados en memoria durante la sesión para evitar repetir consultas. Elegí En dispositivo y tocá Traducir / reintentar para intentar descargar un idioma en un navegador compatible. El reconocimiento de voz y la lectura dependen del navegador y del dispositivo.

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
Ejecutá `node tests/smoke.cjs` para verificar el manifiesto, dimensiones de iconos, eventos de instalación, traducción/reintentos con respuestas simuladas y la lógica de caché. Las pruebas son simuladas; la disponibilidad de MyMemory y del motor local depende de la conexión y el navegador. La instalación real y el acceso al micrófono y servicios deben probarse en cada dispositivo.
