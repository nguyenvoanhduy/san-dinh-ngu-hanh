// Dữ liệu gốc: Thiên Can, Địa Chi, Ngũ Hành, Nạp Âm

export type HanhKey = 'kim' | 'moc' | 'thuy' | 'hoa' | 'tho';

export interface Hanh {
  key: HanhKey;
  name: string; // Kim, Mộc...
  color: string; // màu đại diện (hex) để vẽ 3D
  luckyColors: string[]; // màu bản mệnh + tương sinh
  badColors: string[]; // màu kỵ
  direction: string;
  season: string;
  numbers: number[]; // theo Hà Đồ
  organ: string;
  symbol: string; // emoji vui
  desc: string;
  personality: string;
}

export const HANH: Record<HanhKey, Hanh> = {
  kim: {
    key: 'kim', name: 'Kim', color: '#e8e6df',
    luckyColors: ['Trắng', 'Xám', 'Ghi', 'Vàng', 'Nâu đất'], badColors: ['Đỏ', 'Hồng', 'Tím'],
    direction: 'Tây', season: 'Mùa thu', numbers: [4, 9], organ: 'Phổi', symbol: '⚔️',
    desc: 'Kim là kim loại, khoáng sản — tượng trưng cho sự cứng rắn, sắc bén, thu liễm.',
    personality: 'Quyết đoán, nguyên tắc, trọng lời hứa; đôi khi hơi cứng nhắc.',
  },
  moc: {
    key: 'moc', name: 'Mộc', color: '#4caf50',
    luckyColors: ['Xanh lá', 'Đen', 'Xanh dương'], badColors: ['Trắng', 'Xám', 'Ghi'],
    direction: 'Đông', season: 'Mùa xuân', numbers: [3, 8], organ: 'Gan', symbol: '🌳',
    desc: 'Mộc là cây cối — tượng trưng cho sự sinh trưởng, vươn lên, nhân từ.',
    personality: 'Hiền hòa, sáng tạo, giàu lòng trắc ẩn; đôi khi thiếu kiên định.',
  },
  thuy: {
    key: 'thuy', name: 'Thủy', color: '#2f6fd6',
    luckyColors: ['Đen', 'Xanh dương', 'Trắng', 'Xám'], badColors: ['Vàng', 'Nâu đất'],
    direction: 'Bắc', season: 'Mùa đông', numbers: [1, 6], organ: 'Thận', symbol: '💧',
    desc: 'Thủy là nước — tượng trưng cho trí tuệ, mềm mại, linh hoạt, thẩm thấu.',
    personality: 'Thông minh, khéo giao tiếp, dễ thích nghi; đôi khi hay thay đổi.',
  },
  hoa: {
    key: 'hoa', name: 'Hỏa', color: '#e53935',
    luckyColors: ['Đỏ', 'Hồng', 'Tím', 'Xanh lá'], badColors: ['Đen', 'Xanh dương'],
    direction: 'Nam', season: 'Mùa hạ', numbers: [2, 7], organ: 'Tim', symbol: '🔥',
    desc: 'Hỏa là lửa — tượng trưng cho nhiệt huyết, ánh sáng, sự bùng nổ.',
    personality: 'Nhiệt tình, dũng cảm, có sức hút; đôi khi nóng vội.',
  },
  tho: {
    key: 'tho', name: 'Thổ', color: '#c8963e',
    luckyColors: ['Vàng', 'Nâu đất', 'Đỏ', 'Hồng', 'Tím'], badColors: ['Xanh lá'],
    direction: 'Trung tâm (Đông Bắc, Tây Nam)', season: 'Cuối mỗi mùa (Tứ quý)', numbers: [5, 10], organ: 'Dạ dày, Lá lách', symbol: '⛰️',
    desc: 'Thổ là đất — tượng trưng cho sự nuôi dưỡng, bao dung, ổn định.',
    personality: 'Đáng tin cậy, kiên nhẫn, thực tế; đôi khi bảo thủ.',
  },
};

export const HANH_ORDER: HanhKey[] = ['kim', 'thuy', 'moc', 'hoa', 'tho']; // vòng tương sinh

/** a sinh b */
export const SINH: Record<HanhKey, HanhKey> = { kim: 'thuy', thuy: 'moc', moc: 'hoa', hoa: 'tho', tho: 'kim' };
/** a khắc b */
export const KHAC: Record<HanhKey, HanhKey> = { kim: 'moc', moc: 'tho', tho: 'thuy', thuy: 'hoa', hoa: 'kim' };

export interface Can {
  index: number;
  name: string;
  hanh: HanhKey;
  amDuong: 'Dương' | 'Âm';
  meaning: string;
}

export const CAN: Can[] = [
  { index: 0, name: 'Giáp', hanh: 'moc', amDuong: 'Dương', meaning: 'Cây lớn, đại thụ — mầm sống phá vỏ vươn lên.' },
  { index: 1, name: 'Ất', hanh: 'moc', amDuong: 'Âm', meaning: 'Cây nhỏ, cỏ hoa — mềm dẻo, uyển chuyển.' },
  { index: 2, name: 'Bính', hanh: 'hoa', amDuong: 'Dương', meaning: 'Lửa mặt trời — rực rỡ, chiếu sáng muôn nơi.' },
  { index: 3, name: 'Đinh', hanh: 'hoa', amDuong: 'Âm', meaning: 'Lửa ngọn đèn — ấm áp, soi đường.' },
  { index: 4, name: 'Mậu', hanh: 'tho', amDuong: 'Dương', meaning: 'Đất núi, đê điều — vững chãi, che chở.' },
  { index: 5, name: 'Kỷ', hanh: 'tho', amDuong: 'Âm', meaning: 'Đất ruộng vườn — màu mỡ, nuôi dưỡng.' },
  { index: 6, name: 'Canh', hanh: 'kim', amDuong: 'Dương', meaning: 'Kim loại thô, binh khí — cứng cỏi, quyết liệt.' },
  { index: 7, name: 'Tân', hanh: 'kim', amDuong: 'Âm', meaning: 'Vàng bạc, trang sức — tinh tế, quý giá.' },
  { index: 8, name: 'Nhâm', hanh: 'thuy', amDuong: 'Dương', meaning: 'Nước sông biển — bao la, mạnh mẽ.' },
  { index: 9, name: 'Quý', hanh: 'thuy', amDuong: 'Âm', meaning: 'Nước mưa, sương — nhẹ nhàng, thấm sâu.' },
];

export interface Chi {
  index: number;
  name: string;
  animal: string;
  emoji: string;
  hanh: HanhKey;
  amDuong: 'Dương' | 'Âm';
  hours: string; // giờ tương ứng
  direction: string;
  trait: string;
  joke: string; // lời chào vui của con giáp
}

export const CHI: Chi[] = [
  { index: 0, name: 'Tý', animal: 'Chuột', emoji: '🐭', hanh: 'thuy', amDuong: 'Dương', hours: '23h – 1h', direction: 'Bắc', trait: 'Lanh lợi, nhanh nhạy, giỏi xoay xở.', joke: 'Chít chít! Có hạt dưa nào không, chia tui với?' },
  { index: 1, name: 'Sửu', animal: 'Trâu', emoji: '🐮', hanh: 'tho', amDuong: 'Âm', hours: '1h – 3h', direction: 'Đông Bắc', trait: 'Cần cù, nhẫn nại, đáng tin cậy.', joke: 'Ủa, nay chủ nhật hả? Vậy cày tiếp chứ sao.' },
  { index: 2, name: 'Dần', animal: 'Hổ', emoji: '🐯', hanh: 'moc', amDuong: 'Dương', hours: '3h – 5h', direction: 'Đông Bắc', trait: 'Dũng mãnh, tự tin, thích dẫn đầu.', joke: 'Gàooo! ...Đùa thôi, tui hiền lắm, xin cái like.' },
  { index: 3, name: 'Mão', animal: 'Mèo', emoji: '🐱', hanh: 'moc', amDuong: 'Âm', hours: '5h – 7h', direction: 'Đông', trait: 'Tinh tế, khéo léo, yêu hòa bình.', joke: 'Meo~ Đừng làm phiền, tui đang ngủ giấc thứ 14 trong ngày.' },
  { index: 4, name: 'Thìn', animal: 'Rồng', emoji: '🐲', hanh: 'tho', amDuong: 'Dương', hours: '7h – 9h', direction: 'Đông Nam', trait: 'Uy nghi, tham vọng, đầy năng lượng.', joke: 'Ta là Rồng. Rồng thật. Không phải thằn lằn đội tóc giả đâu nha.' },
  { index: 5, name: 'Tỵ', animal: 'Rắn', emoji: '🐍', hanh: 'hoa', amDuong: 'Âm', hours: '9h – 11h', direction: 'Đông Nam', trait: 'Sâu sắc, khôn ngoan, bí ẩn.', joke: 'Sssss... không có tay nên tui không bắt tay được, thông cảm.' },
  { index: 6, name: 'Ngọ', animal: 'Ngựa', emoji: '🐴', hanh: 'hoa', amDuong: 'Dương', hours: '11h – 13h', direction: 'Nam', trait: 'Phóng khoáng, nhiệt tình, yêu tự do.', joke: 'Hí hí! Chạy KPI xong rồi, giờ đi chơi thôi!' },
  { index: 7, name: 'Mùi', animal: 'Dê', emoji: '🐐', hanh: 'tho', amDuong: 'Âm', hours: '13h – 15h', direction: 'Tây Nam', trait: 'Hiền lành, nghệ sĩ, giàu cảm xúc.', joke: 'Beee~ Ai thấy bó cỏ của tui đâu không?' },
  { index: 8, name: 'Thân', animal: 'Khỉ', emoji: '🐵', hanh: 'kim', amDuong: 'Dương', hours: '15h – 17h', direction: 'Tây Nam', trait: 'Thông minh, hoạt bát, hài hước.', joke: 'Ê ê, xem tui lộn ba vòng nè! ...ui da.' },
  { index: 9, name: 'Dậu', animal: 'Gà', emoji: '🐔', hanh: 'kim', amDuong: 'Âm', hours: '17h – 19h', direction: 'Tây', trait: 'Chăm chỉ, đúng giờ, thẳng thắn.', joke: 'Ò ó o! Tui gáy đúng giờ hơn báo thức điện thoại của bạn đó.' },
  { index: 10, name: 'Tuất', animal: 'Chó', emoji: '🐶', hanh: 'tho', amDuong: 'Dương', hours: '19h – 21h', direction: 'Tây Bắc', trait: 'Trung thành, chính trực, tận tâm.', joke: 'Gâu! Bạn là người tốt. Tui biết. Cho tui miếng xúc xích đi.' },
  { index: 11, name: 'Hợi', animal: 'Lợn', emoji: '🐷', hanh: 'thuy', amDuong: 'Âm', hours: '21h – 23h', direction: 'Tây Bắc', trait: 'Hào phóng, chân thành, lạc quan.', joke: 'Ụt ịt~ Ăn xong rồi ngủ, ngủ dậy lại ăn. Đời là bể khổ? Không, bể bánh!' },
];

/** Bảng 30 cặp Nạp Âm theo thứ tự Lục Thập Hoa Giáp */
export const NAP_AM: { name: string; hanh: HanhKey; meaning: string }[] = [
  { name: 'Hải Trung Kim', hanh: 'kim', meaning: 'Vàng trong biển' },
  { name: 'Lư Trung Hỏa', hanh: 'hoa', meaning: 'Lửa trong lò' },
  { name: 'Đại Lâm Mộc', hanh: 'moc', meaning: 'Gỗ rừng già' },
  { name: 'Lộ Bàng Thổ', hanh: 'tho', meaning: 'Đất ven đường' },
  { name: 'Kiếm Phong Kim', hanh: 'kim', meaning: 'Vàng mũi kiếm' },
  { name: 'Sơn Đầu Hỏa', hanh: 'hoa', meaning: 'Lửa trên núi' },
  { name: 'Giản Hạ Thủy', hanh: 'thuy', meaning: 'Nước dưới khe' },
  { name: 'Thành Đầu Thổ', hanh: 'tho', meaning: 'Đất trên thành' },
  { name: 'Bạch Lạp Kim', hanh: 'kim', meaning: 'Vàng chân đèn' },
  { name: 'Dương Liễu Mộc', hanh: 'moc', meaning: 'Gỗ cây dương liễu' },
  { name: 'Tuyền Trung Thủy', hanh: 'thuy', meaning: 'Nước trong suối' },
  { name: 'Ốc Thượng Thổ', hanh: 'tho', meaning: 'Đất nóc nhà' },
  { name: 'Tích Lịch Hỏa', hanh: 'hoa', meaning: 'Lửa sấm sét' },
  { name: 'Tùng Bách Mộc', hanh: 'moc', meaning: 'Gỗ tùng bách' },
  { name: 'Trường Lưu Thủy', hanh: 'thuy', meaning: 'Nước chảy mạnh' },
  { name: 'Sa Trung Kim', hanh: 'kim', meaning: 'Vàng trong cát' },
  { name: 'Sơn Hạ Hỏa', hanh: 'hoa', meaning: 'Lửa dưới chân núi' },
  { name: 'Bình Địa Mộc', hanh: 'moc', meaning: 'Gỗ đồng bằng' },
  { name: 'Bích Thượng Thổ', hanh: 'tho', meaning: 'Đất tò vò' },
  { name: 'Kim Bạch Kim', hanh: 'kim', meaning: 'Vàng pha bạc' },
  { name: 'Phú Đăng Hỏa', hanh: 'hoa', meaning: 'Lửa ngọn đèn' },
  { name: 'Thiên Hà Thủy', hanh: 'thuy', meaning: 'Nước trên trời' },
  { name: 'Đại Trạch Thổ', hanh: 'tho', meaning: 'Đất nền nhà' },
  { name: 'Thoa Xuyến Kim', hanh: 'kim', meaning: 'Vàng trang sức' },
  { name: 'Tang Đố Mộc', hanh: 'moc', meaning: 'Gỗ cây dâu' },
  { name: 'Đại Khê Thủy', hanh: 'thuy', meaning: 'Nước khe lớn' },
  { name: 'Sa Trung Thổ', hanh: 'tho', meaning: 'Đất pha cát' },
  { name: 'Thiên Thượng Hỏa', hanh: 'hoa', meaning: 'Lửa trên trời' },
  { name: 'Thạch Lựu Mộc', hanh: 'moc', meaning: 'Gỗ cây lựu đá' },
  { name: 'Đại Hải Thủy', hanh: 'thuy', meaning: 'Nước biển lớn' },
];
