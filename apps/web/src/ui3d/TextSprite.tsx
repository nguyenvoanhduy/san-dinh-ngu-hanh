import { useMemo, useEffect } from 'react';
import { CanvasTexture, SRGBColorSpace, DoubleSide } from 'three';

interface Props {
  text: string;
  /** Chiều cao chữ trong thế giới (mét) */
  height?: number;
  color?: string;
  background?: string; // ví dụ 'rgba(0,0,0,0.5)' hoặc undefined = trong suốt
  fontWeight?: number | string;
  /** true: luôn quay về camera (sprite); false: mặt phẳng cố định */
  billboard?: boolean;
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** nhiều dòng: dùng \n */
  padding?: number;
  font?: string;
}

/**
 * Chữ 3D dùng CanvasTexture — hiển thị đúng tiếng Việt có dấu + emoji, không cần tải font.
 */
export function TextSprite({
  text, height = 0.5, color = '#fff', background, fontWeight = 700, billboard = true,
  position, rotation, padding = 0.25, font = '"Segoe UI", "Noto Sans", Roboto, Arial, sans-serif',
}: Props) {
  const { texture, aspect } = useMemo(() => {
    const lines = text.split('\n');
    const px = 64;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.font = `${fontWeight} ${px}px ${font}`;
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const pad = px * padding;
    const lh = px * 1.2;
    canvas.width = Math.ceil(w + pad * 2);
    canvas.height = Math.ceil(lh * lines.length + pad * 2);
    const c = canvas.getContext('2d')!;
    if (background) {
      c.fillStyle = background;
      const r = Math.min(canvas.height / 2, 32);
      c.beginPath();
      c.roundRect(0, 0, canvas.width, canvas.height, r);
      c.fill();
    }
    c.font = `${fontWeight} ${px}px ${font}`;
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((l, i) => c.fillText(l, canvas.width / 2, pad + lh * (i + 0.5)));
    const t = new CanvasTexture(canvas);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 4;
    return { texture: t, aspect: canvas.width / canvas.height };
  }, [text, color, background, fontWeight, padding, font]);

  useEffect(() => () => texture.dispose(), [texture]);

  const h = height * (text.split('\n').length + padding * 2);
  if (billboard) {
    return (
      <sprite position={position} scale={[h * aspect, h, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} />
      </sprite>
    );
  }
  return (
    <mesh position={position} rotation={rotation}>
      <planeGeometry args={[h * aspect, h]} />
      <meshBasicMaterial map={texture} transparent side={DoubleSide} depthWrite={false} />
    </mesh>
  );
}
