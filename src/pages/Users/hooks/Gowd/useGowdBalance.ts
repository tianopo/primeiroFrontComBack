import { useQuery } from "@tanstack/react-query";
import { api } from "src/config/api";
import { apiRoute } from "src/routes/api";

type GowdScope = "own" | "baas";

interface GowdBalanceAmount {
  currency: string;
  value: string;
  frozen?: string;
}

interface GowdBalanceResponse {
  balance?: GowdBalanceAmount | null;
  provisioned?: {
    currency: string;
    value: string;
  } | null;
  available?: string | null;

  // Compatibilidade com a estrutura anterior.
  accounts?: Array<{
    type: string;
    balance: GowdBalanceAmount[];
  }>;
}

export interface GowdBalanceData {
  total: number | null;
  frozen: number | null;
  available: number | null;
}

const toCents = (value: unknown): number | null => {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }

  const cents = Math.round(Number(value) * 100);

  return Number.isSafeInteger(cents) ? cents : null;
};

const normalizeBalance = (data: GowdBalanceResponse): GowdBalanceData => {
  const balance =
    data?.balance ??
    data?.accounts
      ?.find((account) => account.type === "PAYMENT")
      ?.balance?.find((item) => item.currency === "BRL");

  const total = toCents(balance?.value);
  const frozen = toCents(balance?.frozen);

  const available =
    data?.available !== undefined
      ? toCents(data.available)
      : total !== null && frozen !== null && frozen >= 0 && frozen <= Math.max(0, total)
        ? total - frozen
        : null;

  return {
    total: total !== null ? total / 100 : null,
    frozen: frozen !== null ? frozen / 100 : null,
    available: available !== null ? available / 100 : null,
  };
};

export const useGowdBalance = (scope: GowdScope = "own") => {
  const route = scope === "baas" ? apiRoute.gowd.baasBalance : apiRoute.gowd.balance;

  return useQuery({
    queryKey: ["gowd-balance", scope],
    queryFn: async () => {
      const res = await api().get<GowdBalanceResponse>(route, {
        params: {
          accountType: "PAYMENT",
        },
      });

      return normalizeBalance(res.data);
    },
    refetchInterval: 30000,
    retry: 1,
  });
};
