export type TransactionType = "deposit" | "withdraw" | "transfer_in" | "transfer_out";

export type Transaction = {
  id: string;
  type: TransactionType;
  amount: number;
  description: string;
  createdAt: string; // ISO
};

export type Account = {
  id: string;
  name: string;
  cpf: string;
  balance: number;
  createdAt: string; // ISO
  transactions: Transaction[];
};
