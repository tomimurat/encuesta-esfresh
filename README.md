# Encuesta Es Fresh

Encuesta de satisfacción propia (sin Google Forms) para Es Fresh Colón, con premio sorpresa cada 10 encuestas y panel interno con resultados.

- **Encuesta pública** (`/`): 3 pasos para celular, con validación de datos y la pregunta "¿Qué productos te gustaría encontrar?", que aparece solo si el cliente responde **No**.
- **Ganador cada 10 encuestas**: las encuestas N° 10, 20, 30… ganan. Ven una animación con un código `EF-XXXXXX` y una cuenta regresiva: tienen **24 horas** para retirar el premio. Si entraron por el QR de la sucursal, la pantalla les pide mostrársela al cajero. Si no, les indica que lo retiren en la sucursal. Al cliente nunca se le dice cada cuántas encuestas hay premio ni qué número de encuesta fue (la API pública no devuelve el número).
- **Panel interno** (`/panel`): resumen con gráficos, listado de participantes con filtros y exportación a CSV, búsqueda y entrega de premios, generador de QR y gestión de usuarios.
- **Links de prueba** (`/test-ganador`, `/test-ganador?o=wa`, `/test-perdedor`): la misma encuesta con resultado forzado, sin guardar nada. El código de prueba es `EF-PRUEBA` y el cupón lo marca como no válido. Se apagan con la variable `DISABLE_TEST_ROUTES=1`.

## Stack

Next.js 15 (App Router), Postgres (Neon en Vercel), Tailwind 4 y Recharts. Las tablas se crean solas en el primer acceso.

## Deploy en Vercel

1. **Subí el código a GitHub**

   ```bash
   cd encuesta-esfresh
   git remote add origin https://github.com/tomimurat/encuesta-esfresh.git
   git push -u origin main
   ```

   (Antes creá el repo vacío `encuesta-esfresh` en GitHub, sin README.)

2. **Importalo en Vercel**: *Add New → Project →* elegí el repo. El framework se detecta solo (Next.js).

3. **Base de datos**: en el proyecto de Vercel andá a *Storage → Create Database → Neon (Postgres)* y conectala al proyecto. Eso carga `DATABASE_URL` sola.

4. **Variables de entorno** (*Settings → Environment Variables*):

   | Variable | Valor |
   |---|---|
   | `SESSION_SECRET` | texto aleatorio largo (`openssl rand -hex 32`) |
   | `ADMIN_USER` | usuario del primer administrador, ej. `tomas` |
   | `ADMIN_PASSWORD` | su contraseña (mínimo 8 caracteres) |
   | `IP_SALT` | otro texto aleatorio (anonimiza las IP) |
   | `PUBLIC_URL` | *(opcional)* dominio final, para que los QR lo usen aunque abras el panel desde otra dirección |
   | `DISABLE_TEST_ROUTES` | *(opcional)* `1` para apagar los links de prueba |

5. **Redeploy** y entrá a `/panel`. El administrador se crea solo la primera vez, si la tabla de usuarios está vacía.

6. En **Panel → QR y links** descargá el QR de la sucursal para imprimir, y los links de WhatsApp y redes. Cada link registra por dónde llegó el cliente.

7. En **Panel → Usuarios** creá un usuario con rol **Caja** para cada cajero: solo ve la pantalla de Premios.

## Cómo se evita que alguien participe dos veces

| Capa | Qué bloquea |
|---|---|
| Email único (sin distinguir mayúsculas) | La misma persona con el mismo email |
| Celular único, normalizado | `351 522-6065`, `+54 9 351 5226065` y `0351 15 522-6065` se toman como el mismo número |
| Cookie del dispositivo (2 años) | Volver a entrar desde el mismo navegador |
| ID guardado en el navegador (localStorage) | Borrar solo las cookies |
| Huella del navegador | No bloquea (dos celulares iguales pueden coincidir), pero la encuesta queda marcada con alerta en el panel |
| Campo trampa invisible y tiempo mínimo de 8 s | Bots |
| Máximo 25 encuestas por IP por hora | Envíos masivos. El límite es alto porque el WiFi de la sucursal es compartido |
| Pantalla "Ya participaste" | Al volver a entrar, el ganador ve de nuevo su código y su estado |

El número de encuesta y la condición de ganador se asignan **en una sola sentencia SQL atómica**: si llegan varias encuestas al mismo tiempo, ninguna recibe el mismo número y no quedan huecos.

La validación de datos corre igual en el navegador y en el servidor (`lib/validation.ts`).

## Entregar un premio

1. El cliente muestra la pantalla de ganador. La hora en vivo en la pantalla confirma que no es una captura.
2. El cajero entra a **Panel → Premios**, busca el código (o el celular del cliente) y escribe qué premio se entregó. El premio lo asigna marketing.
3. Queda registrado quién lo entregó y cuándo. Si se vuelve a buscar el código, el panel avisa que ya se entregó.
4. Pasadas las 24 horas el premio figura como **Vencido** y no se puede entregar. Un administrador o un cajero puede darle 24 horas más con *Extender 24 h*. El plazo se cambia en `PRIZE_CLAIM_HOURS` (`lib/config.ts`).

## Desarrollo local

```bash
npm install
npm run dev        # sin DATABASE_URL usa un Postgres embebido (PGlite) en ./.data
```

Usuario local por defecto: `admin` / `esfresh-dev`. Solo existe en local: en Vercel se usan `ADMIN_USER` y `ADMIN_PASSWORD`.

## Simulador

`scripts/simular.mjs` prueba los formatos erróneos, los bots, la repetición por email, celular y dispositivo, 45 envíos simultáneos, que ganen exactamente las encuestas múltiplos de 10, el vencimiento a las 24 horas y el límite por IP.

El simulador necesita el número de encuesta, que la API solo devuelve en un servidor local levantado con `EXPOSE_SEQ=1` (en Vercel nunca se devuelve):

```bash
EXPOSE_SEQ=1 npm run dev
BASE_URL=http://localhost:3000 npm run simular
```

Crea encuestas reales: corrélo en local o contra una rama de prueba de Neon, **nunca contra producción**.

## Personalización

- **Logo**: `public/logo-naranja.png` y `public/logo-blanco.png` (generados del logo oficial). Con un SVG del logo quedan más nítidos.
- **Cada cuántas encuestas hay premio, tiempo mínimo y límite por IP**: `lib/config.ts`.
- **Colores**: `app/globals.css` (bloque `@theme`). Naranja de marca `#F06838`.
- **Región**: `vercel.json` fija las funciones en São Paulo (`gru1`), la más cercana a Córdoba.
