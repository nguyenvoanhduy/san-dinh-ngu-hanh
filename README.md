# ☯️ Sân Đình Ngũ Hành — Xem Tuổi, Xem Mệnh 3D

Web game 3D nhiều người chơi: đi dạo trong sân đình low-poly, xem tuổi, mệnh (Nạp Âm), Ngũ Hành,
Thiên Can, Địa Chi, cung Bát Trạch; gặp người khác để xem hợp tuổi; xin quẻ vui, săn ngọc ngũ hành.

## Chạy thử

```bash
npm install
npm run dev        # server :3001 + web :5173 → mở http://localhost:5173
npm test           # kiểm thử phần tính toán (âm lịch, Can Chi, Nạp Âm, Bát Trạch, hợp xung)
```

## Triển khai miễn phí

**1. GitHub Pages:** `npm run deploy:pages` build bản tĩnh và đẩy lên nhánh `gh-pages`
→ `https://nguyenvoanhduy.github.io/san-dinh-ngu-hanh/` (mặc định chế độ chơi một mình).
Muốn tự động deploy mỗi lần push: chép `scripts/pages-workflow.yml.example` vào `.github/workflows/pages.yml`
(cần token GitHub có quyền `workflow`: `gh auth refresh -s workflow`) và đổi nguồn Pages sang *GitHub Actions*.

**2. Nhiều người chơi — Render (gói Free, có WebSocket):**

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/nguyenvoanhduy/san-dinh-ngu-hanh)

Render đọc `render.yaml`, build và chạy 1 dịch vụ Node vừa là server socket.io vừa phục vụ trang game,
nên mở thẳng link `https://<tên>.onrender.com` là chơi chung được. Gói Free ngủ sau ~15 phút không ai vào,
lần mở đầu tiên sau đó mất ~1 phút để thức dậy.

Muốn bản GitHub Pages cũng chơi chung: `SERVER_URL=https://<tên>.onrender.com npm run deploy:pages`.

Tự host: `npm run build && npm start` → 1 tiến trình phục vụ cả web lẫn socket.io trên cổng `PORT` (mặc định 3001).

Đồ họa: tự chọn chế độ **nhẹ** trên điện thoại/máy yếu; đổi bằng nút trên HUD hoặc thêm `?q=low` / `?q=high` vào URL.

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `packages/core` | Logic thuần TS: âm lịch (thuật toán Hồ Ngọc Đức, GMT+7), Can Chi năm/tháng/ngày/giờ, Nạp Âm 60 Hoa Giáp, Ngũ Hành sinh–khắc, hợp–xung, Bát Trạch, quẻ vui |
| `apps/web` | React Three Fiber + Rapier: nhân vật, camera, các khu kiến thức, HUD |
| `apps/server` | Socket.io: đồng bộ vị trí, emote, chat |

## Bản đồ

- **Cổng + Thầy Đồ** (nam): nhập ngày sinh → lá số
- **Lối Thiên Can**: 10 cột đèn lồng
- **Đài Ngũ Hành** (giữa) + **vòng 12 con giáp**
- **Tường Lục Thập Hoa Giáp** (tây) · **La bàn Bát Trạch** (đông)
- **Miếu xin quẻ** (đông nam) · **Ao sen** (tây nam) · 5 **viên ngọc** giấu ở các góc

Điều khiển: WASD/mũi tên, Shift chạy, Space nhảy, E tương tác, G nhảy múa, Enter chat, kéo chuột xoay camera. Điện thoại có joystick ảo.
Khách vào sân đặt tên nhân vật ngay, không bắt buộc nhập ngày sinh.

> Lưu ý: người sinh tháng 1–2 dương lịch trước Tết thuộc năm âm trước — app tự xử lý.
> Nội dung mang tính tham khảo văn hóa & giải trí.
