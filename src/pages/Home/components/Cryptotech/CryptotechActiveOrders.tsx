import { useRef, useState } from "react";
import { ConfirmationModalButton } from "src/components/Modal/ConfirmationModalButton";
import { cryptotechError, useChangeCryptotechOrder } from "../../hooks/useCryptotech";
import { buttonClass, Detail, PaymentInstructions, PolicyLinks } from "./OrderDetails";
import {
  decimal,
  formatAsset,
  formatMoney,
  record,
  splitCounterparty,
  units,
  type Order,
} from "./cryptotech";
export const CryptotechActiveOrders = ({
  orders,
  session,
  master,
  document,
}: {
  orders: Order[];
  session: string;
  master: boolean;
  document: string;
}) => {
  const [cancelOrder, setCancelOrder] = useState<Order | null>(null);
  const change = useChangeCryptotechOrder(session);
  const locked = useRef(false);
  const busy = change.status.isPending || change.cancel.isPending;
  const visible = master ? orders : orders.filter((order) => order.User?.document === document);
  const act = async (order: Order, action: "Paid" | "Concluido" | "cancel") => {
    if (busy || locked.current) return;
    if (action === "cancel") {
      setCancelOrder(order);
      return;
    }
    const message =
      action === "Concluido"
        ? "Concluir esta ordem após conferir o pagamento e a entrega dos ativos?"
        : "Você já enviou o pagamento ou os criptoativos desta ordem?";
    if (!window.confirm(message)) return;
    locked.current = true;
    try {
      await change.status.mutateAsync({ id: order.id, status: action });
    } catch {
      /* O hook apresenta a falha. */
    } finally {
      locked.current = false;
    }
  };
  const confirmCancel = async () => {
    if (!cancelOrder || busy || locked.current) return;
    locked.current = true;
    try {
      await change.cancel.mutateAsync(cancelOrder.id);
      setCancelOrder(null);
    } catch {
      /* O hook apresenta a falha. */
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
        const operation = order.tipo === "vendas" ? "BUY" : "SELL";
        let address = {
          wallet: "Não registrada nesta ordem",
          network: "Não registrada nesta ordem",
        };
        try {
          if (typeof metadata.apelido === "string") address = splitCounterparty(metadata.apelido);
        } catch {
          /* Ordens antigas sem carteira registrada. */
        }
        let settlement = order.valor;
        try {
          if (operation === "SELL" && metadata.versao === 1)
            settlement = decimal(units(order.valor, 2) - units(order.taxa, 2), 2);
        } catch {
          /* Preserva o valor original em registros antigos. */
        }
        return (
          <article key={order.id} className="rounded-6 border border-gray-300 p-4">
            <Detail label="Número da ordem">{order.numeroOrdem}</Detail>
            <Detail label="Data">{order.dataHora}</Detail>
            <Detail label="Status">
              {order.status === "Pending"
                ? "Pending — aguardando envio"
                : "Paid — aguardando conferência"}
            </Detail>
            <Detail label="Operação do cliente">
              {operation === "BUY" ? "Compra" : "Venda"} de {formatAsset(order.ativo)}
            </Detail>
            <Detail label="Nome completo">{order.User?.name ?? "Não informado"}</Detail>
            <Detail label="Documento">{order.User?.document ?? "Não informado"}</Detail>
            <Detail label={operation === "BUY" ? "Carteira de recebimento" : "Carteira cadastrada"}>
              {address.wallet}
            </Detail>
            <Detail label="Rede blockchain">{address.network}</Detail>
            <Detail label="Quantidade">
              {order.quantidade} {order.ativo}
            </Detail>
            <Detail label={metadata.versao === 1 ? "Valor bruto" : "Valor da ordem"}>
              {formatMoney(order.valor)}
            </Detail>
            <Detail label="Taxa de processamento estimada">{formatMoney(order.taxa)}</Detail>
            {metadata.versao === 1 && (
              <Detail label={operation === "BUY" ? "Cliente paga" : "Cliente recebe líquido"}>
                {formatMoney(settlement)}
              </Detail>
            )}
            <Detail label="Aceitou os termos e a política de privacidade">
              {metadata.aceitouTermos === true ? "SIM" : "Não informado nesta ordem"}
            </Detail>
            <p className="my-2 text-sm">
              <PolicyLinks />
            </p>
            <PaymentInstructions operation={operation} asset={order.ativo} />
            <p className="my-3 text-sm">
              {operation === "BUY"
                ? "Depois de pagar o Pix, informe o pagamento. A Cryptotech conferirá o recebimento antes de enviar os ativos."
                : "Confirme as condições da operação e a compatibilidade do ativo na rede BSC antes de enviar ao endereço da Cryptotech. Depois da transferência, informe o envio."}{" "}
              As taxas de rede e saque ficam por conta do cliente; confirme a quantidade líquida e
              os custos antes da transferência.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {order.status === "Pending" && (master || order.User?.document === document) && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => {
                    void act(order, "Paid");
                  }}
                >
                  {operation === "BUY" ? "Já paguei" : "Já enviei os criptoativos"}
                </button>
              )}
              {master && order.status === "Paid" && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={busy}
                  onClick={() => {
                    void act(order, "Concluido");
                  }}
                >
                  Concluir ordem
                </button>
              )}
              <button
                type="button"
                className="rounded-6 border border-red-700 px-4 py-2 text-red-700 disabled:opacity-50"
                disabled={busy}
                onClick={() => {
                  void act(order, "cancel");
                }}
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
      {cancelOrder && (
        <ConfirmationModalButton
          text="Excluir esta ordem? O cancelamento não estorna valores já enviados."
          onConfirm={confirmCancel}
          onCancel={() => setCancelOrder(null)}
          confirmDisabled={busy}
        />
      )}
    </section>
  );
};
