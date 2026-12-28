import { crc32 } from "node:zlib";

/** Sıkıştırmasız küçük bir ZIP kurar; kötü niyetli adlar ve öznitelikler de yazılabilir. */
export function zipOf(entries: [name: string, content: string | Buffer][], { mode = 0o100644, flags = 0x800, claimedSize }: { mode?: number; flags?: number; claimedSize?: number } = {}) {
  const locals: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of entries) {
    const data = Buffer.from(content);
    const file = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(flags, 6);
    local.writeUInt32LE(crc32(data), 14); local.writeUInt32LE(data.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(file.length, 26);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE((3 << 8) | 20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(flags, 8);
    if (claimedSize) head.writeUInt16LE(8, 10);
    head.writeUInt32LE(crc32(data), 16); head.writeUInt32LE(data.length, 20); head.writeUInt32LE(claimedSize ?? data.length, 24); head.writeUInt16LE(file.length, 28);
    head.writeUInt32LE((mode << 16) >>> 0, 38); head.writeUInt32LE(offset, 42);
    locals.push(local, file, data);
    central.push(head, file);
    offset += 30 + file.length + data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
