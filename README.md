# next-pagos

# Proyecto base Next.js

Incluye Next.js (App Router), React, TypeScript y ESLint. Página inicial en español adaptable a móviles.

## Ejecutar

Instala Node.js 24 LTS. Abre una terminal en esta carpeta:

```bash
npm install
npm run dev
```

Visita http://localhost:3000.

## Personalizar

- `src/app/page.tsx`: página inicial.
- `src/app/globals.css`: estilos.
- `src/app/layout.tsx`: título, descripción e idioma.
- `public/`: imágenes y archivos públicos.

## Validar

```bash
npm run lint
npm run build
npm start
```

## Publicar en Vercel

1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. En https://vercel.com/new importa el repositorio.
3. Selecciona el framework Next.js y pulsa Deploy.

Si el proyecto está en una subcarpeta, selecciónala como Root Directory.
No requiere variables de entorno para la página inicial.

El ZIP no incluye node_modules ni .next. Instala las dependencias al descomprimir.

## Acceso y almacenamiento de pagos

Crea `.env.local` con credenciales que solo tú conozcas:

```env
ADMIN_USER=tu_usuario_privado
ADMIN_PASSWORD=una_contrasena_larga_y_unica
SESSION_SECRET=un_secreto_aleatorio_largo
```

Reinicia el servidor después de crear o cambiar estas variables. El público puede ver el resumen. El registro de depósitos requiere la cuenta administradora. Los datos se guardan en `data/pagos.json`, archivo ignorado por Git.

Esta persistencia en archivo local sirve para ejecutar el proyecto en una computadora o servidor Node con disco persistente. En plataformas serverless como Vercel, el filesystem no es persistente; para conservar datos ahí se necesita una base de datos o almacenamiento persistente.

