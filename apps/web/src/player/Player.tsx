import { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from '@react-three/rapier';
import { Group, Vector3 } from 'three';
import { CHI, HANH } from '@xemmenh/core';
import { Avatar, type AvatarMotion } from './Avatar';
import { input, playerState } from './playerState';
import { interactables, setCurrentInteractable, triggerInteract, type InteractableEntry } from '../interact/registry';
import { isTyping, useGame } from '../store';
import { SPAWN, WORLD_SIZE } from '../layout';

const WALK = 4.2;
const RUN = 8;
const JUMP = 6.5;

const tmpTarget = new Vector3();
const tmpCam = new Vector3();
const tmpDir = new Vector3();

function useKeyboard() {
  useEffect(() => {
    const keys = new Set<string>();
    const update = () => {
      input.forward = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      input.right = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0);
      input.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      input.jump = keys.has('Space');
    };
    const down = (e: KeyboardEvent) => {
      if (isTyping()) return;
      if (e.code === 'KeyE' && !e.repeat) {
        const g = useGame.getState();
        if (g.panel) g.closePanel();
        else triggerInteract();
      }
      if (e.code === 'Escape') {
        useGame.getState().closePanel();
        useGame.getState().setFormOpen(false);
      }
      if (e.code === 'KeyG' && !e.repeat) {
        playerState.dancing = !playerState.dancing;
      }
      if (e.code === 'Space') e.preventDefault();
      keys.add(e.code);
      update();
    };
    const up = (e: KeyboardEvent) => {
      keys.delete(e.code);
      update();
    };
    const blur = () => {
      keys.clear();
      update();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
}

/** Kéo chuột / vuốt trên canvas để xoay camera, cuộn để zoom */
function useCameraDrag() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    let dragging = false;
    let lx = 0;
    let ly = 0;
    let pid = -1;
    const down = (e: PointerEvent) => {
      if (pid !== -1) return;
      dragging = true;
      pid = e.pointerId;
      lx = e.clientX;
      ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging || e.pointerId !== pid) return;
      playerState.camYaw -= (e.clientX - lx) * 0.006;
      playerState.camPitch = Math.min(1.2, Math.max(0.05, playerState.camPitch + (e.clientY - ly) * 0.004));
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== pid) return;
      dragging = false;
      pid = -1;
    };
    const wheel = (e: WheelEvent) => {
      playerState.camDist = Math.min(18, Math.max(4, playerState.camDist + e.deltaY * 0.01));
    };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: true });
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
    };
  }, [gl]);
}

export function Player() {
  const body = useRef<RapierRigidBody>(null);
  const visual = useRef<Group>(null);
  const speedRef = useRef(0);
  const dancingRef = useRef(false);
  /** trạng thái nhảy/rơi cho hoạt ảnh (chỉ đọc vật lý, không can thiệp) */
  const motionRef = useRef<AvatarMotion>({ vy: 0, grounded: true });
  const reading = useGame((s) => s.reading);
  const emote = useGame((s) => s.emote);
  const [emoteVisible, setEmoteVisible] = useState<string | null>(null);
  const camera = useThree((s) => s.camera);
  const lastNearest = useRef<InteractableEntry | null>(null);
  const { world, rapier } = useRapier();
  const camRay = useRef<InstanceType<typeof rapier.Ray> | null>(null);
  const groundRay = useRef<InstanceType<typeof rapier.Ray> | null>(null);
  /** khoảng cách camera thực tế (bị rút ngắn khi có vật cản giữa nhân vật và camera) */
  const camDistNow = useRef(playerState.camDist);

  useKeyboard();
  useCameraDrag();

  useEffect(() => {
    if (!emote) return;
    setEmoteVisible(emote.emoji);
    const t = setTimeout(() => setEmoteVisible(null), 3500);
    return () => clearTimeout(t);
  }, [emote]);

  useFrame((_, rawDt) => {
    const rb = body.current;
    if (!rb) return;
    const dt = Math.min(rawDt, 0.05);

    if (playerState.teleportTo) {
      rb.setTranslation(playerState.teleportTo, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      playerState.teleportTo = null;
    }

    const t = rb.translation();
    const v = rb.linvel();

    // rơi khỏi bản đồ → về điểm xuất phát
    if (t.y < -20 || Math.abs(t.x) > WORLD_SIZE || Math.abs(t.z) > WORLD_SIZE) {
      rb.setTranslation({ x: SPAWN[0], y: SPAWN[1] + 2, z: SPAWN[2] }, true);
      rb.setLinvel({ x: 0, y: 0, z: 0 }, true);
      return;
    }

    // hướng di chuyển theo camera
    const yaw = playerState.camYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    let mx = fx * input.forward + rx * input.right;
    let mz = fz * input.forward + rz * input.right;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const sp = input.run ? RUN : WALK;
    let vy = v.y;
    const grounded = Math.abs(v.y) < 0.08;
    if (input.jump && grounded) vy = JUMP;
    rb.setLinvel({ x: mx * sp, y: vy, z: mz * sp }, true);

    const moving = len > 0.05;
    if (moving) {
      playerState.dancing = false;
      const target = Math.atan2(mx, mz);
      let d = target - playerState.rotY;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      playerState.rotY += d * Math.min(1, dt * 12);
    }
    speedRef.current = moving ? Math.hypot(mx * sp, mz * sp) : 0;
    dancingRef.current = playerState.dancing;
    playerState.speed = speedRef.current;
    playerState.pos.set(t.x, t.y, t.z);

    // dữ liệu cho hoạt ảnh nhảy/rơi/tiếp đất: tia ngắn dò mặt đất dưới chân (đáy capsule ở y-0.9)
    if (!groundRay.current) groundRay.current = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    const gr = groundRay.current;
    gr.origin = { x: t.x, y: t.y - 0.8, z: t.z };
    const gHit = world.castRay(gr, 0.32, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, rb);
    const onGround = !!gHit && vy <= 2;
    playerState.vy = vy;
    playerState.grounded = onGround;
    motionRef.current.vy = vy;
    motionRef.current.grounded = onGround;

    if (visual.current) {
      visual.current.position.set(t.x, t.y - 0.9, t.z);
      visual.current.rotation.y = playerState.rotY;
    }

    // camera bám theo — tránh xuyên mái/tường: bắn tia từ đầu nhân vật về phía camera
    tmpTarget.set(t.x, t.y + 1.2, t.z);
    const p = playerState.camPitch;
    tmpDir.set(Math.sin(yaw) * Math.cos(p), Math.sin(p), Math.cos(yaw) * Math.cos(p)).normalize();
    let want = playerState.camDist;
    if (!camRay.current) camRay.current = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
    const ray = camRay.current;
    ray.origin = { x: tmpTarget.x, y: tmpTarget.y, z: tmpTarget.z };
    ray.dir = { x: tmpDir.x, y: tmpDir.y, z: tmpDir.z };
    const hit = world.castRay(ray, want, true, undefined, undefined, undefined, rb);
    if (hit) want = Math.max(1.4, hit.timeOfImpact - 0.35);
    // rút lại nhanh (không xuyên), lùi ra chậm (êm)
    camDistNow.current += (want - camDistNow.current) * (want < camDistNow.current ? 1 - Math.exp(-dt * 25) : 1 - Math.exp(-dt * 4));
    const d = camDistNow.current;
    tmpCam.copy(tmpTarget).addScaledVector(tmpDir, d);
    camera.position.lerp(tmpCam, 1 - Math.exp(-dt * (hit ? 20 : 10)));
    camera.lookAt(tmpTarget);

    // tìm điểm tương tác gần nhất
    let best: InteractableEntry | null = null;
    let bestD = Infinity;
    for (const e of interactables.values()) {
      const dd = Math.hypot(e.position.x - t.x, e.position.z - t.z);
      if (dd <= e.radius && dd < bestD) {
        best = e;
        bestD = dd;
      }
    }
    if (best !== lastNearest.current) {
      lastNearest.current = best;
      setCurrentInteractable(best);
      useGame.getState().setPrompt(best ? { id: best.id, label: best.label } : null);
    }
  });

  const color = reading ? HANH[reading.menh].color : '#c0392b';
  const badge = reading ? CHI[reading.year.chi.index].emoji : undefined;
  const name = useGame((s) => s.playerName) || 'Khách';

  return (
    <>
      <RigidBody
        ref={body}
        colliders={false}
        position={SPAWN}
        enabledRotations={[false, false, false]}
        friction={0}
        linearDamping={0.5}
        ccd
      >
        <CapsuleCollider args={[0.5, 0.4]} />
      </RigidBody>
      <group ref={visual}>
        <Avatar
          color={color}
          name={name}
          badge={badge}
          emote={emoteVisible}
          emoteKey={emote?.at}
          speedRef={speedRef}
          dancingRef={dancingRef}
          motionRef={motionRef}
        />
      </group>
    </>
  );
}
