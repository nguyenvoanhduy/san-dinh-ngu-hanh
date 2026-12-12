import {
  AUTO_QUALITY, DPR_CHOICES, DEVICE_DPR, GPU, QUALITY, QUALITY_LABEL, SOFTWARE_GL, setQuality, useGfx, type Quality,
} from '../quality';

const QUALITY_INFO: Record<Quality, { icon: string; desc: string }> = {
  low: { icon: '🪶', desc: 'Siêu nhẹ: giản lược hình khối & chất liệu, không bóng đổ. Hợp điện thoại yếu.' },
  medium: { icon: '🌤️', desc: 'Đầy đủ chi tiết, chất liệu và bầu trời; không bóng đổ. Hợp điện thoại khỏe.' },
  high: { icon: '✨', desc: 'Đẹp nhất: như Vừa + bóng đổ mềm. Hợp máy tính có card đồ họa.' },
};

/** Nội dung bảng "Cài đặt đồ họa" (mở trong InfoPanel) */
export function GraphicsSettings() {
  const dprMode = useGfx((s) => s.dprMode);
  const setDprMode = useGfx((s) => s.setDprMode);

  return (
    <div className="gfx">
      <h4>Chất lượng đồ họa</h4>
      <div className="gfx-options">
        {(['low', 'medium', 'high'] as Quality[]).map((q) => (
          <button
            key={q}
            className={`gfx-opt ${QUALITY === q ? 'on' : ''}`}
            onClick={() => q !== QUALITY && setQuality(q)}
            disabled={QUALITY === q}
          >
            <span className="gfx-icon">{QUALITY_INFO[q].icon}</span>
            <b>
              {QUALITY_LABEL[q]}
              {AUTO_QUALITY === q && <small> · gợi ý cho máy này</small>}
            </b>
            <span>{QUALITY_INFO[q].desc}</span>
          </button>
        ))}
      </div>
      <p className="gfx-note">Đổi chất lượng sẽ tải lại trang (giữ nguyên tên, lá số, ngọc đã nhặt).</p>
      {SOFTWARE_GL && QUALITY !== 'low' && (
        <p className="note">⚠️ Trình duyệt đang vẽ bằng CPU — mức này sẽ rất giật. Hãy bật tăng tốc phần cứng trước.</p>
      )}

      <h4>Độ nét</h4>
      <div className="gfx-dpr">
        <button className={dprMode === 'auto' ? 'on' : ''} onClick={() => setDprMode('auto')}>
          Tự động
        </button>
        {DPR_CHOICES.map((c) => (
          <button key={c.value} className={dprMode === c.value ? 'on' : ''} onClick={() => setDprMode(c.value)}>
            {c.label} <small>×{+c.value.toFixed(2)}</small>
          </button>
        ))}
      </div>
      <p className="gfx-note">
        <b>Tự động</b>: nét nhất có thể mà vẫn mượt — tự tăng tới độ nét gốc của màn hình, tự hạ khi giật.{' '}
        <b>Siêu nét</b>: vẽ cao hơn cả màn hình rồi thu nhỏ, viền cực mịn nhưng rất nặng (chỉ nên dùng trên máy khỏe).
        Áp dụng ngay, không cần tải lại. Màn hình này có mật độ ×{DEVICE_DPR.toFixed(1)}.
      </p>
      <p className="disclaimer">Card đồ họa: {GPU.renderer || 'không rõ'}</p>
    </div>
  );
}
