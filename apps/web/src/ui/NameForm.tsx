import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cleanName, useGame } from '../store';

const SUGGEST = ['Tí Nị', 'Bé Mít', 'Cu Tèo', 'Thỏ Ngọc', 'Gà Con', 'Sóc Nâu', 'Mèo Mướp', 'Bánh Bao'];

/** Hộp thoại đặt tên nhân vật — hiện lần đầu vào sân, hoặc khi bấm "Đổi tên" */
export function NameForm() {
  const open = useGame((s) => s.nameFormOpen);
  const setOpen = useGame((s) => s.setNameFormOpen);
  const current = useGame((s) => s.playerName);
  const setPlayerName = useGame((s) => s.setPlayerName);
  const toast = useGame((s) => s.toast);
  const [name, setName] = useState(current);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(current);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open, current]);

  if (!open) return null;

  const firstTime = !current;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const n = cleanName(name);
    if (!n) return;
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
            placeholder="Ví dụ: Minh"
            maxLength={20}
            onKeyDown={(e) => e.key === 'Escape' && skip()}
          />
        </label>
        <div className="name-suggest">
          {SUGGEST.map((s) => (
            <button type="button" key={s} className="ghost" onClick={() => setName(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="ghost" onClick={skip}>
            {firstTime ? 'Để sau' : 'Hủy'}
          </button>
          <button type="submit" className="primary" disabled={!cleanName(name)}>
            {firstTime ? '🚪 Vào sân' : '✔️ Lưu'}
          </button>
        </div>
      </form>
    </div>
  );
}
