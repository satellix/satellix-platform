/*
 * 3D prizor za glavo stranske plosce. Nalozi se lenobno (glej SatelliteHero.tsx). Skupaj z mapo
 * hero/ (modeli in gradniki) je to edini del plosce, ki uvaza three.js in React Three Fiber.
 */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer } from "@react-three/drei";
import type { Group } from "three";
import type { ModelKind } from "./modelKind";
import { MODELS } from "./hero/models";

interface SatelliteHero3DProps {
  kind: ModelKind;
  /** false, ce uporabnik ne zeli animacij (prefers-reduced-motion). */
  animate: boolean;
}

export default function SatelliteHero3D({ kind, animate }: SatelliteHero3DProps) {
  const Model = MODELS[kind];
  return (
    <Canvas
      // Brez animacije izrisemo samo ob spremembi ("demand"), da graficna kartica pociva.
      frameloop={animate ? "always" : "demand"}
      dpr={[1, 2]}
      camera={{ position: [0, 1.5, 6.4], fov: 30, near: 0.1, far: 50 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
      style={{ position: "absolute", inset: 0 }}
      aria-hidden
    >
      <CameraTarget />
      <ambientLight intensity={0.25} />
      <hemisphereLight args={["#cfe3ff", "#0a1a33", 0.55]} />
      {/* "Sonce" s toplo svetlobo zgoraj desno in hladna modra osvetlitev roba od Zemlje spodaj. */}
      <directionalLight position={[5, 4, 4]} intensity={2.4} color="#fff3df" />
      <directionalLight position={[-4, -3, -2]} intensity={0.9} color="#5fb8ff" />
      {/*
        Odsevi za kovinske povrsine. Okolje sestavimo iz nekaj svetlecih ploskev (Lightformer)
        namesto iz prednastavitve, ker bi ta sliko okolja prenesla z zunanjega streznika.
      */}
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2.5} color="#ffffff" position={[0, 4, 3]} scale={[8, 3, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#6cc7ff" position={[-5, -1, -2]} scale={[6, 4, 1]} />
        <Lightformer form="rect" intensity={0.8} color="#ffd9a0" position={[5, 0, -3]} scale={[4, 4, 1]} />
      </Environment>
      <Spinner animate={animate}>
        <Float enabled={animate} speed={1.4} rotationIntensity={0.25} floatIntensity={0.5} floatingRange={[-0.08, 0.08]}>
          <Model />
        </Float>
      </Spinner>
    </Canvas>
  );
}

/** Kamera gleda v sredisce prizora, kjer je model. */
function CameraTarget() {
  const camera = useThree((state) => state.camera);
  useLayoutEffect(() => {
    camera.lookAt(0, 0, 0);
  }, [camera]);
  return null;
}

/** Pocasno vrtenje okoli navpicne osi, da je oblika vidna z vseh strani. */
function Spinner({ animate, children }: { animate: boolean; children: ReactNode }) {
  const ref = useRef<Group>(null);
  useFrame((_, delta) => {
    if (animate && ref.current !== null) {
      // delta omejimo, da model ne "skoci" po preklopu zavihka brskalnika.
      ref.current.rotation.y += Math.min(delta, 0.1) * 0.28;
    }
  });
  return (
    <group ref={ref} rotation={[0.12, 0.65, 0]}>
      {children}
    </group>
  );
}
