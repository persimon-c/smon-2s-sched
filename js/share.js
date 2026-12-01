const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(value) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function encodeShare({ sectionIds = [], customBlocks = [], sections = [] } = {}) {
  const payload = JSON.stringify({ v: 1, s: sectionIds, c: customBlocks, x: sections });
  if (typeof CompressionStream === 'function') {
    try {
      const stream = new CompressionStream('deflate');
      const writer = stream.writable.getWriter();
      writer.write(textEncoder.encode(payload));
      writer.close();
      const buffer = await new Response(stream.readable).arrayBuffer();
      return `v=1&z=${bytesToBase64Url(new Uint8Array(buffer))}`;
    } catch {
      // fall through to the plain format
    }
  }
  const params = new URLSearchParams({ v: '1', s: sectionIds.join(',') });
  if (customBlocks.length) params.set('c', JSON.stringify(customBlocks));
  if (sections.length) params.set('x', JSON.stringify(sections));
  return params.toString();
}

export async function decodeShare(hash) {
  const raw = String(hash || '').replace(/^#/, '');
  if (!raw) return null;
  const params = new URLSearchParams(raw);
  if (params.get('v') !== '1') return null;

  const compressed = params.get('z');
  if (compressed) {
    if (typeof DecompressionStream !== 'function') return null;
    try {
      const stream = new DecompressionStream('deflate');
      const writer = stream.writable.getWriter();
      writer.write(base64UrlToBytes(compressed));
      writer.close();
      const payload = JSON.parse(await new Response(stream.readable).text());
      return {
        sectionIds: payload.s || [],
        customBlocks: payload.c || [],
        sections: payload.x || [],
      };
    } catch {
      return null;
    }
  }

  let customBlocks = [];
  let sections = [];
  try {
    customBlocks = params.get('c') ? JSON.parse(params.get('c')) : [];
  } catch {
    customBlocks = [];
  }
  try {
    sections = params.get('x') ? JSON.parse(params.get('x')) : [];
  } catch {
    sections = [];
  }
  return {
    sectionIds: (params.get('s') || '').split(',').filter(Boolean),
    customBlocks,
    sections,
  };
}
