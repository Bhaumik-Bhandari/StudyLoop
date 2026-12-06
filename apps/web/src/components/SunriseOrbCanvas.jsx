import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";

function SunriseRings({ animate }) {
  const rings = useRef(null);
  useFrame((_, delta) => {
    if (animate && rings.current) rings.current.rotation.z += Math.min(delta, 0.05) * 0.018;
  });

  return (
    <group ref={rings}>
      {[1.08, 1.35, 1.62, 1.88].map((radius, index) => (
        <mesh key={radius} rotation={[0.24 + index * 0.22, 0.28, index * 0.18]}>
          <torusGeometry args={[radius, 0.004, 4, 72]} />
          <meshBasicMaterial color={index === 1 ? "#F4D35E" : "#E88B62"} transparent opacity={0.4 - index * 0.055} />
        </mesh>
      ))}
      <mesh>
        <sphereGeometry args={[0.68, 24, 16]} />
        <meshBasicMaterial color="#F4D35E" />
      </mesh>
    </group>
  );
}

function FrameCounter({ frames }) {
  useFrame(() => { frames.current.count += 1; });
  return null;
}

export default function SunriseOrbCanvas({ animate, inView, fallback, frames }) {
  return (
    <Canvas
      frameloop={inView && animate && !fallback ? "always" : "never"}
      dpr={window.matchMedia("(max-width: 680px)").matches ? [1, 1.2] : [1, 1.5]}
      camera={{ position: [0, 0, 5], fov: 42 }}
      gl={{ alpha: true, antialias: false, powerPreference: "low-power", stencil: false, depth: true }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        frames.current = { count: 0, started: performance.now() };
      }}
    >
      <SunriseRings animate={animate} />
      <FrameCounter frames={frames} />
    </Canvas>
  );
}
