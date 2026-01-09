import { Router, Request, Response } from "express";
import { db } from "./db";
import { Account, Transaction } from "./types";
import { v4 as uuid } from "uuid";

export const routes = Router();

function isValidCpf(cpf: string) {
  // Validação simples pro desafio: 11 dígitos
  return /^\d{11}$/.test(cpf);
}

function parseAmount(value: any): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

function getAccountByCpf(cpf: string): Account | undefined {
  return db.accounts.find(a => a.cpf === cpf);
}

// Health
routes.get("/health", (_req, res) => res.json({ ok: true }));

// Criar conta
routes.post("/accounts", (req: Request, res: Response) => {
  const { name, cpf } = req.body as { name?: string; cpf?: string };

  if (!name || typeof name !== "string" || name.trim().length < 2) {
    return res.status(400).json({ error: "name inválido" });
  }
  if (!cpf || typeof cpf !== "string" || !isValidCpf(cpf)) {
    return res.status(400).json({ error: "cpf inválido (use 11 dígitos)" });
  }
  if (getAccountByCpf(cpf)) {
    return res.status(409).json({ error: "Já existe conta com esse CPF" });
  }

  const now = new Date().toISOString();

  const account: Account = {
    id: uuid(),
    name: name.trim(),
    cpf,
    balance: 0,
    createdAt: now,
    transactions: [],
  };

  db.accounts.push(account);

  return res.status(201).json({
    id: account.id,
    name: account.name,
    cpf: account.cpf,
    balance: account.balance,
    createdAt: account.createdAt,
  });
});

// Listar contas (sem expor transações)
routes.get("/accounts", (_req, res) => {
  const accounts = db.accounts.map(a => ({
    id: a.id,
    name: a.name,
    cpf: a.cpf,
    balance: a.balance,
    createdAt: a.createdAt,
  }));
  res.json(accounts);
});

// Buscar conta por CPF
routes.get("/accounts/:cpf", (req, res) => {
  const { cpf } = req.params;
  const acc = getAccountByCpf(cpf);
  if (!acc) return res.status(404).json({ error: "Conta não encontrada" });

  return res.json({
    id: acc.id,
    name: acc.name,
    cpf: acc.cpf,
    balance: acc.balance,
    createdAt: acc.createdAt,
  });
});

// Saldo
routes.get("/accounts/:cpf/balance", (req, res) => {
  const { cpf } = req.params;
  const acc = getAccountByCpf(cpf);
  if (!acc) return res.status(404).json({ error: "Conta não encontrada" });

  return res.json({ cpf: acc.cpf, balance: acc.balance });
});

// Extrato
routes.get("/accounts/:cpf/statement", (req, res) => {
  const { cpf } = req.params;
  const acc = getAccountByCpf(cpf);
  if (!acc) return res.status(404).json({ error: "Conta não encontrada" });

  return res.json({
    cpf: acc.cpf,
    balance: acc.balance,
    transactions: acc.transactions,
  });
});

// Depósito
routes.post("/accounts/:cpf/deposit", (req, res) => {
  const { cpf } = req.params;
  const { amount, description } = req.body as { amount?: number; description?: string };

  const acc = getAccountByCpf(cpf);
  if (!acc) return res.status(404).json({ error: "Conta não encontrada" });

  const parsed = parseAmount(amount);
  if (!parsed) return res.status(400).json({ error: "amount inválido (deve ser > 0)" });

  const tx: Transaction = {
    id: uuid(),
    type: "deposit",
    amount: parsed,
    description: (description?.trim() || "Depósito"),
    createdAt: new Date().toISOString(),
  };

  acc.balance += parsed;
  acc.transactions.push(tx);

  return res.status(201).json({ balance: acc.balance, transaction: tx });
});

// Saque
routes.post("/accounts/:cpf/withdraw", (req, res) => {
  const { cpf } = req.params;
  const { amount, description } = req.body as { amount?: number; description?: string };

  const acc = getAccountByCpf(cpf);
  if (!acc) return res.status(404).json({ error: "Conta não encontrada" });

  const parsed = parseAmount(amount);
  if (!parsed) return res.status(400).json({ error: "amount inválido (deve ser > 0)" });

  if (acc.balance < parsed) {
    return res.status(400).json({ error: "Saldo insuficiente" });
  }

  const tx: Transaction = {
    id: uuid(),
    type: "withdraw",
    amount: parsed,
    description: (description?.trim() || "Saque"),
    createdAt: new Date().toISOString(),
  };

  acc.balance -= parsed;
  acc.transactions.push(tx);

  return res.status(201).json({ balance: acc.balance, transaction: tx });
});

// Transferência
routes.post("/transfer", (req, res) => {
  const { fromCpf, toCpf, amount } = req.body as { fromCpf?: string; toCpf?: string; amount?: number };

  if (!fromCpf || !toCpf) return res.status(400).json({ error: "fromCpf e toCpf são obrigatórios" });
  if (fromCpf === toCpf) return res.status(400).json({ error: "CPFs devem ser diferentes" });

  const from = getAccountByCpf(fromCpf);
  const to = getAccountByCpf(toCpf);

  if (!from) return res.status(404).json({ error: "Conta origem não encontrada" });
  if (!to) return res.status(404).json({ error: "Conta destino não encontrada" });

  const parsed = parseAmount(amount);
  if (!parsed) return res.status(400).json({ error: "amount inválido (deve ser > 0)" });

  if (from.balance < parsed) return res.status(400).json({ error: "Saldo insuficiente na conta origem" });

  const now = new Date().toISOString();

  const outTx: Transaction = {
    id: uuid(),
    type: "transfer_out",
    amount: parsed,
    description: `Transferência para ${toCpf}`,
    createdAt: now,
  };

  const inTx: Transaction = {
    id: uuid(),
    type: "transfer_in",
    amount: parsed,
    description: `Transferência de ${fromCpf}`,
    createdAt: now,
  };

  from.balance -= parsed;
  to.balance += parsed;

  from.transactions.push(outTx);
  to.transactions.push(inTx);

  return res.status(201).json({
    message: "Transferência realizada",
    from: { cpf: from.cpf, balance: from.balance },
    to: { cpf: to.cpf, balance: to.balance },
  });
});

routes.get("/", (_req, res) => {
  res.send("Dio Bank API online. Use /health ou /accounts");
});
