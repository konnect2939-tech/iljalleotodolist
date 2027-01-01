// 여러 파일을 zip 하나로 (메모 웹 import.js에서 가져옴)
const Zip = (() => {
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const b of bytes) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  // 압축 없는(store) zip. 라이브러리 없이 .md 묶음 내보내기용
  function make(files) {
    const enc = new TextEncoder();
    const parts = [], central = [], used = new Set();
    let offset = 0;
    for (const f of files) {
      let name = f.name, n = 1;
      while (used.has(name.toLowerCase())) name = f.name.replace(/(\.\w+)?$/, ` (${++n})$1`); // 윈도우는 a.md와 A.md를 같은 파일로 봄
      used.add(name.toLowerCase());
      const nameBytes = enc.encode(name), data = enc.encode(f.text), crc = crc32(data);

      const local = new DataView(new ArrayBuffer(30));
      local.setUint32(0, 0x04034b50, true);
      local.setUint16(4, 20, true);
      local.setUint16(6, 0x0800, true); // 파일명 UTF-8
      local.setUint16(12, 0x21, true);  // 1980-01-01
      local.setUint32(14, crc, true);
      local.setUint32(18, data.length, true);
      local.setUint32(22, data.length, true);
      local.setUint16(26, nameBytes.length, true);
      parts.push(local, nameBytes, data);

      const cd = new DataView(new ArrayBuffer(46));
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint16(14, 0x21, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, data.length, true);
      cd.setUint32(24, data.length, true);
      cd.setUint16(28, nameBytes.length, true);
      cd.setUint32(42, offset, true);
      central.push(cd, nameBytes);

      offset += 30 + nameBytes.length + data.length;
    }
    const cdSize = central.reduce((s, p) => s + p.byteLength, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, used.size, true);
    end.setUint16(10, used.size, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  return { make };
})();
