import { useQuery } from "@tanstack/react-query";
import { api } from "src/config/api";
import { apiRoute } from "src/routes/api";
import { useAccessControl } from "src/routes/context/AccessControl";

export const useListTransactionsInDate = (startDate: string, endDate: string) => {
  const { hydrated, token, acesso, document: userDocument } = useAccessControl();

  const sessionReady =
    hydrated && Boolean(token) && Boolean(acesso) && (acesso !== "User" || Boolean(userDocument));

  const { data, error, isLoading } = useQuery({
    queryKey: ["orders-data", startDate, endDate, acesso, userDocument],
    queryFn: async ({ signal }) => {
      const result = await api().get(apiRoute.tax, {
        params: { startDate, endDate },
        signal,
      });

      return result.data;
    },
    staleTime: 0,
    refetchOnWindowFocus: false,
    enabled: sessionReady && Boolean(startDate) && Boolean(endDate),
  });

  return { data, error, isLoading };
};
