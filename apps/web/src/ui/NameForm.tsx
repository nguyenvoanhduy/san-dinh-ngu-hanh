import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cleanName, useGame } from '../store';

/** Tên vui gợi ý (mỗi tên ≤ 20 ký tự) — dùng cho placeholder và nút chọn nhanh */
export const FUN_NAMES = [
  'Rồng Con Đi Lạc',
  'Mèo Ú Mê Trà Sữa',
  'Cao Thủ Xem Tuổi',
  'Thánh Hóng Quẻ',
  'Hổ Báo Mẫu Giáo',
  'Heo Con Siêu Nhân',
  'Thỏ Ngọc Đi Chợ',
  'Gà Mờ Ngũ Hành',
  'Khỉ Con Lộn Ba Vòng',
  'Trâu Cày KPI',
  'Cá Koi Hóa Rồng',
  'Chuột Nhắt Mê Dưa',
];

/** Lấy ngẫu nhiên n tên vui khác nhau */
export function pickFunNames(n: number): string[] {
  const arr = [...FUN_NAMES];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, n);
}

/** Hộp thoại đặt tên nhân vật — hiện lần đầu vào sân, hoặc khi bấm "Đổi tên" */
export function NameForm() {
  const open = useGame((s) => s.nameFormOpen);
  const setOpen = useGame((s) => s.setNameFormOpen);
  const current = useGame((s) => s.playerName);
  const setPlayerName = useGame((s) => s.setPlayerName);
  const toast = useGame((s) => s.toast);
  const [name, setName] = useState(current);
  const inputRef = useRef<HTMLInputElement>(null);
  // mỗi lần mở: 1 tên làm placeholder + 6 tên cho nút chọn nhanh
  const [ideas, setIdeas] = useState(() => pickFunNames(7));

  useEffect(() => {
    if (open) {
      setName(current);
      setIdeas(pickFunNames(7));
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open, current]);

  if (!open) return null;

  const firstTime = !current;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    // để trống → dùng luôn tên gợi ý đang hiện trong ô
    const n = cleanName(name) || ideas[0];
    setPlayerName(n);
    setOpen(false);
    toast(firstTime ? `👋 Chào ${n}! Ghé Thầy Đồ ở cổng để xem tuổi nhé.` : `✏️ Đã đổi tên thành ${n}`);
  };
  const skip = () => {
    if (firstTime) setPlayerName(`Khách ${Math.floor(100 + Math.random() * 900)}`);
    setOpen(false);
  };

  return (
    <div className="modal-backdrop" onClick={skip}>
      <form className="modal form" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="npc-line">
          <span className="npc-face">🏮</span>
          <p>{firstTime ? 'Chào mừng tới Sân Đình Ngũ Hành! Bạn muốn mọi người gọi mình là gì?' : 'Đổi tên nhân vật của bạn:'}</p>
        </div>
        <label>
          Tên nhân vật (tối đa 20 ký tự)
          <input
            ref={inputRef}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={`Gợi ý: ${ideas[0]}`}
            maxLength={20}
            onKeyDown={(e) => e.key === 'Escape' && skip()}
          />
        </label>
        <div className="name-suggest" title="Bấm để chọn nhanh một tên vui">
          {ideas.slice(1).map((s) => (
            <button type="button" key={s} className="ghost" onClick={() => setName(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="ghost" onClick={skip}>
            {firstTime ? 'Để sau' : 'Hủy'}
          </button>
          <button type="submit" className="primary">
            {firstTime ? '🚪 Vào sân' : '✔️ Lưu'}
          </button>
        </div>
      </form>
    </div>
  );
}
