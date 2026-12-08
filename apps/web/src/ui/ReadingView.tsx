import { CAN, CHI, HANH, canChiOfYear, tetDate, type Reading, type HanhKey } from '@xemmenh/core';

export function HanhChip({ h }: { h: HanhKey }) {
  const x = HANH[h];
  return (
    <span className="chip" style={{ background: x.color, color: h === 'kim' ? '#333' : '#fff' }}>
      {x.symbol} {x.name}
    </span>
  );
}

/** Nội dung lá số đầy đủ — dùng trong InfoPanel */
export function ReadingView({ r }: { r: Reading }) {
  const chi = CHI[r.year.chi.index];
  const can = CAN[r.year.can.index];
  const h = HANH[r.menh];
  const tetNext = tetDate(r.input.year);
  const pillars = [
    { label: 'Năm', cc: r.year },
    { label: 'Tháng', cc: r.month },
    { label: 'Ngày', cc: r.day },
    ...(r.hour ? [{ label: 'Giờ', cc: r.hour }] : []),
  ];
  return (
    <div className="reading">
      <div className="reading-hero" style={{ borderColor: h.color }}>
        <div className="big-emoji">{chi.emoji}</div>
        <div>
          <div className="hero-title">Tuổi {r.year.name}</div>
          <div className="hero-sub">
            Mệnh <b>{r.napAm.name}</b> ({r.napAm.meaning}) <HanhChip h={r.menh} />
          </div>
          <div className="hero-sub">
            Tuổi thật <b>{r.ageReal}</b> · Tuổi mụ <b>{r.ageLunar}</b>
          </div>
        </div>
      </div>

      <section>
        <h4>📅 Ngày sinh</h4>
        <p>
          Dương lịch: {r.input.day}/{r.input.month}/{r.input.year}
          {r.input.hour !== undefined && `, ${r.input.hour}h`} → Âm lịch: {r.lunar.day}/{r.lunar.month}
          {r.lunar.leap ? ' (nhuận)' : ''}/{r.lunar.year}
        </p>
        {r.bornBeforeTet && (
          <p className="note">
            ⚠️ Bạn sinh trước Tết năm {r.input.year} (mùng 1 Tết là {tetNext.day}/{tetNext.month}/{tetNext.year}) nên tuổi
            tính theo năm âm <b>{r.lunar.year}</b> — tức {r.year.name}, không phải {canChiOfYear(r.input.year).name}.
          </p>
        )}
      </section>

      <section>
        <h4>🏮 Tứ trụ (Can Chi)</h4>
        <div className="pillars">
          {pillars.map((p) => (
            <div className="pillar" key={p.label}>
              <div className="pl-label">{p.label}</div>
              <div className="pl-can" style={{ color: HANH[p.cc.can.hanh].color }}>{p.cc.can.name}</div>
              <div className="pl-chi" style={{ color: HANH[p.cc.chi.hanh].color }}>{p.cc.chi.name}</div>
              <div className="pl-emoji">{p.cc.chi.emoji}</div>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h4>☯️ Thiên Can năm: {can.name}</h4>
        <p>
          {can.amDuong} <HanhChip h={can.hanh} /> — {can.meaning}
        </p>
        <h4>🐾 Địa Chi năm: {chi.name} ({chi.animal})</h4>
        <p>
          {chi.amDuong} <HanhChip h={chi.hanh} /> — {chi.trait} Giờ {chi.hours}, hướng {chi.direction}.
        </p>
        <p className="quote">“{chi.joke}”</p>
      </section>

      <section>
        <h4>{h.symbol} Ngũ hành bản mệnh: {h.name}</h4>
        <p>{h.desc}</p>
        <p>Tính cách: {h.personality}</p>
        <ul>
          <li>
            Được sinh bởi <HanhChip h={r.menhSinhRa} /> (tốt) · Sinh ra <HanhChip h={r.menhSinh} />
          </li>
          <li>
            Bị khắc bởi <HanhChip h={r.khacMenh} /> (kỵ) · Khắc <HanhChip h={r.menhKhac} />
          </li>
          <li>Màu hợp: {h.luckyColors.join(', ')}</li>
          <li>Màu kỵ: {h.badColors.join(', ')}</li>
          <li>Hướng: {h.direction} · Mùa: {h.season} · Số: {h.numbers.join(', ')}</li>
        </ul>
      </section>

      <section>
        <h4>🤝 Hợp – xung tuổi</h4>
        <ul>
          <li>Tam hợp: {r.tamHop.map((i) => `${CHI[i].emoji} ${CHI[i].name}`).join(', ')}</li>
          <li>Lục hợp: {CHI[r.lucHop].emoji} {CHI[r.lucHop].name}</li>
          <li>Lục xung: {CHI[r.lucXung].emoji} {CHI[r.lucXung].name}</li>
          <li>Lục hại: {CHI[r.lucHai].emoji} {CHI[r.lucHai].name}</li>
          <li>Tứ hành xung: {r.tuHanhXung.map((i) => `${CHI[i].emoji} ${CHI[i].name}`).join(', ')}</li>
        </ul>
      </section>

      <section>
        <h4>🧭 Cung mệnh Bát Trạch: {r.cung.name}</h4>
        <p>
          {r.cung.group} · <HanhChip h={r.cung.hanh} /> · hướng cung {r.cung.direction}
        </p>
        <ul>
          <li>Sinh Khí (tài lộc): {r.cung.good.sinhKhi}</li>
          <li>Thiên Y (sức khỏe): {r.cung.good.thienY}</li>
          <li>Diên Niên (tình cảm): {r.cung.good.dienNien}</li>
          <li>Phục Vị (bình an): {r.cung.good.phucVi}</li>
        </ul>
      </section>
      <p className="disclaimer">Nội dung mang tính tham khảo văn hóa & giải trí.</p>
    </div>
  );
}
