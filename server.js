const hostname = "0.0.0.0";
const port = Number(process.env.PORT || 3000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value: ${process.env.PORT}`);
}

async function start() {
  const [{ createServer }, { default: next }] = await Promise.all([
    import("node:http"),
    import("next"),
  ]);
  const app = next({ dev: false, hostname, port });
  await app.prepare();

  const server = createServer(app.getRequestHandler());
  server.listen(port, hostname, () => {
    console.log(`Next.js server ready on ${hostname}:${port}`);
  });

  const shutdown = () => {
    server.close((error) => {
      if (error) {
        console.error("Error while shutting down Next.js server:", error);
        process.exitCode = 1;
      }
    });
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

start().catch((error) => {
  console.error("Failed to start Next.js server:", error);
  process.exitCode = 1;
});
