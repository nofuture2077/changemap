// Changemaps can travel inside the URL: #z=<deflate-raw, base64url>&z=…
// The part after # never reaches a server, so a shared link keeps the change private to whoever has it.

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pipe(data: BlobPart, stream: CompressionStream | DecompressionStream): Promise<Response> {
  return new Response(new Blob([data]).stream().pipeThrough(stream));
}

export async function pack(json: string): Promise<string> {
  const bytes = new Uint8Array(await (await pipe(json, new CompressionStream('deflate-raw'))).arrayBuffer());
  let out = '';
  // In chunks, so long files do not overflow the argument list of fromCharCode
  for (let i = 0; i < bytes.length; i += 3 * 8192) out += toBase64Url(bytes.subarray(i, i + 3 * 8192));
  return out;
}

export async function unpack(packed: string): Promise<string> {
  const bytes = Uint8Array.from(atob(packed.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return (await pipe(bytes, new DecompressionStream('deflate-raw'))).text();
}

/** The packed changemaps in a location hash */
export const packedIn = (hash: string): string[] => new URLSearchParams(hash.replace(/^#/, '')).getAll('z');

export async function linkTo(docs: unknown[]): Promise<string> {
  const parts = await Promise.all(docs.map(async (d) => `z=${await pack(JSON.stringify(d))}`));
  return `${location.origin}${location.pathname}#${parts.join('&')}`;
}
