import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { api } from "src/config/api";
import { apiRoute } from "src/routes/api";
import {
  decimal,
  record,
  REFERENCE_ASSETS,
  scale,
  units,
  validPrice,
  type Account,
  type Asset,
  type CreateOrder,
  type Fiat,
  type Operation,
  type Order,
  type Reference,
  type Status,
} from "../components/Cryptotech/cryptotech";
export const cryptotechError = (error: unknown): string => {
  const body = isAxiosError<unknown>(error) ? record(error.response?.data) : {};
  const message: unknown =
    body.message ??
    body.msg ??
    (error instanceof Error ? error.message : "Não foi possível concluir a solicitação.");
  return Array.isArray(message) ? message.map(String).join("; ") : String(message);
};
export const ordersKey = (session: string) => ["cryptotech-orders", session] as const;
export const useCryptotechReference = (
  session: string,
  asset: Asset,
  fiat: Fiat,
  operation: Operation,
  enabled: boolean,
) =>
  useQuery({
    queryKey: ["cryptotech-reference", session, asset, fiat, operation],
    queryFn: async ({ signal }): Promise<Reference> => {
      const assets =
        asset === "USDT" || !REFERENCE_ASSETS.includes(asset) ? ["USDT"] : ["USDT", asset];
      const response = await api().post<unknown>(
        apiRoute.referencePrice,
        {
          assets,
          fiatCurrency: fiat,
          fromUserRole: "MERCHANT",
          payType: fiat === "BRL" ? "PIX" : "",
          tradeType: operation === "BUY" ? "SELL" : "BUY",
        },
        { signal, timeout: 15_000 },
      );
      const body = record(response.data);
      if (body.code !== undefined && !["0", "000000", "200"].includes(String(body.code)))
        throw new Error(String(body.message ?? body.msg ?? "A Binance recusou a consulta."));
      const rows: unknown[] = Array.isArray(response.data)
        ? response.data
        : Array.isArray(body.data)
          ? body.data
          : [];
      const find = (symbol: string) => {
        for (const row of rows) {
          const item = record(row);
          if (
            item.asset === symbol &&
            (item.currency === undefined || item.currency === fiat) &&
            (item.fiatCurrency === undefined || item.fiatCurrency === fiat)
          ) {
            const price = validPrice(item.referencePrice);
            if (price) return price;
          }
        }
        return null;
      };
      let price = find(asset);
      let source: Reference["source"] = "BINANCE_P2P";
      if (!price && asset !== "USDT") {
        const base = find("USDT");
        if (!base) throw new Error(`A Binance não retornou referência USDT/${fiat}.`);
        const spot = await fetch(
          `https://api.binance.com/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(`${asset}USDT`)}&symbolStatus=TRADING`,
          { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]), credentials: "omit" },
        );
        if (!spot.ok) throw new Error(`Sem cotação disponível para ${asset}/USDT na Binance.`);
        const value: unknown = await spot.json();
        const item = record(value);
        const spotPrice =
          item.symbol === `${asset}USDT`
            ? validPrice(item[operation === "BUY" ? "askPrice" : "bidPrice"])
            : null;
        if (!spotPrice) throw new Error("A Binance retornou uma cotação Spot inválida.");
        price = decimal((units(spotPrice, 18) * units(base, 18)) / scale(18), 18);
        source = "BINANCE_SPOT_USDT_P2P";
      }
      if (!price || !validPrice(price))
        throw new Error(`Cotação indisponível para ${asset}/${fiat}.`);
      return { asset, fiat, operation, price, source, obtainedAt: Date.now() };
    },
    enabled,
    staleTime: 60_000,
    gcTime: 120_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: enabled ? 60_000 : false,
  });
export const useCryptotechAccount = () =>
  useMutation({
    mutationFn: async (): Promise<Account> =>
      (await api().get<Account>(apiRoute.cryptotechAccount)).data,
    retry: false,
  });
export const useCryptotechOrders = (session: string) =>
  useQuery({
    queryKey: ordersKey(session),
    queryFn: async ({ signal }): Promise<Order[]> =>
      (await api().get<Order[]>(apiRoute.cryptotechOrders, { signal })).data,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: (query) => {
      const orders = query.state.data ?? [];

      if (orders.some((order) => order.status === "Paid")) {
        return 15_000;
      }

      if (orders.some((order) => order.status === "Pending")) {
        return 60_000;
      }

      return false;
    },
  });
export const useCreateCryptotechOrder = (session: string) => {
  const client = useQueryClient();
  const key = ordersKey(session);
  return useMutation({
    mutationFn: async (payload: CreateOrder): Promise<Order> =>
      (await api().post<Order>(apiRoute.createCryptotechOrder, payload, { timeout: 25_000 })).data,
    retry: false,
    onSuccess: async (order) => {
      await client.cancelQueries({ queryKey: key });
      client.setQueryData<Order[]>(key, (current) => [
        order,
        ...(current ?? []).filter((item) => item.id !== order.id),
      ]);
      toast.success("Ordem criada. Confira as instruções abaixo antes de enviar valores.");
    },
    onError: (error: unknown) => {
      toast.error(cryptotechError(error));
    },
  });
};
export const useChangeCryptotechOrder = (session: string) => {
  const client = useQueryClient();
  const key = ordersKey(session);
  const update = async (id: string, status?: Status) => {
    await client.cancelQueries({ queryKey: key });
    client.setQueryData<Order[]>(key, (current) =>
      (current ?? []).flatMap((order) =>
        order.id !== id ? [order] : status && status !== "Concluído" ? [{ ...order, status }] : [],
      ),
    );
  };
  const status = useMutation({
    mutationFn: async (payload: {
      id: string;
      status: "Paid" | "Concluído";
    }): Promise<Pick<Order, "id" | "status">> =>
      (
        await api().patch<Pick<Order, "id" | "status">>(
          apiRoute.cryptotechOrderStatus(payload.id),
          { status: payload.status },
        )
      ).data,
    retry: false,
    onSuccess: async (order) => {
      await update(order.id, order.status);
      toast.success(
        order.status === "Concluído"
          ? "Ordem concluída."
          : "Envio informado. Aguarde a conferência da Cryptotech.",
      );
    },
    onError: (error: unknown) => {
      toast.error(cryptotechError(error));
    },
  });
  const cancel = useMutation({
    mutationFn: async (id: string): Promise<{ id: string; deleted: true }> =>
      (await api().delete<{ id: string; deleted: true }>(apiRoute.cryptotechCancelOrder(id))).data,
    retry: false,
    onSuccess: async ({ id }) => {
      await update(id);
      toast.success("Ordem cancelada e excluída.");
    },
    onError: (error: unknown) => {
      toast.error(cryptotechError(error));
    },
  });
  return { status, cancel };
};
export const useQuoteRefresh = (refetch: () => Promise<unknown>, blocked: boolean) => {
  const availableAt = useRef(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(
      () => setSeconds(Math.max(0, Math.ceil((availableAt.current - Date.now()) / 1000))),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [seconds]);
  const refresh = async () => {
    if (blocked || Date.now() < availableAt.current) return;
    availableAt.current = Date.now() + 30_000;
    setSeconds(30);
    try {
      await refetch();
    } catch (error: unknown) {
      toast.error(cryptotechError(error));
    }
  };
  return { seconds, refresh };
};
