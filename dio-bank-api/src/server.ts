import express from "express";
import cors from "cors";
import { routes } from "./routes";

const app = express();

app.use(cors());
app.use(express.json());
app.use(routes);

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

app.listen(PORT, () => {
  console.log(`🔥 Dio Bank API rodando em http://localhost:${PORT}`);
});

routes.get("/", (_req, res) => {
  res.send("Dio Bank API online. Use /health ou /accounts");
});
