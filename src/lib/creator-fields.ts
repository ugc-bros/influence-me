// What each field of the creator profile lets in while someone types.
// The rules in creator-input still decide whether the result is valid.

const cut = (max: number) => (value: string) => [...value].slice(0, max).join("");
const code = (max: number) => (value: string) => cut(max)(value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ""));

/** 10 digits, or up to 15 after a +. Spaces and hyphens are welcome and do not count. */
function phone(value: string) {
  const digits = value.replace(/\D/g, "");
  const international = value.trim().startsWith("+");
  // Pasted with Mexico's code and no +. Cutting it would leave another number.
  if (!international && digits.length === 12 && digits.startsWith("52")) return "+" + digits;
  const max = international ? 15 : 10;
  let count = 0;
  return [...value.trimStart()].filter((char, index) =>
    /\d/.test(char) ? ++count <= max : (char === "+" && index === 0) || (/[ ().-]/.test(char) && count < max)).join("");
}

/** The handle alone, also when the whole address of the account is pasted. */
function handle(value: string, platform?: string) {
  // A Facebook profile without a username has a number in its address.
  const id = value.match(/facebook\.com\/profile\.php\?(?:.*&)?id=(\d+)/i)?.[1];
  if (id) return id;
  const path = value.trim().match(/^(?:https?:\/\/)?(?:[\w-]+\.)+com\/([^/?#]*)/i)?.[1];
  return cut(platform === "facebook" ? 50 : 30)((path ?? value).trim().replace(/^@/, ""));
}

export const limits = {
  username: cut(30), display_name: cut(80), handle,
  legal_first_name: cut(100), legal_last_name: cut(100), birth_date: (value: string) => value, phone, city: cut(100),
  rfc: code(13), curp: code(18), legal_name: cut(300), tax_regime: (value: string) => value,
  zip_code: (value: string) => cut(5)(value.replace(/\D/g, "")),
};
