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

This app uses cPanel's **Setup Node.js App** (Node.js 22) and Git Version
Control deployment. Set the cPanel application's **Application root** to the
Git checkout directory, its **Application startup file** to
`.next/standalone/server.js`, and its environment to production. The root
`.cpanel.yml` installs locked dependencies, builds Next.js, then touches the
LiteSpeed restart marker after each deployment. Keep dev dependencies enabled
during the install step; Next.js needs TypeScript and the CSS build tools.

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

Commit and push `.cpanel.yml` along with the application files. In cPanel Git
Version Control, use **Deploy HEAD Commit** (or push to the cPanel-managed
repository). Confirm the Node.js app is running after deployment.
