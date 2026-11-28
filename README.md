# Caja Lens

Central financiera diaria para tiendas. Controla efectivo, Yape, ventas consolidadas, gastos operativos, retiros personales, transferencias, cierres de caja, estadísticas e historial. Sin inventario, sin POS complejo: solo dinero real.

## Stack

- **Next.js 14** (App Router) + **TypeScript** estricto
- **Tailwind CSS** + componentes UI estilo shadcn/ui (Radix)
- **Prisma** + **SQLite** (arquitectura lista para migrar a PostgreSQL)
- **Auth propia** con credenciales, JWT en cookie `httpOnly`, bcrypt
- **Zod** para validación
- **Recharts** para gráficos
- **date-fns / date-fns-tz** con zona horaria `America/Lima`
- Moneda por defecto: `S/` (PEN)

## Qué hace

- **Dashboard**: KPIs, flujo 7 días, ventas por método, gastos por categoría, alertas y Pulso de caja.
- **Registro diario**: abrir caja, registrar movimientos, cerrar caja.
- **Movimientos**: tabla filtrable, anulación con motivo obligatorio, auditoría, sin borrado físico.
- **Correcciones (solo admin)**: corrige montos mal ingresados, corrige la apertura del día, anula transferencias completas, borra el día entero y registra ajustes auditados. Todo con motivo y rastro.
- **Ventas del día**: resumen consolidado efectivo/Yape/otros; valida que la suma cuadre.
- **Gastos y retiros**: gasto operativo vs retiro personal (regla financiera separada).
- **Transferencias**: mueve saldo entre cuentas sin afectar patrimonio total.
- **Cierre de caja**: saldo esperado vs real, diferencia automática, bloqueo de día cerrado.
- **Estadísticas**: día/mes/año, ingresos, gastos, retiros, neto, categorías y método.
- **Historial**: cierres por día con diferencias y export CSV.
- **Configuración**: negocio, moneda, zona horaria, límite mínimo de efectivo, usuarios (solo admin).
- **Export CSV**: movimientos e historial.

## Reglas financieras

- `saldo_efectivo = saldo_inicial_efectivo + ventas_efectivo + entradas_efectivo + transferencias_recibidas_efectivo - gastos_efectivo - retiros_personales_efectivo - transferencias_enviadas_efectivo + ajustes_efectivo`
- `saldo_yape = saldo_inicial_yape + ventas_yape + entradas_yape + transferencias_recibidas_yape - gastos_yape - retiros_personales_yape - transferencias_enviadas_yape + ajustes_yape`
- **Transferencia**: no es ingreso ni gasto; solo mueve saldo entre cuentas.
- **Retiro personal**: reduce disponible, **no** reduce utilidad operativa.
- **Gasto operativo**: reduce flujo operativo.
- `flujo_neto = ingresos_totales - gastos_operativos_totales`
- `total_disponible = saldo_efectivo + saldo_yape`
- `diferencia = real - esperado`

## Estructura

```text
caja-lens/
  prisma/
    schema.prisma
    seed.ts
  src/
    app/
      api/
        auth/login/route.ts
        auth/logout/route.ts
        auth/session/route.ts
        export/movimientos/route.ts
        export/historial/route.ts
      dashboard/
        actions.ts
        layout.tsx
        page.tsx
        registro/page.tsx
        movimientos/page.tsx
        movimientos/void-button.tsx
        ventas/page.tsx
        gastos/page.tsx
        transferencias/page.tsx
        cierre/page.tsx
        cierre/cierre-form.tsx
        estadisticas/page.tsx
        historial/page.tsx
        configuracion/page.tsx
        configuracion/config-form.tsx
      login/page.tsx
      login/action.ts
      layout.tsx
      globals.css
      page.tsx
    components/
      dashboard/dashboard-charts.tsx
      layout/dashboard-shell.tsx
      layout/sidebar.tsx
      layout/topbar.tsx
      ui/*
    lib/
      auth.ts
      csv.ts
      db.ts
      finance.ts
      format.ts
      utils.ts
      validations.ts
    middleware.ts
  .env.example
  package.json
  tailwind.config.ts
  tsconfig.json
  README.md
```

## Instalación

```bash
cd caja-lens
cp .env.example .env
npm install
```

Edita `.env` y cambia secretos y credenciales admin antes de usar en serio.

## Base de datos

```bash
# Generar cliente Prisma
npm run db:generate

# Crear/aplicar migración (desarrollo)
npm run db:migrate -- --name init

# Cargar admin, operador, cuentas Efectivo/Yape y config base
npm run db:seed
```

Para inspeccionar datos:

```bash
npm run db:studio
```

## Desarrollo

```bash
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000).

Credenciales seed (desde `.env.example`):
- Admin: `admin@cajalens.local` / `Admin123456!`
- Operador: `operador@cajalens.local` / `Operador123456!`

## Build y producción (web)

```bash
npm run build
npm run start
```

## Versión escritorio (.exe Windows)

El proyecto incluye empaquetado con **Electron + electron-builder**.

### Desarrollo escritorio

```bash
npm run electron:dev
```

### Generar ejecutable/instalador

```bash
npm install
npm run db:generate
npm run electron:build
```

Salida en `dist-electron/`:
- `Caja-Lens-1.0.0-x64.exe` (instalador NSIS)
- `Caja-Lens-1.0.0-x64.exe` portable (según target generado)

### Notas de escritorio

- La base SQLite se crea en la carpeta de datos del usuario (`%APPDATA%/caja-lens/data/caja-lens.db`), no dentro de Program Files.
- En primer arranque, la app intenta preparar la BD con Prisma.
- Cambia `JWT_SECRET` antes de distribuir.
- Para un instalador firmado/ícono corporativo, agrega `icon.ico` y configuración de firma en `package.json > build.win`.

## Cambiar a PostgreSQL

1. En `prisma/schema.prisma`, cambia `provider = "sqlite"` a `provider = "postgresql"`.
2. Ajusta `DATABASE_URL` en `.env` a tu cadena Postgres.
3. Ejecuta `npm run db:migrate -- --name init` y `npm run db:seed`.

La lógica de negocio y modelos están pensados para portar sin reescribir la app.

## Correcciones y errores de digitación

Toda corrección es de administrador y queda en `AuditLog` con motivo, usuario y hora.

| Situación | Qué usar |
| --- | --- |
| Puse mal el monto de un gasto/ingreso de hoy | **Correcciones → Corregir**. El original pasa a `ADJUSTED` y se crea el reemplazo (`reference = corr:<id>`). |
| Puse mal el saldo de apertura | **Correcciones → Corregir apertura**. Recalcula esperados y sincroniza las cuentas. |
| Quiero empezar el día de cero | **Correcciones → Borrar día**. Guarda un snapshot completo en auditoría, revierte los saldos a la apertura y elimina caja, movimientos, transferencias y cuadres de ese día. |
| Anulé/registré mal una transferencia | **Anular** desde Movimientos o Correcciones: se anulan **ambas** patas juntas. |
| El error es de un día ya cerrado | **Ajuste auditado**: suma o resta un monto con motivo, sin reescribir la historia. |
| Corregir un cuadre de ventas | Volver a guardar **Ventas del día**: el cuadre anterior se anula (no se borra) y queda el nuevo. |

Reglas que sostienen el cuadre:

- `Movement` es append-only: nunca se edita un monto ya asentado; se anula y se reemplaza.
- `computeExpectedBalances` solo suma movimientos `VALID`, así que un original `ADJUSTED`/`VOIDED` deja de contar.
- Borrar el día es la única operación destructiva y solo aplica a cajas `OPEN`, con snapshot previo.

## Seguridad y operación

- Contraseñas hasheadas con bcrypt.
- JWT en cookie `httpOnly`, `sameSite=lax`, `secure` en producción.
- Rutas privadas protegidas por middleware + validación server-side.
- Roles: `ADMIN` (todo) y `OPERATOR` (registra/cierra, sin admin de usuarios/config crítica).
- Movimientos no se borran: se anulan con motivo y auditoría.
- Día cerrado bloquea edición directa; correcciones por ajuste auditado (extensible).
- No exponer `JWT_SECRET` ni credenciales seed.

## Mejoras incluidas ("super bueno")

- **Pulso de caja** en dashboard: estado, apertura, cierre, esperados y conteo de movimientos del día.
- **Alertas inteligentes**: diferencia de último cierre, efectivo bajo mínimo, caja abierta de día anterior.
- **Export CSV real** para movimientos e historial (`/api/export/movimientos`, `/api/export/historial`).
- **Reglas financieras centralizadas** en `src/lib/finance.ts`.
- **Auditoría** en acciones sensibles (apertura, cierre, movimientos, transferencias, ventas, anulaciones, config, usuarios).

## Notas

- Es una central financiera, no un POS con inventario.
- Los montos se manejan con `Decimal` en Prisma; en UI se formatean a 2 decimales.
- Para producción real: rotar secretos, usar Postgres, backups automáticos, HTTPS, y política de ajustes auditados para días cerrados.
