import { useMutation } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { api, queryClient } from "src/config/api";
import { responseError, responseSuccess } from "src/config/responseErrors";
import { apiRoute } from "src/routes/api";

export interface IExchangeOffsets {
  binanceSellOffset: number;
  binanceBuyOffset: number;
  bybitSellOffset: number;
  bybitBuyOffset: number;
  mexcSellOffset: number;
  mexcBuyOffset: number;
  bitgetSellOffset: number;
  bitgetBuyOffset: number;
  gateSellOffset: number;
  gateBuyOffset: number;
  cryptotechSellOffset: number;
  cryptotechBuyOffset: number;
}

export const useUpdateExchangeOffsets = () => {
  const { mutate, isPending } = useMutation({
    mutationFn: async (payload: IExchangeOffsets) => {
      const { data } = await api().put(apiRoute.exchangeOffsets, payload);
      return data;
    },
    onSuccess: (data) => {
      responseSuccess("Offsets atualizados com sucesso");
      queryClient.invalidateQueries({ queryKey: ["exchange-offsets"] });
      queryClient.setQueryData(["exchange-offsets"], data);
    },
    onError: (err: AxiosError) => responseError(err),
  });

  return { mutate, isPending };
};
