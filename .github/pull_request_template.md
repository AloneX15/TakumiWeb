## Qué cambia

<!-- Resumen del cambio y por qué. -->

## Producción (VPS)

Al fusionar en `main`, el cambio se despliega en producción. Reglas completas en [`CLAUDE.md`](../CLAUDE.md).

- [ ] `pnpm check`, `pnpm test` y `pnpm build` pasan
- [ ] Ninguna ruta nueva lee en memoria cuerpos de más de 8 MB. Las subidas grandes van por streaming y están en `STREAMED_UPLOADS`
- [ ] El dominio no aparece en el código (solo en `ORIGIN`, la documentación y `.env.example`)
- [ ] No cambia el contrato de `/api/launcher/*`, `/api/news`, `/api/releases*`, `/api/health`, `/api/gate/*` ni `/api/skins/*`
- [ ] Las migraciones nuevas son rápidas y, a ser posible, aditivas (si borran o renombran algo, hay backup antes del merge)
- [ ] Las dependencias nuevas que solo usa el navegador están en `devDependencies`. No hay dependencias pesadas ni servicios nuevos
- [ ] Las variables de entorno nuevas están en `.env.example`, el README, `docs/DEPLOY.md` §3 y `deploy/compose.prod.yml`
- [ ] Si cambia `deploy/compose.prod.yml` o hacen falta variables nuevas en el `.env` del servidor, ya están copiadas al VPS **antes** del merge
- [ ] Todo punto de entrada nuevo con contraseña exige el segundo factor, y los poderes de editor o admin exigen 2FA (`requireUser` o `locals.twoFactor`)
- [ ] Sin secretos, valores reales ni datos de la infraestructura (IP, puertos, usuarios) en el repositorio, que es público
- [ ] Las páginas públicas nuevas usan `<Seo>` y están en `INDEXABLE_ROUTES` y en el sitemap; las URL públicas existentes no cambian
