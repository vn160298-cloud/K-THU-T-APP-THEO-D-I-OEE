// v1.29 — Tạo file PDF khổ A4 từ các canvas biên bản giao ca (mỗi canvas = 1 trang), không cần thư viện ngoài, chạy được khi ngoại tuyến.
// Mỗi trang là 1 ảnh JPEG phủ kín tờ A4 (595,28 × 841,89 pt) nên in ra đúng như ảnh gửi Zalo. Chuyển canvas sang JPEG ngay khi nhận để không giữ nhiều canvas lớn trong bộ nhớ.
const enc = new TextEncoder();
const A4 = [595.28, 841.89];

export class PdfA4 {
  constructor() { this.trang = []; }
  /** Thêm 1 trang từ canvas (nền phải trắng, không trong suốt) */
  async them(canvas, chatLuong = 0.92) {
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', chatLuong));
    if (!blob) throw new Error('Không tạo được ảnh trang PDF');
    this.trang.push({ d: new Uint8Array(await blob.arrayBuffer()), w: canvas.width, h: canvas.height });
  }
  get soTrang() { return this.trang.length; }
  /** Ghép thành Blob application/pdf */
  xong() {
    const parts = [], offs = [];
    let len = 0;
    const push = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
    const n = this.trang.length;
    push('%PDF-1.4\n%âãÏÓ\n');
    offs[1] = len; push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    offs[2] = len; push(`2 0 obj\n<< /Type /Pages /Count ${n} /Kids [${this.trang.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>\nendobj\n`);
    this.trang.forEach((t, i) => {
      const [rong, cao] = t.w > t.h ? [A4[1], A4[0]] : A4;   // v1.33: canvas ngang -> trang A4 ngang
      const pg = 3 + i * 3, ct = pg + 1, im = pg + 2;
      offs[pg] = len; push(`${pg} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${rong} ${cao}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>\nendobj\n`);
      const nd = `q ${rong} 0 0 ${cao} 0 0 cm /Im0 Do Q`;
      offs[ct] = len; push(`${ct} 0 obj\n<< /Length ${nd.length} >>\nstream\n${nd}\nendstream\nendobj\n`);
      offs[im] = len; push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${t.w} /Height ${t.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${t.d.length} >>\nstream\n`);
      push(t.d); push('\nendstream\nendobj\n');
    });
    const xref = len, tong = 3 + n * 3;
    let x = `xref\n0 ${tong}\n0000000000 65535 f \n`;
    for (let i = 1; i < tong; i++) x += `${String(offs[i]).padStart(10, '0')} 00000 n \n`;
    push(`${x}trailer\n<< /Size ${tong} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }
}

/** Tên tệp không dấu, không ký tự lạ */
export const tenTep = (...ds) => `${ds.filter(Boolean).join('_').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^\w-]+/g, '_').replace(/_+/g, '_')}.pdf`;

/** Cho trình duyệt tải tệp về máy */
export function luuTep(blob, ten) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = ten; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
