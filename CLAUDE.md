# TakumiWeb — reglas del proyecto

SvelteKit (adapter-node) + PostgreSQL. Web, panel de admin y API de Takumi Launcher. Detalles en `README.md`,
`docs/launcher-integration.md` (contrato con el launcher) y `docs/DEPLOY.md` (producción).

**Cada push a `main` despliega en producción** (`.github/workflows/deploy.yml`). Nunca hagas push directo a `main`:
rama + PR, y que pase el CI antes del merge.

## Producción condiciona cualquier cambio

El VPS tiene 1 vCPU y 2 GB de RAM. La app corre con `mem_limit: 768m` y PostgreSQL con `384m`, detrás de Caddy, con
`cap_drop: ALL` y sin puertos publicados. El VPS no compila nada: solo hace `docker compose pull && up -d` de la
imagen que publica GitHub Actions en `ghcr.io/alonex15/takumiweb`.

Antes de dar por terminado un cambio, comprueba que respeta todas estas reglas:

### Memoria y cuerpos de petición
- Nunca leas un cuerpo grande entero en memoria (`request.formData()`, `.json()`, `.arrayBuffer()`, `.text()`).
  `BODY_SIZE_LIMIT=600M` existe solo para la subida de archivos de instancia, que va por streaming
  (`putStream` en `src/lib/server/instances/storage.ts`).
- `src/hooks.server.ts` limita a 8 MB cualquier otra petición. Una ruta nueva que reciba archivos grandes debe usar
  `putStream` **y** añadirse a `STREAMED_UPLOADS` en ese fichero. No subas el límite general.
- Nada de cachés en memoria sin tope ni de procesar ficheros grandes enteros en memoria (zip, imágenes enormes…).
- Nada de servicios nuevos (Redis, colas, workers) ni dependencias pesadas.

### Dominio y URL
- El dominio solo vive en la variable `ORIGIN` (hoy `https://takumilabs.org`, en el futuro `https://takumimc.com`).
  Nunca escribas el dominio ni URL absolutas del sitio en el código. Usa `event.url.origin` o rutas relativas.
- Las cookies no llevan `Domain`: valen solo para el host actual.
- La cookie de sesión solo se lee y se escribe con `src/lib/server/session-cookie.ts`. Nunca se escribe en respuestas
  que una caché compartida pueda guardar (`cache-control: public`): una ruta así fuera de `/api` va en `PUBLIC_FILES`
  (`src/hooks.server.ts`).
- La web solo usa cookies necesarias, y el aviso solo informa. Una cookie nueva se añade a la política de cookies
  (`src/lib/server/legal/{es,en}/cookies.md`). Una que no sea necesaria (analítica, publicidad…) exige pedir
  consentimiento antes de guardarla. Si cambian los datos que se guardan, actualiza también `privacidad.md`.
- Solo puede haber referencias literales al dominio en la documentación y en `.env.example`.

### Base de datos y migraciones
- En producción `DATABASE_URL` es obligatoria. PGlite solo existe en desarrollo: impórtalo solo de forma dinámica y
  solo en la rama de desarrollo de `src/lib/server/db/index.ts`. El Dockerfile lo borra de la imagen.
- Las migraciones se generan con `pnpm db:generate` y se aplican al arrancar, bajo un *advisory lock*. Deben ser
  rápidas (el healthcheck da 60 s de margen al arrancar). Mejor si son aditivas (añadir tablas o columnas), para que el
  rollback a una imagen anterior siga funcionando. Una migración que borre o renombre algo necesita un plan de backup.
- El pool es pequeño (`DATABASE_POOL_SIZE`, 5 por defecto). No abras conexiones fuera de `db`.
- **Nunca metas un `Date` directamente en un fragmento `sql`…``** (p. ej. `` sql`… > ${fecha}` ``): con postgres-js llega
  como `Date.toString()` y PostgreSQL da error 500. Compara con la columna (`gt(tabla.columna, fecha)`, también dentro
  de `sql`…``) o usa `fecha.toISOString()`. Los tests usan PGlite, que sí lo acepta, así que no lo detectan.

### Contenedor
- La app corre como `node`, sin capacidades. No uses `chown`, `setuid`, puertos <1024 ni nada que necesite root.
- Solo se escribe en `STORAGE_DIR` (`/app/data/storage`, volumen persistente) y en `/tmp`. El resto de la imagen se
  trata como de solo lectura.
- Logs solo por stdout/stderr (`console.*`). Nada de ficheros de log.
- Los timers en segundo plano van con `.unref()`. Una tarea larga debe tolerar SIGTERM: el apagado espera como mucho
  `SHUTDOWN_TIMEOUT=25` s y después se cierra el pool.

### Dependencias e imagen
- `dependencies` = solo lo que el servidor necesita en ejecución. Lo que solo usa el navegador (three, gsap,
  skinview3d…) va en `devDependencies`: Vite lo empaqueta y así no entra en la imagen.
- La versión de pnpm sale de `packageManager` en `package.json`. La imagen la instala con Corepack y los workflows la
  leen de ahí. No pongas `version:` en `pnpm/action-setup`.
- En el `Dockerfile`, la etapa de runtime (`alpine:X`) copia el binario de `node:22-alpineX`. Actualiza las dos
  versiones de Alpine a la vez y cambia de major de Node a propósito (Dependabot ignora esas majors).

### Configuración y secretos
- **El repositorio es público.** Ningún secreto ni valor real en el repositorio, y tampoco datos de la infraestructura
  que no estén ya en el código: IP o nombre del VPS, puerto SSH, versión del sistema, usuarios, rutas de copias.
  Los secretos viven en `/srv/apps/takumiweb/.env` en el VPS.
- Una variable de entorno nueva se añade en **todos** estos sitios:
  - `.env.example`
  - la tabla de `README.md`
  - `docs/DEPLOY.md` §3
  - `deploy/compose.prod.yml`
- **`deploy/compose.prod.yml` no se despliega solo.** Si lo cambias, hay que copiarlo a mano a
  `/srv/apps/takumiweb/compose.yml` en el VPS (y añadir en `.env` lo que haga falta) **antes** del merge que dependa
  de ello. Dilo en la descripción de la PR.
- `MANIFEST_SIGNING_KEY` no cambia nunca: los launchers publicados llevan su clave pública.
- `TOTP_ENCRYPTION_KEY` tampoco cambia: si se pierde, nadie con 2FA puede entrar hasta resetearlo.
- En producción no se pasan `ADMIN_*`: el primer admin se registra en la web y se asciende por SQL
  (`docs/DEPLOY.md` §11). No vuelvas a meter contraseñas en el entorno.
- `ADDRESS_HEADER=X-Forwarded-For` y `XFF_DEPTH=1` (solo Caddy delante). Si se pone Cloudflare delante, `XFF_DEPTH=2`.

### Autenticación y verificación en dos pasos (2FA)
- Todo punto de entrada que acepte una contraseña debe exigir después el segundo factor si la cuenta tiene 2FA
  (`verifySecondFactor` en `src/lib/server/two-factor/`). Hoy son `/login` (→ `/login/verificacion`) y
  `POST /api/launcher/login` (campo `code`).
- Los poderes de editor y admin exigen 2FA. Usa `requireUser(event, 'editor' | 'admin')`, que ya lo comprueba. Si
  un privilegio depende del rol fuera de ese guard (como en `instances/access.ts`), compruébalo también con
  `event.locals.twoFactor`.
- Los secretos TOTP van cifrados (`two-factor/secret-box.ts`) y los códigos de recuperación, hasheados. No los
  registres en logs ni los devuelvas por la API.

### Contrato con el launcher y los mods
- No cambies rutas, métodos ni formato de petición o respuesta de `/api/launcher/*`, `/api/news`, `/api/releases*`,
  `/api/health`, `/api/gate/*` (Takumi Gate) ni `/api/skins/*` (mod de skins). Hay launchers y servidores ya
  publicados que dependen de ellos.
- Tras la migración a takumimc.com, `takumilabs.org/api/*` seguirá llegando a esta app. Por eso `/api/*` no debe
  depender del host de la petición.

### Buscadores (SEO)
- Toda página pública usa `<Seo>` (`src/lib/components/Seo.svelte`) con su título y descripción, y se añade a
  `INDEXABLE_ROUTES` (`src/lib/seo.ts`) y a `src/routes/sitemap.xml`. Cualquier otra ruta responde con
  `X-Robots-Tag: noindex`, así que una página privada nueva queda fuera de los buscadores sin hacer nada.
- No cambies las URL públicas (`/noticias/…`, `/guias/…`, `/descargas`): están indexadas. Si hace falta, redirige
  con 308 desde la antigua.

## Verificación antes de abrir o fusionar una PR

```bash
pnpm install --frozen-lockfile && pnpm check && pnpm test && pnpm build
docker build -t takumiweb:test .          # si cambian Dockerfile, dependencias, arranque o migraciones
```

Si el cambio toca el arranque, las migraciones, el apagado, la memoria o `compose.prod.yml`, pruébalo también con
`deploy/compose.prod.yml` en local, como se explica en `docs/DEPLOY.md` §10.

## Idiomas (i18n)
- La web pública y la cuenta están en español (raíz) e inglés (`/en/…`). `reroute` (`src/hooks.ts`) sirve `/en/x`
  con la misma ruta que `/x`; el idioma sale de la URL (`i18n.locale` en componentes, `event.locals.locale` en el
  servidor). Detalles en `src/lib/i18n/`.
- Un texto nuevo de la interfaz va en `src/lib/i18n/es.ts` **y** en `en.ts` (el tipo obliga a que coincidan). Nada de
  textos sueltos en los componentes de las páginas traducidas.
- Enlaces y redirecciones internas con `i18n.path('/x')` o `localizePath('/x', locale)`, nunca `'/x'` a pelo.
- El servidor sigue escribiendo sus mensajes en español (los comparte con el launcher). Si una página traducida muestra
  uno nuevo, añade su inglés en `src/lib/i18n/server-messages.ts` y muéstralo con `i18n.server(...)`.
- Una página pública nueva necesita sus textos en los dos idiomas y su URL `/en` en `sitemap.xml`. Las guías tienen
  un slug por idioma. Las noticias solo existen en español: su canónica es la página en español.
- `/api`, `robots.txt`, `sitemap.xml`, el RSS, las descargas, `/admin` e `/instancias` no existen bajo `/en`
  (`UNPREFIXED` en `src/lib/i18n/core.ts`). El panel y las instancias siguen solo en español de momento.

## Convenciones
- Textos de la interfaz en `src/lib/i18n/` (español e inglés); los del panel de admin y las instancias, en español.
  Código, nombres e identificadores en inglés.
- Mensajes de log del servidor con el prefijo `[takumi]`.
