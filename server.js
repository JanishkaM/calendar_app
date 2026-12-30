const http = require("http");
const next = require("next");

const port = process.env.PORT || 3000;

const app = next({
  dev: false,
});

const handle = app.getRequestHandler();

app.prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      handle(req, res);
    });

    server.listen(port, "0.0.0.0", () => {
      console.log(`Next.js running on port ${port}`);
    });
  })
  .catch((error) => {
    console.error("Next.js startup failed:", error);
    process.exit(1);
  });
