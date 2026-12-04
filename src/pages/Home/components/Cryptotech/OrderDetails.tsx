import type { ReactNode } from "react";
import {
  BSC_ADDRESS,
  formatAsset,
  formatMoney,
  formatQuote,
  PIX_KEY,
  PRIVACY_URL,
  splitCounterparty,
  TERMS_URL,
  type Account,
  type Calculation,
  type Fiat,
  type Operation,
} from "./cryptotech";
import { useAccessControl, normalizeRole } from "src/routes/context/AccessControl";
export const buttonClass =
  "rounded-6 bg-blue-600 px-4 py-2 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
export const Detail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-wrap justify-between gap-2 border-b border-gray-200 py-2">
    <span>{label}</span>
    <strong className="break-all text-right">{children}</strong>
  </div>
);
const AccountNetworkDetails = ({
  counterparty,
  operation,
  label,
}: {
  counterparty: string;
  operation: Operation;
  label: string;
}) => {
  const { acesso } = useAccessControl();
  const { network, pixKey } = splitCounterparty(counterparty);

  return (
    <>
      <Detail label={label}>{network}</Detail>

      {normalizeRole(acesso) === "master" && operation === "SELL" && pixKey && (
        <Detail label="Chave Pix da contraparte">
          <span className="select-all break-all font-mono text-lg font-bold text-blue-900">
            {pixKey}
          </span>
        </Detail>
      )}
    </>
  );
};
export const PolicyLinks = () => (
  <>
    <a
      href={TERMS_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-700 underline"
    >
      Termos de Uso
    </a>{" "}
    e{" "}
    <a
      href={PRIVACY_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="text-blue-700 underline"
    >
      Política de Privacidade
    </a>
  </>
);
export const PaymentInstructions = ({
  operation,
  asset,
}: {
  operation: Operation;
  asset: string;
}) => (
  <div className="rounded-6 bg-blue-50 p-3">
    <p className="font-semibold">
      {operation === "BUY"
        ? "Chave Pix da Cryptotech para sua compra:"
        : `Endereço da Cryptotech para sua venda de ${asset}:`}
    </p>
    <p className="select-all break-all">{operation === "BUY" ? PIX_KEY : BSC_ADDRESS}</p>
    {operation === "SELL" && (
      <>
        <p className="font-semibold">Rede: BSC (BNB Smart Chain).</p>
        <p className="text-sm">
          Confirme se a versão de {asset} nessa rede é aceita pela Cryptotech. O mesmo símbolo em
          outra rede ou contrato pode representar um ativo diferente. Não envie pela rede nativa de
          BTC, SOL ou outra blockchain para este destino BSC.
        </p>
      </>
    )}
    <p className="text-sm">
      {operation === "BUY"
        ? "Confira o favorecido e as condições antes de pagar."
        : "Confirme o ativo, a rede, o contrato do token quando aplicável e as condições da operação antes de transferir."}{" "}
      Criar a ordem não confirma pagamento nem executa transferências.
    </p>
  </div>
);
export const OrderDetails = ({
  account,
  calculation,
  operation,
  asset,
  fiat,
}: {
  account: Account;
  calculation: Calculation;
  operation: Operation;
  asset: string;
  fiat: Fiat;
}) => (
  <div className="rounded-6 bg-gray-50 p-3">
    <Detail label="Operação">
      {operation === "BUY" ? "Compra de criptoativos" : "Venda de criptoativos"}
    </Detail>
    <Detail label="Nome completo">{account.name}</Detail>
    <Detail label="Documento">{account.document}</Detail>
    <Detail label={operation === "BUY" ? "Carteira de recebimento" : "Carteira cadastrada"}>
      {account.wallet}
    </Detail>
    <AccountNetworkDetails
      counterparty={account.counterparty}
      operation={operation}
      label="Rede blockchain"
    />
    <Detail label="Criptoativo">{formatAsset(asset)}</Detail>
    <Detail label="Valor bruto">{formatMoney(calculation.gross, fiat)}</Detail>
    <Detail label="Cotação ajustada aproximada">{formatQuote(calculation.unitPrice, fiat)}</Detail>
    <Detail label="Ajuste comercial aproximado">
      {calculation.feePercent.replace(".", ",")}% ({formatMoney(calculation.fee, fiat)})
    </Detail>
    <Detail label={operation === "BUY" ? "Você paga" : "Você recebe líquido"}>
      {formatMoney(calculation.settlement, fiat)}
    </Detail>
    <Detail label={operation === "BUY" ? "Quantidade a receber" : "Quantidade a vender"}>
      {calculation.quantity} {asset}
    </Detail>
    <p className="mt-2 text-sm">
      Estimativa antes das taxas de rede e saque. O ajuste comercial já está incluído na cotação e
      não é somado novamente.
    </p>
  </div>
);
export const FinalReview = ({
  account,
  calculation,
  operation,
  asset,
  fiat,
}: {
  account: Account;
  calculation: Calculation;
  operation: Operation;
  asset: string;
  fiat: Fiat;
}) => (
  <div className="flex flex-col gap-3">
    <p>Antes de criar a ordem, reafirme o destino, a rede e os custos da operação.</p>
    <Detail label="Cliente">
      {account.name} — {account.document}
    </Detail>
    <Detail label="Operação">
      {operation === "BUY" ? "Compra" : "Venda"} de {formatAsset(asset)}
    </Detail>
    <Detail
      label={operation === "BUY" ? "Você paga aproximadamente" : "Você recebe aproximadamente"}
    >
      {formatMoney(calculation.settlement, fiat)}
    </Detail>
    <Detail
      label={
        operation === "BUY"
          ? "Quantidade estimada antes das taxas de rede"
          : "Quantidade estimada a enviar"
      }
    >
      {calculation.quantity} {asset}
    </Detail>
    <Detail
      label={operation === "BUY" ? "Sua carteira de recebimento" : "Carteira cadastrada do cliente"}
    >
      {account.wallet}
    </Detail>
    <AccountNetworkDetails
      counterparty={account.counterparty}
      operation={operation}
      label="Rede cadastrada do cliente"
    />
    <Detail label="Ajuste comercial aproximado, já incluído no preço">
      {calculation.feePercent.replace(".", ",")}% ({formatMoney(calculation.fee, fiat)})
    </Detail>
    <PaymentInstructions operation={operation} asset={asset} />
    <ul className="list-disc space-y-2 rounded-6 bg-amber-50 p-4 pl-8 text-sm">
      <li>
        Preço, taxa de processamento e quantidade exibidos são estimativas. A cotação pode variar;
        confirme os valores finais e as condições com a Cryptotech antes de transferir.
      </li>
      <li>
        As taxas de rede, saque e transferência ficam por sua conta, tanto na compra quanto na
        venda, e não estão incluídas nesta estimativa de processamento. Confirme o valor e a forma
        de cobrança antes da operação.
      </li>
      <li>
        {operation === "BUY"
          ? "Custos de envio podem reduzir a quantidade líquida recebida na sua carteira. Confira sua carteira, a rede de recebimento e a compatibilidade do ativo."
          : "Confira quanto chegará à Cryptotech após eventuais descontos de saque. O destino do envio é o endereço BSC da Cryptotech indicado acima, e a versão do ativo nessa rede precisa estar confirmada."}
      </li>
      <li>
        Transfira somente conforme os prazos e as condições combinados. Criar a ordem registra uma
        solicitação; não confirma pagamento ou recebimento.
      </li>
      <li>
        Proteja sua carteira, chaves e credenciais. Na venda, os ativos devem ser de sua legítima
        propriedade e origem lícita.
      </li>
      <li>
        O cancelamento da ordem não reverte Pix nem transferências blockchain já executadas.
        Endereço, rede ou token incorretos podem resultar em perda de recursos e recuperação
        inviável.
      </li>
      <li>
        Use “Já paguei” ou “Já enviei os criptoativos” somente depois de efetuar a transferência.
        Aguarde a conferência e não envie valores novamente por conta própria.
      </li>
    </ul>
  </div>
);
