const enc = new TextEncoder();

export function base64urlEncode(input) {
  const bytes = typeof input === "string"
    ? enc.encode(input)
    : new Uint8Array(input);

  let binary = "";

  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }

  return btoa(binary)
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}