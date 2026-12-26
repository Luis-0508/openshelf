'use strict';
// Binary VDF (shortcuts.vdf) and text VDF (loginusers, libraryfolders, appmanifest).
// Binary maps are kept as ordered [{type, key, value}] lists so foreign entries survive a round trip.

const T = { MAP: 0x00, STRING: 0x01, INT32: 0x02, FLOAT: 0x03, UINT64: 0x07, END: 0x08, INT64: 0x0a };
const RAW_SIZE = { [T.FLOAT]: 4, [T.UINT64]: 8, [T.INT64]: 8 };

function parseBinary(buf) {
  let pos = 0;
  const cstr = () => {
    const end = buf.indexOf(0, pos);
    if (end < 0) throw new Error('shortcuts.vdf: unterminated string');
    const s = buf.toString('utf8', pos, end);
    pos = end + 1;
    return s;
  };
  const map = () => {
    const out = [];
    for (;;) {
      if (pos >= buf.length) throw new Error('shortcuts.vdf: unexpected end of file');
      const type = buf[pos++];
      if (type === T.END) return out;
      const key = cstr();
      if (type === T.MAP) out.push({ type, key, value: map() });
      else if (type === T.STRING) out.push({ type, key, value: cstr() });
      else if (type === T.INT32) {
        if (pos + 4 > buf.length) throw new Error('shortcuts.vdf: unexpected end of file');
        out.push({ type, key, value: buf.readInt32LE(pos) });
        pos += 4;
      } else if (RAW_SIZE[type]) {
        out.push({ type, key, value: Buffer.from(buf.subarray(pos, pos + RAW_SIZE[type])) });
        pos += RAW_SIZE[type];
      } else throw new Error(`shortcuts.vdf: unknown field type ${type}`);
    }
  };
  return map();
}

function serializeBinary(root) {
  const parts = [];
  const cstr = (s) => {
    if (s.includes('\0')) throw new Error('VDF strings cannot contain NUL');
    parts.push(Buffer.from(s, 'utf8'), Buffer.from([0]));
  };
  const map = (fields) => {
    for (const { type, key, value } of fields) {
      parts.push(Buffer.from([type]));
      cstr(key);
      if (type === T.MAP) map(value);
      else if (type === T.STRING) cstr(value);
      else if (type === T.INT32) {
        const b = Buffer.alloc(4);
        b.writeInt32LE(value | 0);
        parts.push(b);
      } else parts.push(value);
    }
    parts.push(Buffer.from([T.END]));
  };
  map(root);
  return Buffer.concat(parts);
}

const field = (fields, key) => fields.find((f) => f.key.toLowerCase() === key.toLowerCase())?.value;

function parseText(text) {
  const re = /"((?:\\.|[^"\\])*)"|([{}])|\/\/[^\n]*/g;
  const root = {};
  const stack = [root];
  let key = null;
  for (let m; (m = re.exec(text)); ) {
    const top = stack[stack.length - 1];
    if (m[2] === '{') {
      if (key === null) continue;
      stack.push((top[key.toLowerCase()] = {}));
      key = null;
    } else if (m[2] === '}') {
      if (stack.length > 1) stack.pop();
      key = null;
    } else if (m[1] !== undefined) {
      const s = m[1].replace(/\\(.)/g, (_, c) => (c === 'n' ? '\n' : c === 't' ? '\t' : c));
      if (key === null) key = s;
      else {
        top[key.toLowerCase()] = s;
        key = null;
      }
    }
  }
  return root;
}

module.exports = { T, parseBinary, serializeBinary, parseText, field };
