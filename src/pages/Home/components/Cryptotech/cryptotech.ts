export const PIX_KEY = "ab512de6-aa7b-4750-8321-914416061baa";
export const TERMS_URL = "/policy/tu.pdf";
export const PRIVACY_URL = "/policy/pp.pdf";
export const ASSETS = [
  "USDT",
  "USDC",
  "DAI",
  "FDUSD",
  "BTC",
  "ETH",
  "SOL",
  "BNB",
  "DOGE",
  "SHIB",
  "XRP",
] as const;
export const REFERENCE_ASSETS: readonly string[] = [
  "BTC",
  "USDC",
  "FDUSD",
  "BNB",
  "ETH",
  "DOGE",
  "SOL",
  "USDT",
];
export const FIATS = ["BRL", "USD", "EUR"] as const;
export type Asset = (typeof ASSETS)[number];
export type Fiat = (typeof FIATS)[number];
export type Operation = "BUY" | "SELL";
export type Status = "Pending" | "Paid" | "Concluído";
export type Account = {
  userId: string;
  name: string;
  document: string;
  counterparty: string;
  wallet: string;
  network: string;
  pixKey: string;
};
export type Reference = {
  asset: Asset;
  fiat: Fiat;
  operation: Operation;
  price: string;
  source: "BINANCE_P2P" | "BINANCE_SPOT_USDT_P2P";
  obtainedAt: number;
};
export type Calculation = {
  gross: string;
  fee: string;
  feePercent: string;
  net: string;
  quantity: string;
  unitPrice: string;
  settlement: string;
};
export type Order = {
  id: string;
  numeroOrdem: string;
  dataHora: string;
  exchange: string;
  ativo: string;
  quantidade: string;
  valor: string;
  valorToken: string;
  taxa: string;
  tipo: "compras" | "vendas";
  moeda: "BRL";
  status: Status;
  User: { name: string; document: string } | null;
  detalhes?: unknown;
};
export type CreateOrder = {
  document: string;
  nome: string;
  apelido: string;
  ativo: Asset;
  tipo: Order["tipo"];
  quantidade: string;
  valor: string;
  valorToken: string;
  taxa: string;
  moeda: "BRL";
  termsAccepted: true;
};

export const orderTypeForViewer = (tipo: Order["tipo"], master: boolean): Order["tipo"] =>
  master ? tipo : tipo === "compras" ? "vendas" : "compras";

export const record = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
export const scale = (precision: number): bigint => BigInt(`1${"0".repeat(precision)}`);
export const units = (value: string, precision: number): bigint => {
  if (!/^\d{1,16}(?:[.,]\d+)?$/.test(value))
    throw new Error("Informe um número válido, sem separadores de milhar.");
  const [whole, fraction = ""] = value.replace(",", ".").split(".");
  if (fraction.length > precision) throw new Error(`Use no máximo ${precision} casas decimais.`);
  return BigInt(whole) * scale(precision) + BigInt(fraction.padEnd(precision, "0") || "0");
};
export const decimal = (value: bigint, precision: number): string => {
  const raw = value.toString().padStart(precision + 1, "0");
  return precision ? `${raw.slice(0, -precision)}.${raw.slice(-precision)}` : raw;
};
export const validPrice = (value: unknown): string | null => {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const price = String(value).trim();
  try {
    return units(price, 18) > BigInt(0) ? price : null;
  } catch {
    return null;
  }
};
export const calculate = (
  amount: string,
  price: string,
  operation: Operation,
  asset: Asset,
): Calculation => {
  const cents = units(amount, 2);
  const reference = units(price, 18);
  if (cents < BigInt(5000)) throw new Error("O valor mínimo é 50,00. Ordens somente em BRL.");
  if (cents > BigInt("999999999999")) throw new Error("Valor acima do limite desta aplicação.");
  if (reference <= BigInt(0)) throw new Error("Cotação indisponível.");
  const reduced = ["DAI", "USDC", "USDT", "FDUSD"].includes(asset);
  const bps =
    cents < BigInt(20000)
      ? 1000 // Abaixo de R$ 200: 10%
      : cents < BigInt(100000) || !reduced
        ? 300 // De R$ 200 até R$ 999,99 ou outros ativos: 3%
        : 100; // A partir de R$ 1.000 nos ativos acima: 0,3%
  const base = BigInt(10000);
  const factor = base + BigInt(operation === "BUY" ? bps : -bps);
  const unitPrice = (reference * factor + base / BigInt(2)) / base;
  if (unitPrice <= BigInt(0))
    throw new Error("Cotação insuficiente para a precisão desta aplicação.");
  const net =
    operation === "BUY"
      ? (cents * base + factor / BigInt(2)) / factor
      : (cents * factor + base / BigInt(2)) / base;
  const fee = cents - net;
  const numerator = cents * scale(18) * scale(8);
  const denominator = BigInt(100) * (operation === "BUY" ? unitPrice : reference);
  const quantity =
    operation === "BUY"
      ? numerator / denominator
      : (numerator + denominator - BigInt(1)) / denominator;
  if (quantity <= BigInt(0))
    throw new Error("Valor insuficiente para a precisão de 8 casas do ativo.");
  if (quantity >= scale(24))
    throw new Error("Quantidade acima do limite de 16 casas inteiras desta aplicação.");
  return {
    gross: decimal(cents, 2),
    fee: decimal(fee, 2),
    feePercent: decimal(BigInt(bps), 2),
    net: decimal(net, 2),
    quantity: decimal(quantity, 8),
    unitPrice: decimal(unitPrice, 18),
    settlement: decimal(operation === "BUY" ? cents : net, 2),
  };
};

export const splitCounterparty = (counterparty: string) => {
  const value = counterparty.trim();

  const bracketed = /^\[([^\[\]]+)\]\s*\[([^\[\]]+)\]\s*\[([^\[\]]+)\]$/.exec(value);

  const invalid = () =>
    new Error("Cadastre a conta CRYPTOTECH como 'endereçoDaCarteira rede chavePix'.");

  let wallet: string;
  let network: string;
  let pixKey: string;

  if (bracketed) {
    wallet = bracketed[1].trim();
    network = bracketed[2].trim();
    pixKey = bracketed[3].trim();
  } else {
    if (/[\[\]]/.test(value)) throw invalid();

    const parts = value.split(/\s+/);

    wallet = parts.shift() ?? "";
    network = parts.shift() ?? "";
    pixKey = parts.join(" ");
  }

  if (!wallet || !network || !pixKey) throw invalid();

  return { wallet, network, pixKey };
};

export const formatQuote = (value: string, fiat: string = "BRL"): string => {
  const price = units(value, 18);
  const divisor = scale(15);
  const rounded = (price + divisor / BigInt(2)) / divisor;
  return price > BigInt(0) && rounded === BigInt(0)
    ? `< 0,001 ${fiat}`
    : formatMoney(decimal(rounded, 3), fiat);
};

export const formatMoney = (value: string, fiat: string = "BRL") =>
  `${value.replace(".", ",")} ${fiat}`;
export const formatAsset = (value: string) => (value === "SHIB" ? "SHIBA (SHIB)" : value);
// endereço de carteira BSC BingX
export const BSC_ADDRESS = "0x8a8035c66787d541202c8b1ab90ebac1c0b7de39";
export const formatBRLAmountFromDigits = (value: unknown): string => {
  const digits = String(value ?? "")
    .replace(/\D/g, "")
    .replace(/^0+(?=\d{3,})/, "");
  if (!digits) return "";
  const padded = digits.padStart(3, "0");
  return `${padded.slice(0, -2)},${padded.slice(-2)}`;
};
export const toBackendBRL = (value: string): string =>
  decimal(units(value, 2), 2).replace(".", ",");
