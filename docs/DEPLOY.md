# Despliegue en producción

Cómo se despliega TakumiWeb en el VPS: arquitectura, configuración, despliegue, rollback, copias de seguridad,
migración de dominio y qué tener en cuenta al cambiar el repositorio ([§10](#10-cambios-en-el-repositorio)).

- VPS: Ubuntu 26.04, 1 vCPU, 2 GB de RAM (+2 GB de swap), 60 GB NVMe.
- Dominio actual: `https://takumilabs.org`. Futuro: `https://takumimc.com` (ver [§9](#9-migración-de-dominio-a-takumimccom)).
- El dominio solo se configura en `ORIGIN`. Ni el código ni las cookies lo llevan escrito.

## 1. Arquitectura

```
                Internet (443)
                      │
          ┌───────────▼───────────┐
          │         Caddy         │  TLS, añade X-Forwarded-For
          └───────────┬───────────┘
                      │ red Docker "web" (externa, compartida con Caddy)
          ┌───────────▼───────────┐
          │  takumiweb  :3000     │  SvelteKit (Node 22), usuario node, cap_drop ALL,
          │  mem_limit 768m       │  sin puertos publicados
          └───────────┬───────────┘  volumen storage → /app/data/storage
                      │ red Docker "interno" (internal: true, sin salida a Internet)
          ┌───────────▼───────────┐
          │  takumiweb-db  :5432  │  PostgreSQL 17 (postgres:17-alpine)
          │  mem_limit 384m       │  volumen pgdata
          └───────────────────────┘
```

- **Caddy** es el único proxy. Termina TLS y reenvía a `takumiweb:3000`. No forma parte de este proyecto de Compose.
- **takumiweb** ejecuta la imagen `ghcr.io/alonex15/takumiweb`. Al arrancar espera a PostgreSQL (hasta 60 s), aplica
  las migraciones pendientes con un *advisory lock* (seguro aunque arranquen dos instancias o se reinicie a mitad) y
  crea el primer administrador si no hay ninguno. Escribe sus logs solo por stdout/stderr (`docker logs takumiweb`).
- **takumiweb-db** solo está en la red `interno`: no es accesible desde Internet ni desde Caddy.
- En el VPS **no se compila nada**. GitHub Actions construye la imagen y el servidor solo hace `pull`.

| Fichero | Uso |
| --- | --- |
| [`deploy/compose.prod.yml`](../deploy/compose.prod.yml) | Copia exacta de `/srv/apps/takumiweb/compose.yml` en el VPS |
| [`docker-compose.yml`](../docker-compose.yml) | Solo para desarrollo y pruebas en local (compila la imagen, publica en `127.0.0.1:3000`) |
| [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) | Tests → imagen en ghcr.io → despliegue por SSH → comprobación de `/api/health` |
| [`Dockerfile`](../Dockerfile) | Imagen de producción (multi-stage, ~215 MB) |

Los nombres reales de las redes y volúmenes llevan delante el nombre del proyecto de Compose, que es el de la carpeta
(`takumiweb`): `takumiweb_interno`, `takumiweb_pgdata` y `takumiweb_storage`. La red `web` es externa y conserva su
nombre.

## 2. Preparación del VPS (una sola vez)

```bash
# Red compartida con Caddy (si no existe ya)
docker network create web

# Carpeta de la app, propiedad del usuario deploy
sudo install -d -o deploy -g deploy -m 750 /srv/apps/takumiweb
# Copia deploy/compose.prod.yml del repositorio como /srv/apps/takumiweb/compose.yml
# Crea /srv/apps/takumiweb/.env (ver §3). Solo deploy puede leerlo (el forced command corre como deploy):
sudo chown deploy:deploy /srv/apps/takumiweb/.env && sudo chmod 600 /srv/apps/takumiweb/.env
```

**Imagen en ghcr.io.** La primera vez que el workflow publica la imagen, GitHub crea el paquete `takumiweb` como
**privado**. Hay dos opciones:

- Hacerlo público: *GitHub → tu perfil → Packages → takumiweb → Package settings → Change visibility → Public*. El
  código ya es público, así que la imagen no expone nada nuevo (no lleva secretos).
- Mantenerlo privado e iniciar sesión **una vez** en el VPS como el usuario `deploy`, con un *personal access token
  (classic)* que solo tenga `read:packages`:
  `echo <token> | docker login ghcr.io -u AloneX15 --password-stdin`

Caddy tiene que estar en la red `web` (en su propio `compose.yml`: `networks: [web]` con `web: { external: true }`).
Ningún otro contenedor que no sea de confianza debería estar en esa red: cualquiera que llegue a `takumiweb:3000`
sin pasar por Caddy podría falsear `X-Forwarded-For`.

## 3. Variables de entorno

Los secretos viven solo en `/srv/apps/takumiweb/.env`. Nunca van al repositorio. Docker Compose usa ese fichero para
sustituir las `${VARIABLES}` de `compose.yml`, y cada contenedor recibe solo las que necesita.

### En `.env` (secretos y valores de este servidor)

| Variable | Obligatoria | Qué es | Cómo se genera |
| --- | --- | --- | --- |
| `POSTGRES_PASSWORD` | Sí | Contraseña de PostgreSQL. La usa el contenedor `db` y forma parte de `DATABASE_URL` | `openssl rand -hex 32` (hexadecimal: va dentro de una URL y no hay que escapar nada) |
| `ORIGIN` | Sí | URL pública del sitio, p. ej. `https://takumilabs.org`. La única referencia al dominio. Sirve para la protección CSRF de los formularios y para las URL absolutas de la API. Tiene que ser `https` | — |
| `RELEASE_API_TOKEN` | Sí | Secreto con el que el workflow de releases del launcher publica versiones (`POST /api/releases`). El mismo valor va en el secreto `TAKUMI_RELEASE_TOKEN` del repo del launcher | `openssl rand -base64 32 \| tr '+/' '-_' \| tr -d '='` |
| `MANIFEST_SIGNING_KEY` | Sí | Clave privada Ed25519 (PKCS#8 DER en base64) que firma los manifiestos de las instancias privadas | `openssl genpkey -algorithm ed25519 -outform DER \| base64 -w0` o `node -e "console.log(require('crypto').generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'der'}).toString('base64'))"` |
| `ADMIN_USERNAME` | Primer arranque | Usuario del primer administrador (por defecto `admin`) | — |
| `ADMIN_EMAIL` | Primer arranque | Correo del primer administrador (por defecto `admin@<host de ORIGIN>`) | — |
| `ADMIN_PASSWORD` | Primer arranque | Contraseña del primer administrador (mínimo 8 caracteres). Solo se usa mientras no exista ningún admin; después puedes quitarla de `.env` | `openssl rand -base64 18` |
| `SUPPORT_EMAIL` | No | Correo de soporte que ven los usuarios que borran su cuenta | — |
| `TAKUMIWEB_TAG` | No | Etiqueta de la imagen. Vacío = `latest`. Solo para rollback (§6) | — |

> [!WARNING]
> **`MANIFEST_SIGNING_KEY` no debe cambiar nunca.** El launcher lleva compilada la clave pública correspondiente
> (`TAKUMI_MANIFEST_PUBKEY`) y rechaza cualquier manifiesto que no verifique con ella. Si la cambias, ningún launcher
> publicado podrá abrir las instancias privadas hasta que se publique un launcher nuevo con la clave pública nueva.
> Guárdala en un gestor de contraseñas además de en `.env`. La clave pública que hay que poner en el launcher se
> obtiene en `GET /api/launcher/manifest-key` (`{ "public_key": "…" }`).

### Fijas en `compose.yml` (no van en `.env`)

| Variable | Valor | Motivo |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://takumi:${POSTGRES_PASSWORD}@db:5432/takumi` | En producción es obligatoria: sin ella la app no arranca (nunca usa la base de datos embebida) |
| `DATABASE_POOL_SIZE` | `5` | Conexiones a PostgreSQL. Suficiente para 1 vCPU |
| `STORAGE_DIR` | `/app/data/storage` | Ficheros de las instancias y skins (volumen `storage`) |
| `BODY_SIZE_LIMIT` | `600M` | Tamaño máximo de una subida de archivo de instancia (va por streaming al disco). El resto de peticiones están limitadas a 8 MB por la propia app |
| `ADDRESS_HEADER` / `XFF_DEPTH` | `X-Forwarded-For` / `1` | IP real del cliente para el rate limiting (ver más abajo) |
| `SHUTDOWN_TIMEOUT` | `25` | Segundos que espera a las peticiones en curso tras `SIGTERM` (Docker da 30: `stop_grace_period`) |
| `NODE_OPTIONS` | `--max-old-space-size=384` | Heap de V8 acotado para dejar margen dentro de los 768 MB |

**IP real del cliente.** Caddy descarta el `X-Forwarded-For` que manda el cliente y pone la IP real, así que hay
exactamente un proxy de confianza: `XFF_DEPTH=1`. **Si algún día se pone Cloudflare (u otro proxy) delante de Caddy,
hay que subir `XFF_DEPTH` a `2`** y configurar en Caddy `trusted_proxies` con los rangos de Cloudflare. Si no, todos
los usuarios compartirían la IP del proxy en el rate limiting del inicio de sesión.

## 4. GitHub: secretos y variables

En *Settings → Secrets and variables → Actions* del repositorio:

| Nombre | Tipo | Valor |
| --- | --- | --- |
| `VPS_HOST` | Secreto | IP o nombre del VPS |
| `VPS_SSH_PORT` | **Variable** (no secreto) | Puerto SSH del VPS: `2222`. Si no está definida, se usa 22 |
| `VPS_SSH_KEY` | Secreto | Clave privada SSH del usuario `deploy` (la que tiene el *forced command* en `authorized_keys`) |
| `VPS_KNOWN_HOSTS` | Secreto | Línea de `known_hosts` del VPS. Obtenla con `ssh-keyscan -p <VPS_SSH_PORT> -t ed25519 <VPS_HOST>`. Con un puerto distinto de 22 la línea empieza por `[host]:puerto`; sin ese formato falla la verificación de la clave del host. Comprueba que la huella coincide con la del servidor (`ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`, ejecutado en el VPS) |
| `PUBLIC_URL` | **Variable** (no secreto) | URL pública, p. ej. `https://takumilabs.org`. El workflow comprueba `PUBLIC_URL/api/health` tras desplegar |

`GITHUB_TOKEN` (automático) basta para publicar en ghcr.io: el workflow pide `packages: write` solo en el job de la
imagen.

## 5. Cómo se despliega

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) se ejecuta en cada push a `main`, a mano
(*Actions → Deploy → Run workflow*) y cada lunes (para recoger los parches de seguridad de las imágenes base):

1. `pnpm check` y `pnpm test`. Si fallan, no se construye ni se despliega nada.
2. Construye la imagen con Buildx (`pull: true`, caché de GitHub Actions) y la publica como
   `ghcr.io/alonex15/takumiweb:latest` y `ghcr.io/alonex15/takumiweb:<sha del commit>`.
3. `ssh -p VPS_SSH_PORT deploy@VPS_HOST takumiweb`. El *forced command* del servidor ejecuta
   `docker compose pull && docker compose up -d` en `/srv/apps/takumiweb`.
4. Comprueba `PUBLIC_URL/api/health` durante 3 minutos como máximo; si no responde 200, el workflow falla.

Nunca hay dos despliegues a la vez (`concurrency`): uno nuevo espera a que termine el anterior.

Las pull requests pasan por [`ci.yml`](../.github/workflows/ci.yml) (check, test, build e imagen de Docker), que
no publica ni despliega nada.

**Comprobar el estado en el VPS:**

```bash
cd /srv/apps/takumiweb
docker compose ps                 # takumiweb y takumiweb-db deben estar "healthy"
docker compose logs -f --tail 100 web
docker stats --no-stream takumiweb takumiweb-db
```

`/api/health` responde `200 {"ok":true}` si la app responde y PostgreSQL contesta a `SELECT 1` en menos de 2 s, y
`503 {"ok":false}` en caso contrario. Docker lo usa como *healthcheck* del contenedor.

## 6. Rollback a una versión concreta

Cada despliegue deja en ghcr.io una imagen con el `sha` completo del commit (los ves en *Packages → takumiweb* o en
el historial de *Actions*).

```bash
cd /srv/apps/takumiweb
echo 'TAKUMIWEB_TAG=<sha completo del commit>' >> .env
docker compose pull web && docker compose up -d web
```

Mientras `TAKUMIWEB_TAG` esté en `.env`, los despliegues siguientes (incluido el semanal) siguen usando esa imagen.
Para volver a la normalidad, borra la línea de `.env` y ejecuta otra vez `docker compose pull web && docker compose up -d web`
(o lanza el workflow *Deploy*).

> [!CAUTION]
> Las migraciones solo van hacia delante. Volver a una imagen anterior a una migración deja esa versión trabajando con
> un esquema más nuevo. Suele funcionar si la migración solo añadió tablas o columnas, pero si la migración borró o
> renombró algo, restaura también la copia de PostgreSQL de antes del despliegue (§7).

La alternativa sin tocar el servidor: `git revert` del commit en `main` y push. El workflow despliega el revert.

## 7. Copias de seguridad y restauración

Hay que guardar tres cosas: la base de datos, el volumen `storage` y el fichero `.env` (sobre todo
`MANIFEST_SIGNING_KEY`). Guarda las copias fuera del VPS.

### PostgreSQL

```bash
# Copia (SQL comprimido). --clean --if-exists permite restaurarla sobre una base de datos existente.
docker exec takumiweb-db pg_dump -U takumi -d takumi --clean --if-exists | gzip > takumi-db-$(date +%F).sql.gz

# Restauración: para la web, restaura y vuelve a arrancarla
cd /srv/apps/takumiweb
docker compose stop web
gunzip -c takumi-db-AAAA-MM-DD.sql.gz | docker exec -i takumiweb-db psql -U takumi -d takumi -v ON_ERROR_STOP=1
docker compose start web
```

### Volumen `storage` (archivos de instancias y skins)

```bash
# Copia (en caliente: los objetos se escriben en tmp/ y se mueven con rename, nunca a medias)
docker run --rm -v takumiweb_storage:/data:ro -v "$PWD":/backup alpine \
  tar czf /backup/takumi-storage-$(date +%F).tar.gz -C /data objects

# Restauración
cd /srv/apps/takumiweb
docker compose stop web
docker run --rm -v takumiweb_storage:/data -v "$PWD":/backup alpine \
  sh -c 'tar xzf /backup/takumi-storage-AAAA-MM-DD.tar.gz -C /data && chown -R 1000:1000 /data'
docker compose start web
```

Los ficheros se guardan por su SHA-256 y no se modifican nunca, así que una copia incremental (`rsync` del directorio
del volumen, `/var/lib/docker/volumes/takumiweb_storage/_data`) también sirve.

Ejemplo de cron diario a las 04:00 (como root, conservando 14 días):

```cron
0 4 * * * cd /srv/backups/takumiweb && docker exec takumiweb-db pg_dump -U takumi -d takumi --clean --if-exists | gzip > db-$(date +\%F).sql.gz && find . -name 'db-*.sql.gz' -mtime +14 -delete
```

## 8. Caddyfile

En el `Caddyfile` de Caddy (contenedor en la red `web`):

```caddyfile
takumilabs.org {
	encode zstd gzip
	reverse_proxy takumiweb:3000
}
```

- Caddy obtiene y renueva el certificado solo.
- `reverse_proxy` pone `X-Forwarded-For` con la IP real del cliente (descarta la que mande el cliente), y
  `X-Forwarded-Proto`/`X-Forwarded-Host`. La app usa `ORIGIN` para su URL, no esas cabeceras.
- No hace falta subir ningún límite: Caddy no limita el tamaño del cuerpo y las subidas de hasta 600 MB pasan por
  streaming.

## 9. Migración de dominio a takumimc.com

`takumilabs.org` se reutilizará para otra cosa, pero `/api/*` seguirá llegando a esta app durante un tiempo para
los launchers antiguos (y para Takumi Gate y el mod de skins, que usan la URL con la que se configuraron).

**Antes del cambio**

- [ ] DNS de `takumimc.com` (A/AAAA) apuntando al VPS.
- [ ] Copia de seguridad de PostgreSQL y de `storage` (§7).

**El cambio**

- [ ] Caddyfile:

  ```caddyfile
  takumimc.com {
  	encode zstd gzip
  	reverse_proxy takumiweb:3000
  }

  takumilabs.org {
  	# Launchers antiguos, Takumi Gate y el mod de skins: la API sigue funcionando en el dominio viejo.
  	handle /api/* {
  		reverse_proxy takumiweb:3000
  	}
  	# Todo lo demás (web, /descargas, enlaces de invitación /i/…) va al dominio nuevo.
  	handle {
  		redir https://takumimc.com{uri} 308
  	}
  }
  ```

  Recarga Caddy (`docker exec <contenedor de caddy> caddy reload --config /etc/caddy/Caddyfile`).
- [ ] En `/srv/apps/takumiweb/.env`: `ORIGIN=https://takumimc.com` (y `ADMIN_EMAIL`/`SUPPORT_EMAIL` si usan el dominio
  viejo). Aplica con `docker compose up -d web` (Compose recrea el contenedor al cambiar el entorno).
- [ ] Variable de GitHub `PUBLIC_URL=https://takumimc.com`.

**Efectos en cookies y sesiones**

- La cookie de sesión (`takumi_session`) no lleva `Domain`: vale solo para el host que la creó. El navegador no la
  envía a `takumimc.com`, así que **todos los usuarios de la web tendrán que volver a iniciar sesión** una vez. Es lo
  esperado y no hay forma segura de evitarlo.
- Las sesiones del launcher son tokens `Bearer`, no cookies: siguen valiendo con cualquiera de los dos dominios.
- Las sesiones web antiguas siguen siendo válidas en la base de datos hasta 30 días, y los navegadores seguirían
  enviando esa cookie a lo que se ponga después en `takumilabs.org`. **Antes de reutilizar `takumilabs.org` para otra
  cosa, invalida las sesiones web:**
  `docker exec takumiweb-db psql -U takumi -d takumi -c "delete from sessions where kind = 'web'"`
- La protección CSRF de los formularios compara la cabecera `Origin` con `ORIGIN`. Después del cambio, un formulario
  enviado desde una pestaña antigua de `takumilabs.org` se rechaza (403); basta con recargar. La API del launcher
  (JSON con `Bearer`) no se ve afectada.
- Las URL absolutas que devuelve la API (`/api/news` → `url`, `/api/releases/latest` → `download_url`, `page_url`)
  pasan a usar `takumimc.com` también para los launchers antiguos que llamen por `takumilabs.org`.

**Launcher y mods**

- [ ] Repo del launcher → secreto `TAKUMI_WEB_URL=https://takumimc.com`, y cambiar el valor por defecto
  `https://takumilabs.org` del código si lo hay (ver [launcher-integration.md §5](launcher-integration.md#5-pointing-the-launcher-at-another-server)).
  Publicar una versión nueva para que los launchers dejen de usar el dominio viejo.
- [ ] Comprobar que los launchers antiguos aceptan abrir/descargar desde `takumimc.com` las URL absolutas que ahora
  devuelve la API (solo exigen `https`, según launcher-integration.md §5, pero conviene probarlo con una versión
  publicada antes de reutilizar el dominio).
- [ ] `TAKUMI_MANIFEST_PUBKEY` **no cambia** (la clave de firma es la misma).
- [ ] El workflow de releases del launcher (`POST {TAKUMI_WEB_URL}/api/releases`) usa el secreto anterior.
- [ ] Servidores de evento con Takumi Gate: el `api_url` de su configuración apunta al dominio viejo. Sigue
  funcionando mientras `takumilabs.org/api/*` llegue a esta app; actualízalo en los servidores activos (la página de
  ajustes de la instancia ya genera la configuración con el dominio nuevo).
- [ ] Mod de skins: recibe la URL del launcher (`TAKUMI_WEB_URL`); se actualiza solo con el launcher nuevo.
- [ ] Noticias con enlaces absolutos a `takumilabs.org` en su Markdown: revisarlas en el panel de admin.

**Cuando ya no queden launchers antiguos**

- [ ] Invalidar las sesiones web antiguas (ver arriba) y quitar el bloque `handle /api/*` de `takumilabs.org`.

## 10. Cambios en el repositorio

**Cada push a `main` despliega en producción.** Trabaja siempre en una rama y fusiona por pull request cuando el
CI esté en verde. Las reglas que impone el VPS (memoria, cuerpos de petición, dominio, migraciones, contenedor sin
privilegios, dependencias, variables de entorno y contrato con el launcher) están en
[`CLAUDE.md`](../CLAUDE.md), en la raíz. Las pull requests las repasan con la checklist de
[`.github/pull_request_template.md`](../.github/pull_request_template.md).

Las que más se olvidan:

- **`deploy/compose.prod.yml` no se despliega solo.** El servidor usa su copia en `/srv/apps/takumiweb/compose.yml`.
  Si la PR la cambia, cópiala al VPS (y añade en `.env` las variables nuevas) **antes** del merge.
- Una variable nueva va en `.env.example`, en el README, en §3 de este documento y en `compose.prod.yml`.
- Cualquier ruta que reciba archivos de más de 8 MB debe ir por streaming y estar en `STREAMED_UPLOADS`
  (`src/hooks.server.ts`).
- El dominio solo se escribe en `ORIGIN`.

### Probar el compose de producción en local

Para cambios en el arranque, las migraciones, el apagado, la memoria o `compose.prod.yml`:

```bash
docker build -t ghcr.io/alonex15/takumiweb:localtest .
mkdir -p /tmp/takumiweb-prueba && cp deploy/compose.prod.yml /tmp/takumiweb-prueba/compose.yml
cd /tmp/takumiweb-prueba
cat > .env <<'ENV'
POSTGRES_PASSWORD=prueba-local
ORIGIN=https://takumiweb.test
ADMIN_PASSWORD=prueba-local-123
RELEASE_API_TOKEN=prueba
MANIFEST_SIGNING_KEY=<clave de prueba generada como en §3, nunca la de producción>
TAKUMIWEB_TAG=localtest
ENV
docker network create web
docker compose up -d --pull never

# Desde la red web, como haría Caddy:
docker run --rm --network web curlimages/curl -s http://takumiweb:3000/api/health   # {"ok":true}
docker stop takumiweb-db && docker run --rm --network web curlimages/curl -s -o /dev/null -w '%{http_code}' http://takumiweb:3000/api/health   # 503
docker start takumiweb-db
docker stats --no-stream takumiweb takumiweb-db

# Limpieza
docker compose down -v && docker network rm web
```
