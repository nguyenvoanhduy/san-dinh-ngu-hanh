import { useEffect, useState, type FormEvent } from 'react';
import { validateBirth, type Gender, NPC_LINES } from '@xemmenh/core';
import { cleanName, useGame } from '../store';
import { ReadingView } from './ReadingView';
import { pickFunNames } from './NameForm';

/** Form nhập ngày sinh — mở khi nói chuyện với Thầy Đồ hoặc bấm nút trên HUD */
export function BirthForm() {
  const open = useGame((s) => s.formOpen);
  const setOpen = useGame((s) => s.setFormOpen);
  const reading = useGame((s) => s.reading);
  const setBirth = useGame((s) => s.setBirth);
  const openPanel = useGame((s) => s.openPanel);
  const fire = useGame((s) => s.fireCelebrate);
  const toast = useGame((s) => s.toast);

  const init = reading?.input;
  const playerName = useGame((s) => s.playerName);
  const [name, setName] = useState(playerName || init?.name || '');
  const [date, setDate] = useState(
    init ? `${init.year}-${String(init.month).padStart(2, '0')}-${String(init.day).padStart(2, '0')}` : '',
  );
  const [hour, setHour] = useState(init?.hour !== undefined ? String(init.hour) : '');
  const [gender, setGender] = useState<Gender>(init?.gender ?? 'nam');
  const [err, setErr] = useState<string | null>(null);
  const [funIdea, setFunIdea] = useState(() => pickFunNames(1)[0]);

  // mỗi lần mở form: lấy tên hiện tại (có thể vừa đổi ở hộp "Đổi tên")
  useEffect(() => {
    if (open) setFunIdea(pickFunNames(1)[0]);
    if (open) setName(useGame.getState().playerName || useGame.getState().reading?.input.name || '');
  }, [open]);

  if (!open) return null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const [y, m, d] = date.split('-').map(Number);
    const input = {
      name: cleanName(name) || undefined,
      day: d, month: m, year: y,
      hour: hour === '' ? undefined : Number(hour),
      gender,
    };
    const v = validateBirth(input);
    if (!date || v) {
      setErr(v ?? 'Hãy chọn ngày sinh');
      return;
    }
    setBirth(input);
    setOpen(false);
    fire();
    const r = useGame.getState().reading!;
    toast(`🎉 ${r.summary}`);
    openPanel({ title: '📜 Lá số của bạn', content: <ReadingView r={r} />, size: 'lg' });
  };

  const line = NPC_LINES.thayDo[Math.floor(Date.now() / 60000) % NPC_LINES.thayDo.length];

  return (
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <form className="modal form" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="npc-line">
          <span className="npc-face">👴</span>
          <p>{line}</p>
        </div>
        <label>
          Tên (hiện trên đầu nhân vật)
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={`Gợi ý: ${funIdea}`} maxLength={20} />
        </label>
        <label>
          Ngày sinh (dương lịch)
          <input type="date" value={date} min="1900-01-01" max="2100-12-31" onChange={(e) => setDate(e.target.value)} required />
        </label>
        <label>
          Giờ sinh (không bắt buộc)
          <select value={hour} onChange={(e) => setHour(e.target.value)}>
            <option value="">— Không rõ —</option>
            {Array.from({ length: 24 }, (_, i) => (
              <option key={i} value={i}>
                {i}h
              </option>
            ))}
          </select>
        </label>
        <div className="gender">
          <label className={gender === 'nam' ? 'on' : ''}>
            <input type="radio" checked={gender === 'nam'} onChange={() => setGender('nam')} /> 👨 Nam
          </label>
          <label className={gender === 'nu' ? 'on' : ''}>
            <input type="radio" checked={gender === 'nu'} onChange={() => setGender('nu')} /> 👩 Nữ
          </label>
        </div>
        {err && <p className="error">{err}</p>}
        <div className="row">
          <button type="button" className="ghost" onClick={() => setOpen(false)}>
            Để sau
          </button>
          <button type="submit" className="primary">
            🔮 Xem ngay
          </button>
        </div>
      </form>
    </div>
  );
}
