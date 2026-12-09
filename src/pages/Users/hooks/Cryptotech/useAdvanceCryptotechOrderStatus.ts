import { useMutation } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { api, queryClient } from "src/config/api";
import { responseError, responseSuccess } from "src/config/responseErrors";

export type AdvanceCryptotechOrderStatusRequest = {
  orderId: string;
  status: "Paid" | "Concluído";
};

export const useAdvanceCryptotechOrderStatus = () => {
  const { mutate, isPending } = useMutation({
    mutationFn: async ({ orderId, status }: AdvanceCryptotechOrderStatusRequest) => {
      const { data } = await api().patch(`/orders/${encodeURIComponent(orderId)}/status/advance`, {
        status,
      });

      return data;
    },
    retry: false,
    onSuccess: async (_, { status }) => {
      responseSuccess(
        status === "Paid" ? "Ordem Cryptotech marcada como paga." : "Ordem Cryptotech concluída.",
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["pending-orders"] }),
        queryClient.invalidateQueries({ queryKey: ["cryptotech-orders"] }),
        queryClient.invalidateQueries({ queryKey: ["orders-data"] }),
      ]);
    },
    onError: (error: AxiosError) => responseError(error),
  });

  return { mutate, isPending };
};
