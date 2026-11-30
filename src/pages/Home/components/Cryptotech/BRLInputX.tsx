import { useLayoutEffect, useRef, type ChangeEvent } from "react";
import { InputX } from "src/components/Form/Input/InputX";
import { formatBRLAmountFromDigits } from "./cryptotech";
export const BRLInputX = ({
  title,
  value,
  onChange,
  disabled,
}: {
  title: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const caretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const input = inputRef.current;
    const caret = caretRef.current;
    if (input && caret !== null && document.activeElement === input)
      input.setSelectionRange(
        Math.min(caret, input.value.length),
        Math.min(caret, input.value.length),
      );
    caretRef.current = null;
  }, [value]);
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const raw = input.value;
    const caret = input.selectionStart ?? raw.length;
    const digits = raw.replace(/\D/g, "");
    const normalized = digits.replace(/^0+(?=\d{3,})/, "");
    const before = raw.slice(0, caret).replace(/\D/g, "").length;
    const index =
      Math.max(0, before - Math.min(before, digits.length - normalized.length)) +
      Math.max(0, 3 - normalized.length);
    const formatted = formatBRLAmountFromDigits(normalized);
    let position = 0;
    let count = 0;
    while (position < formatted.length && count < index) {
      if (/\d/.test(formatted[position])) count++;
      position++;
    }
    inputRef.current = input;
    caretRef.current = position;
    onChange(formatted);
  };
  return (
    <InputX
      index="cryptotech"
      title={title}
      placeholder="0,00"
      value={value}
      onChange={handleChange}
      disabled={disabled}
      required
    />
  );
};
