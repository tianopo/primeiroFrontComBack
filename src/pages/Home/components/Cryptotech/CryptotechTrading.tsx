import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { InputX } from "src/components/Form/Input/InputX";
import { Select } from "src/components/Form/Select/Select";
import { CardContainer } from "src/components/Layout/CardContainer";
import { normalizeRole, useAccessControl } from "src/routes/context/AccessControl";
import {
  cryptotechError,
  useCreateCryptotechOrder,
  useCryptotechAccount,
  useCryptotechOrders,
  useCryptotechReference,
  useQuoteRefresh,
} from "../../hooks/useCryptotech";
import { BRLInputX } from "./BRLInputX";
import {
  ASSETS,
  calculate,
  FIATS,
  formatAsset,
  formatMoney,
  formatQuote,
  toBackendBRL,
  type Account,
  type Asset,
  type Calculation,
  type Fiat,
  type Operation,
  type Reference,
} from "./cryptotech";
import { CryptotechActiveOrders } from "./CryptotechActiveOrders";
import {
  buttonClass,
  Detail,
  FinalReview,
  OrderDetails,
  PaymentInstructions,
  PolicyLinks,
} from "./OrderDetails";

type Snapshot = {
  account: Account;
  calculation: Calculation;
  reference: Reference;
  reviewStartedAt: number;
};

export const CryptotechTrading = () => {
  const { token, document, acesso, hydrated } = useAccessControl();
  const role = normalizeRole(acesso);
  if (!hydrated || !token || !["user", "master"].includes(role)) return null;
  if (!document)
    return (
      <p role="alert">Documento ausente na sessão. Entre novamente para usar a compra e venda.</p>
    );
  return (
    <TradingContent
      key={`${document}:${role}`}
      document={document}
      master={role === "master"}
      session={`${document}:${role}`}
    />
  );
};
const TradingContent = ({
  document,
  master,
  session,
}: {
  document: string;
  master: boolean;
  session: string;
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [operation, setOperation] = useState<Operation>("BUY");
  const [asset, setAsset] = useState<Asset>("USDT");
  const [fiat, setFiat] = useState<Fiat>("BRL");
  const [amount, setAmount] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [checking, setChecking] = useState(false);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const locked = useRef(false);
  const orders = useCryptotechOrders(session);
  const profile = useCryptotechAccount();
  const create = useCreateCryptotechOrder(session);
  const { acesso } = useAccessControl();
  const ownActive =
    orders.data?.some(
      (order) =>
        order.User?.document === document &&
        (order.status === "Pending" || order.status === "Paid"),
    ) ?? false;
  const reference = useCryptotechReference(
    session,
    asset,
    fiat,
    operation,
    step === 1 && orders.isSuccess && !ownActive,
  );
  const busy = checking || create.isPending;
  const quoteRefresh = useQuoteRefresh(reference.refetch, busy || reference.isFetching);
  let calculation: Calculation | null = null;
  let calculationError = "";
  if (amount && reference.data) {
    try {
      calculation = calculate(amount.trim(), reference.data.price, operation, asset);
    } catch (error: unknown) {
      calculationError = cryptotechError(error);
    }
  }
  const next = async () => {
    if (busy || locked.current || ownActive) return;
    if (fiat !== "BRL") {
      toast.error("USD e EUR são referências. Selecione BRL para criar a ordem.");
      return;
    }
    if (!calculation) {
      toast.error(calculationError || "Informe pelo menos R$ 50,00 e aguarde a cotação.");
      return;
    }
    locked.current = true;
    setChecking(true);
    try {
      const account = await profile.mutateAsync();
      if (account.document !== document)
        throw new Error("O cadastro retornado não corresponde à sua sessão.");
      const current = await orders.refetch();
      if (current.isError) throw current.error;
      if (current.data?.some((order) => order.User?.document === document))
        throw new Error("Você já possui uma ordem em andamento.");
      const fresh = await reference.refetch();
      if (fresh.isError || !fresh.data) throw fresh.error ?? new Error("Cotação indisponível.");
      if (
        fresh.data.asset !== asset ||
        fresh.data.fiat !== fiat ||
        fresh.data.operation !== operation
      )
        throw new Error("A seleção mudou. Confira os valores e prossiga novamente.");
      setSnapshot({
        account,
        reference: fresh.data,
        calculation: calculate(amount.trim(), fresh.data.price, operation, asset),
        reviewStartedAt: Date.now(),
      });
      setAccepted(false);
      setReviewed(false);
      setStep(2);
    } catch (error: unknown) {
      toast.error(cryptotechError(error));
    } finally {
      locked.current = false;
      setChecking(false);
    }
  };
  const finish = async () => {
    if (!snapshot || !accepted || !reviewed || busy || locked.current || ownActive) return;
    if (Date.now() - snapshot.reviewStartedAt >= 300_000) {
      toast.error(
        "O preço pode ter mudado após alguns minutos. Atualize a cotação e confirme os valores novamente.",
      );
      setStep(1);
      setSnapshot(null);
      setAccepted(false);
      setReviewed(false);
      return;
    }
    locked.current = true;
    try {
      await create.mutateAsync({
        document: snapshot.account.document,
        nome: snapshot.account.name,
        apelido: snapshot.account.counterparty,
        ativo: snapshot.reference.asset,
        tipo: snapshot.reference.operation === "BUY" ? "vendas" : "compras",
        quantidade: snapshot.calculation.quantity,
        valor: toBackendBRL(snapshot.calculation.gross),
        valorToken: snapshot.calculation.unitPrice.replace(".", ","),
        taxa: toBackendBRL(snapshot.calculation.fee),
        moeda: "BRL",
        termsAccepted: true,
      });
      setStep(1);
      setSnapshot(null);
      setAccepted(false);
      setReviewed(false);
      setAmount("");
    } catch {
      await orders.refetch();
    } finally {
      locked.current = false;
    }
  };
  return (
    <section className="flex w-full flex-col gap-4" aria-label="Comprar e vender criptoativos">
      {acesso !== "Master" && (
        <CardContainer full>
          <div className="flex flex-col gap-4">
            <h3 className="text-xl font-bold">Comprar ou vender criptoativos</h3>
            {!ownActive && step !== 3 && (
              <PaymentInstructions
                operation={step === 1 ? operation : (snapshot?.reference.operation ?? operation)}
                asset={step === 1 ? asset : (snapshot?.reference.asset ?? asset)}
              />
            )}
            {orders.isPending ? (
              <p>Consultando ordens em andamento...</p>
            ) : orders.isError ? (
              <p role="alert" className="text-red-700">
                {cryptotechError(orders.error)}
              </p>
            ) : ownActive ? (
              <p>
                Você já possui uma ordem Pending ou Paid. Aguarde a conclusão ou cancele a ordem
                para criar outra.
              </p>
            ) : (
              <>
                <p className="font-semibold">Passo {step} de 3</p>
                {step === 1 && (
                  <div className="flex flex-col gap-3">
                    <h4 className="font-bold">Escolha a operação e confira a estimativa</h4>
                    <Select
                      title="Operação"
                      options={["Comprar criptoativos", "Vender criptoativos"]}
                      value={operation === "BUY" ? "Comprar criptoativos" : "Vender criptoativos"}
                      onChange={(event) =>
                        setOperation(event.target.value === "Comprar criptoativos" ? "BUY" : "SELL")
                      }
                      disabled={busy}
                    />
                    <Select
                      title={operation === "BUY" ? "Pagar com" : "Receber em"}
                      options={[...FIATS]}
                      value={fiat}
                      onChange={(event) => {
                        const value = event.target.value;
                        if (FIATS.includes(value as Fiat)) setFiat(value as Fiat);
                      }}
                      disabled={busy}
                    />
                    <Select
                      title="Criptoativo"
                      options={ASSETS.map(formatAsset)}
                      value={formatAsset(asset)}
                      onChange={(event) => {
                        const value = ASSETS.find(
                          (symbol) => formatAsset(symbol) === event.target.value,
                        );
                        if (value) setAsset(value);
                      }}
                      disabled={busy}
                    />
                    <BRLInputX
                      title={operation === "BUY" ? "Valor a pagar" : "Valor bruto da venda"}
                      value={amount}
                      onChange={setAmount}
                      disabled={busy}
                    />
                    <InputX
                      index="cryptotech"
                      title={operation === "BUY" ? "Quantidade a receber" : "Quantidade a vender"}
                      value={calculation ? `${calculation.quantity} ${asset}` : ""}
                      readOnly
                    />
                    {reference.isFetching && <p>Consultando a Binance...</p>}
                    {reference.isError && (
                      <p role="alert" className="text-red-700">
                        {cryptotechError(reference.error)}
                      </p>
                    )}
                    {reference.data && !reference.isError && (
                      <p className="text-sm">
                        Referência Binance: 1 {asset} = {formatMoney(reference.data.price, fiat)}.{" "}
                        {reference.data.source === "BINANCE_P2P"
                          ? "Referência P2P."
                          : "Referência Spot convertida por USDT/P2P."}
                      </p>
                    )}
                    {calculationError && (
                      <p role="alert" className="text-red-700">
                        {calculationError}
                      </p>
                    )}
                    {calculation && (
                      <div className="rounded-6 bg-gray-50 p-3">
                        <Detail label="Cotação ajustada aproximada">
                          {formatQuote(calculation.unitPrice, fiat)}
                        </Detail>
                        <Detail label="Taxa de processamento aproximada, já incluída no preço">
                          {calculation.feePercent.replace(".", ",")}% (
                          {formatMoney(calculation.fee, fiat)})
                        </Detail>
                        <Detail
                          label={
                            operation === "BUY"
                              ? "Você paga aproximadamente"
                              : "Você recebe líquido aproximadamente"
                          }
                        >
                          {formatMoney(calculation.settlement, fiat)}
                        </Detail>
                        <p className="mt-2 text-sm">
                          Valores estimados antes das taxas de rede e saque. O ajuste incide sobre a
                          cotação e não será somado novamente.
                        </p>
                      </div>
                    )}
                    <p className="text-sm">
                      Mínimo de R$ 50,00. Abaixo de R$ 200,00: 10%. De R$ 200,00 até R$ 999,99: 3%.
                      A partir de R$ 1.000,00: 1,0% em moedas centralizadas; nos demais ativos, 3%.
                      O ajuste aumenta a cotação na sua compra e reduz a cotação na sua venda.
                    </p>
                    <p className="text-sm">
                      A carteira e a rede serão obtidas da sua conta CRYPTOTECH. Confira se a rede
                      cadastrada aceita o ativo escolhido. Os valores são estimativas sujeitas à
                      conferência da Cryptotech.
                    </p>
                    {fiat !== "BRL" && (
                      <p className="font-semibold text-amber-800">
                        USD e EUR servem apenas para referência. Selecione BRL para continuar.
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={
                          busy ||
                          fiat !== "BRL" ||
                          !calculation ||
                          reference.isFetching ||
                          reference.isError
                        }
                        onClick={() => {
                          void next();
                        }}
                      >
                        {checking ? "Conferindo cadastro..." : "Prosseguir"}
                      </button>
                      <button
                        type="button"
                        className="rounded-6 border px-4 py-2 disabled:opacity-50"
                        disabled={busy || reference.isFetching || quoteRefresh.seconds > 0}
                        onClick={() => {
                          void quoteRefresh.refresh();
                        }}
                      >
                        {quoteRefresh.seconds > 0
                          ? `Atualizar em ${quoteRefresh.seconds}s`
                          : "Atualizar cotação"}
                      </button>
                    </div>
                  </div>
                )}
                {step === 2 && snapshot && (
                  <div className="flex flex-col gap-3">
                    <h4 className="font-bold">Confirme os detalhes da transação</h4>
                    <OrderDetails
                      account={snapshot.account}
                      calculation={snapshot.calculation}
                      operation={snapshot.reference.operation}
                      asset={snapshot.reference.asset}
                      fiat={snapshot.reference.fiat}
                    />
                    <p className="text-sm">
                      A carteira e a rede vieram do seu cadastro. Se estiverem incorretas ou não
                      forem compatíveis com o ativo, atualize o cadastro antes de continuar.
                    </p>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={accepted}
                        onChange={(event) => setAccepted(event.target.checked)}
                        className="mt-1 h-5 w-5"
                      />
                      <span>
                        Li e concordo com os <PolicyLinks /> e confirmei os dados desta solicitação.
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-6 border px-4 py-2"
                        onClick={() => {
                          setStep(1);
                          setAccepted(false);
                        }}
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={!accepted}
                        onClick={() => {
                          setReviewed(false);
                          setStep(3);
                        }}
                      >
                        Revisar ordem
                      </button>
                    </div>
                  </div>
                )}
                {step === 3 && snapshot && (
                  <div className="flex flex-col gap-3">
                    <h4 className="font-bold">Revisão final</h4>
                    <FinalReview
                      account={snapshot.account}
                      calculation={snapshot.calculation}
                      operation={snapshot.reference.operation}
                      asset={snapshot.reference.asset}
                      fiat={snapshot.reference.fiat}
                    />
                    <Detail label="Aceitou os termos e a política de privacidade">
                      {accepted ? "SIM" : "NÃO"}
                    </Detail>
                    <p>
                      <PolicyLinks />
                    </p>
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={reviewed}
                        onChange={(event) => setReviewed(event.target.checked)}
                        disabled={busy}
                        className="mt-1 h-5 w-5"
                      />
                      <span>
                        Revisei o destino e a rede, entendi que os valores são aproximados e que os
                        custos de rede e saque ficam por minha conta.
                      </span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-6 border px-4 py-2"
                        disabled={busy}
                        onClick={() => setStep(2)}
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        className={buttonClass}
                        disabled={!accepted || !reviewed || busy}
                        onClick={() => {
                          void finish();
                        }}
                      >
                        {create.isPending ? "Criando..." : "Criar Ordem"}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
            <button
              type="button"
              className="self-start rounded-6 border px-4 py-2"
              disabled={orders.isFetching || busy}
              onClick={() => {
                void orders.refetch();
              }}
            >
              {orders.isFetching ? "Atualizando ordens..." : "Atualizar ordens"}
            </button>
          </div>
        </CardContainer>
      )}
      {orders.isSuccess && (
        <CardContainer full>
          <CryptotechActiveOrders
            orders={orders.data}
            document={document}
            session={session}
            master={master}
          />
        </CardContainer>
      )}
    </section>
  );
};
