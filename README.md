This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Deploy to cPanel

This app uses Next.js standalone output so cPanel does not need to build the
app within its memory limit. Build the bundle on a **Linux machine with Node.js
22** (ideally the same architecture as your cPanel host):

```bash
npm ci --include=dev
npm run build
tar -czf reliance-planner-standalone.tar.gz .next/standalone
```

The build script copies `public/` and `.next/static/` into the standalone
directory and removes copied `.env*` files. Upload
`reliance-planner-standalone.tar.gz` to the application root in cPanel File
Manager and extract it there. It must create `.next/standalone/server.js`.

In cPanel **Setup Node.js App**, set Node.js to **22**, the **Application root**
to the Git checkout directory, the **Application startup file** to
`.next/standalone/server.js`, and the environment to production. Do not run a
build on cPanel; the standalone directory already contains the runtime
dependencies.

Add these environment variables in the cPanel Node.js app settings:

- `DB_MYSQL_HOST`
- `DB_MYSQL_PORT`
- `DB_MYSQL_DATABASE`
- `DB_MYSQL_USER`
- `DB_MYSQL_PASSWORD`

Create the MySQL database and user in cPanel, grant the user access, then run
`sql/schema.sql` once for a new database. For an existing database, apply only
the migrations described in `sql/README.md`. Do not commit database credentials
or `.env` files.

For each release, deploy the source commit through cPanel Git Version Control,
build that same commit on Linux Node.js 22, upload and extract the new standalone
archive at the application root, then restart the app. The root `.cpanel.yml`
only touches `tmp/restart.txt`; LiteSpeed may defer the restart until the next
request, so the Passenger verification warning is expected.
