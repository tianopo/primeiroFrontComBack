import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InputSearch } from "../components/InputSearch";
import "../cryptoTech.css";

export const SectionIntroduction = () => {
  const [project, setProject] = useState("");
  const { t: translator } = useTranslation();
  const t = (t: string) => translator(`introduction.${t}`);

  return (
    <section className="flex w-full flex-col justify-between gap-2 lg:flex-row lg:items-end">
      <div>
        <h2 className="section-1-text text-white">{t("trading")}</h2>
        <h2
          className="section-1-text text-transparent"
          style={{
            WebkitTextStroke: "1px white",
          }}
        >
          {t("crypto")} @
        </h2>
        <h2 className="section-1-text text-white">{t("intermediate")}</h2>
        <h5 className="z-50 font-extralight tracking-wider text-white">{t("negociateCrypto")}</h5>
      </div>
      <div className="container-opacity-light w-full lg:w-[calc(50%-1rem)]">
        <h4 className="text-36 font-medium text-white text-opacity-75">
          {t("exchangesAndContract")}
        </h4>
        <InputSearch
          title={`${t("search")}`}
          placeholder={`${t("search")}`}
          value={project}
          onChange={(e) => setProject(e.target.value)}
          busca
          options={[
            {
              label: "Bybit",
              link: "https://www.bybit.com/en/fiat/trade/otc/profile/s839905d4dc8d447a8f5ff55859dcd1d0/USDT/BRL/item",
            },
            {
              label: "Kucoin",
              link: "https://www.kucoin.com/pt/otc/merchant?id=67a0d7b59fd9f300014ea947",
            },
            {
              label: "MEXC",
              link: "https://www.mexc.com/buy-crypto/merchant/ab908cfcf2fe49269820d4e21727eaef",
            },
            {
              label: "Gate.io",
              link: "https://www.gate.com/pt-br/p2p/user/yoE7a2f5n5X1k8oHDA6MNFJAcMa4WX",
            },
            {
              label: "Bitget",
              link: "https://www.bitget.com/pt/p2p-trade/user/b0b24b718abb3c5fa097",
            },
            {
              label: "Binance",
              link: "https://c2c.binance.com/pt-BR/advertiserDetail?advertiserNo=sa159a608455a3c908a7533dd32883c35",
            },
            {
              label: t("contactMyself"),
              link: "https://api.whatsapp.com/send?phone=5512992546355",
            },
          ]}
        />
      </div>
    </section>
  );
};
