// Mô hình 12 con giáp cho vòng tượng (gốc tại chân, nhìn về +Z). Dùng: <Animal idx={0..11} />
// Mô hình mềm + hoạt ảnh idle riêng từng loài nằm ở characters/zodiac.tsx (dùng chung với thú cưng).
import { ZodiacAnimal } from '../characters/zodiac';

export function Animal({ idx }: { idx: number }) {
  return <ZodiacAnimal idx={idx} />;
}
