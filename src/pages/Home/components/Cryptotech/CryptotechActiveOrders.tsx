import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { ConfirmationModalButton } from "src/components/Modal/ConfirmationModalButton";
import { cryptotechError, useChangeCryptotechOrder } from "../../hooks/useCryptotech";
import { buttonClass, Detail, PolicyLinks } from "./OrderDetails";
import {
  BSC_ADDRESS,
  formatAsset,
  formatMoney,
  orderTypeForViewer,
  PIX_KEY,
  record,
  splitCounterparty,
  type Order,
} from "./cryptotech";

type ActiveOrder = Omit<Order, "User"> & {
  User: {
    name: string;
    document: string;
    Accounts?: { counterparty: string }[];
  } | null;
  apelido?: string;
  pixKey?: string;
};

type OrderAction = "Paid" | "Concluído" | "cancel";

export const CryptotechActiveOrders = ({
  orders,
  session,
  master,
  document,
}: {
  orders: ActiveOrder[];
  session: string;
  master: boolean;
  document: string;
}) => {
  const change = useChangeCryptotechOrder(session);
  const locked = useRef(false);
  const busy = change.status.isPending || change.cancel.isPending;
  const visible = master ? orders : orders.filter((order) => order.User?.document === document);
  const copiar = async (value: string) => {
    if (!value.trim()) return;

    try {
      await navigator.clipboard.writeText(value);
      toast.success("Copiado!");
    } catch {
      toast.error("Não foi possível copiar. Copie o conteúdo manualmente.");
    }
  };

  const [confirmation, setConfirmation] = useState<{
    order: ActiveOrder;
    action: OrderAction;
  } | null>(null);

  const requestAction = (order: ActiveOrder, action: OrderAction) => {
    if (busy || locked.current) return;
    setConfirmation({ order, action });
  };

  const confirmAction = async () => {
    if (!confirmation || busy || locked.current) return;

    locked.current = true;

    try {
      const { order, action } = confirmation;

      if (action === "cancel") {
        await change.cancel.mutateAsync(order.id);
      } else {
        await change.status.mutateAsync({ id: order.id, status: action });
      }

      setConfirmation(null);
    } catch {
      // O hook mostra o erro; o modal permanece aberto.
    } finally {
      locked.current = false;
    }
  };

  return (
    <section className="flex w-full flex-col gap-3" aria-label="Ordens Cryptotech em andamento">
      <h3 className="text-lg font-bold">
        {master ? "Ordens Cryptotech em andamento" : "Sua ordem em andamento"}
      </h3>
      {!visible.length && <p>Nenhuma ordem Pending ou Paid.</p>}
      {visible.map((order) => {
        const metadata = record(order.detalhes);
        // Operação do cliente: utilizada nas instruções de Pix e carteira.
        const operation = order.tipo === "vendas" ? "BUY" : "SELL";

        // Operação de quem está visualizando a ordem.
        const viewerType = orderTypeForViewer(order.tipo, master);

        const registeredNicknames = [
          ...new Set(
            (order.User?.Accounts ?? [])
              .map((account) => account.counterparty.trim())
              .filter(Boolean),
          ),
        ];

        const candidates = [
          metadata.apelido,
          order.apelido,
          registeredNicknames.length === 1 ? registeredNicknames[0] : undefined,
        ];

        let address: ReturnType<typeof splitCounterparty> | null = null;

        for (const nickname of candidates) {
          if (typeof nickname !== "string" || !nickname.trim()) continue;

          try {
            address = splitCounterparty(nickname);
            break;
          } catch {
            // Tenta o próximo apelido disponível.
          }
        }

        const pixKey =
          [metadata.pixKey, metadata.chavePix, order.pixKey]
            .find((value): value is string => typeof value === "string" && Boolean(value.trim()))
            ?.trim() || PIX_KEY;

        const paymentDestination = operation === "BUY" ? pixKey : BSC_ADDRESS;
        return (
          <article key={order.id} className="rounded-6 border border-gray-300 p-4">
            <Detail label="Número da ordem">{order.numeroOrdem}</Detail>
            <Detail label="Data">{order.dataHora}</Detail>
            <Detail label="Status">
              {order.status === "Pending"
                ? "Pending — aguardando envio"
                : "Paid — aguardando conferência"}
            </Detail>
            <Detail label={master ? "Operação da Cryptotech" : "Sua operação"}>
              {viewerType === "compras" ? "Compra" : "Venda"} de {formatAsset(order.ativo)}
            </Detail>
            <Detail label="Nome completo">{order.User?.name ?? "Não informado"}</Detail>
            <Detail label="Documento">{order.User?.document ?? "Não informado"}</Detail>
            {address ? (
              <>
                <Detail
                  label={operation === "BUY" ? "Carteira de recebimento" : "Carteira cadastrada"}
                >
                  <span className="break-all font-mono text-lg font-bold text-blue-900">
                    {address.wallet}
                  </span>
                </Detail>

                <Detail label="Rede blockchain">{address.network}</Detail>

                {master && order.tipo === "compras" && address.pixKey && (
                  <Detail label="Chave Pix da contraparte">
                    <span className="select-all break-all font-mono text-lg font-bold text-blue-900">
                      {address.pixKey}
                    </span>
                  </Detail>
                )}
              </>
            ) : (
              <p className="my-2 font-semibold text-amber-800">
                Cadastre carteira e rede no apelido da conta CRYPTOTECH.
              </p>
            )}
            <Detail label="Quantidade">
              {order.quantidade} {order.ativo}
            </Detail>

            <Detail label="Valor da ordem">{formatMoney(order.valor)}</Detail>

            <Detail label="Taxa de processamento estimada">{formatMoney(order.taxa)}</Detail>
            <Detail label="Aceitou os termos e a política de privacidade">SIM</Detail>
            <p className="my-2 text-sm">
              <PolicyLinks />
            </p>
            <div className="my-3 rounded-xl border-2 border-blue-300 bg-blue-50 p-4">
              <p className="mb-2 font-semibold">
                {operation === "BUY" ? "Chave Pix da ordem" : "Carteira da Cryptotech para envio"}
              </p>

              <p className="mb-3 select-all break-all font-mono text-lg font-bold text-blue-950">
                {paymentDestination}
              </p>

              {operation === "SELL" && (
                <p className="mb-3 font-semibold">Rede: BSC (BNB Smart Chain)</p>
              )}

              <button
                type="button"
                className={buttonClass}
                onClick={() => void copiar(paymentDestination)}
              >
                {operation === "BUY" ? "Copiar chave Pix" : "Copiar carteira"}
              </button>
            </div>
            <p className="my-3 text-sm">
              {operation === "BUY"
                ? "Depois de pagar o Pix, informe o pagamento. A Cryptotech conferirá o recebimento antes de enviar os ativos."
                : "Confirme as condições da operação e a compatibilidade do ativo na rede BSC antes de enviar ao endereço da Cryptotech. Depois da transferência, informe o envio."}{" "}
              As taxas de rede e saque ficam por conta do cliente; confirme a quantidade líquida e
              os custos antes da transferência.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {order.status === "Paid" && (
                <p className="mb-3 font-semibold">
                  Envio informado. Aguarde a conferência; não envie os valores novamente.
                </p>
              )}
              {order.status === "Pending" && (master || order.User?.document === document) && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => requestAction(order, "Paid")}
                >
                  {viewerType === "compras" ? "Já paguei" : "Já enviei os criptoativos"}
                </button>
              )}
              {master && order.status === "Paid" && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => requestAction(order, "Concluído")}
                >
                  Concluir ordem
                </button>
              )}
              <button
                type="button"
                className="rounded-6 border border-red-700 px-4 py-2 text-red-700 disabled:opacity-50"
                disabled={busy}
                onClick={() => requestAction(order, "cancel")}
              >
                Cancelar ordem
              </button>
            </div>
          </article>
        );
      })}
      {(change.status.isError || change.cancel.isError) && (
        <p role="alert" className="text-red-700">
          {cryptotechError(change.status.error ?? change.cancel.error)}
        </p>
      )}
      {confirmation && (
        <ConfirmationModalButton
          text={
            confirmation.action === "cancel"
              ? "Excluir esta ordem? O cancelamento não estorna valores já enviados."
              : confirmation.action === "Concluído"
                ? "Concluir esta ordem após conferir o pagamento e a entrega dos ativos?"
                : "Você já enviou o pagamento ou os criptoativos desta ordem?"
          }
          onConfirm={confirmAction}
          onCancel={() => {
            if (!busy && !locked.current) {
              setConfirmation(null);
            }
          }}
          confirmDisabled={busy}
        />
      )}
    </section>
  );
};
