/*
 * Izbrani satelit: sled (crtkana crta na visini satelita), sled po tleh, navpicnica do tal
 * in oznaka, ki se v realnem casu premika vzdolz sledi.
 *
 * API vrne sled samo enkrat (najvec 290 s naprej). Gibanje je zato "simulirano": v vsaki
 * slicici izracunamo, koliko casa je minilo od prejema odgovora, in satelit postavimo na
 * ustrezno tocko sledi. Na koncu sledi obstane; nov klic sprozi le gumb Refresh v plosci.
 */
import { type ComponentRef, type RefObject, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard, Line } from "@react-three/drei";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  type Group,
  Line as ThreeLine,
  LineBasicMaterial,
  type Mesh,
  type MeshBasicMaterial,
  SRGBColorSpace,
  Vector3,
} from "three";
import { elapsedSince, isStationary, sampleTrack, visualRadius, type Track, type Vec3 } from "@/lib/geo";
import { densifyPath, isHiddenByEarth, scalePath, travelledSegments } from "./sceneMath";

/** Barva poudarka iz oblikovnih zetonov (--color-accent). */
const ACCENT = "#6cc7ff";
/** Vmesne tocke na vsakih 10 s sledi: 12 -> korak 0,83 s, dovolj gladko tudi za ISS. */
const STEPS_PER_SEGMENT = 12;
/** Sled po tleh je tik nad oblaki (1.008), da je oblaki ne prekrijejo. */
const GROUND_RADIUS = 1.012;

interface SelectedSatelliteProps {
  track: Track;
  receivedAt: number;
  /**
   * Oznaka z imenom je navaden element DOM nad platnom (v GlobeCanvas); tukaj ga le premikamo.
   * drei <Html> tukaj ne deluje zanesljivo: v React 19 StrictMode ostane njegov notranji koren prazen.
   */
  labelRef: RefObject<HTMLDivElement | null>;
}

/** Mehak okrogel sij za oznako satelita, narisan enkrat na majhno platno. */
function createGlowTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context !== null) {
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.25, "rgba(108,199,255,0.85)");
    gradient.addColorStop(1, "rgba(108,199,255,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function SelectedSatellite({ track, receivedAt, labelRef }: SelectedSatelliteProps) {
  const orbitRadius = visualRadius(track.altitudeKm);
  const stationary = isStationary(track);

  // Geometrijo sledi zgradimo samo, ko pride nova sled (drei <Line> jo ob vsaki novi tabeli
  // tock zgradi znova, zato morajo biti tabele memoizirane).
  const path = useMemo(() => densifyPath(track.points, STEPS_PER_SEGMENT), [track]);
  const segmentCount = Math.max(0, path.length - 1);
  const travelledPoints = useMemo(() => scalePath(path, orbitRadius), [path, orbitRadius]);
  // Del pred satelitom narisemo kot obrnjeno crto. Tako "prvih k segmentov" obrnjene crte
  // pomeni ravno se neprevozeni del in ga lahko omejimo z instanceCount brez nove geometrije.
  const aheadPoints = useMemo(() => [...travelledPoints].reverse(), [travelledPoints]);
  const groundPoints = useMemo(() => scalePath(path, GROUND_RADIUS), [path]);

  // Tip izpeljemo iz komponente <Line>, da ne uvazamo posredne odvisnosti three-stdlib.
  const travelledRef = useRef<ComponentRef<typeof Line>>(null);
  const aheadRef = useRef<ComponentRef<typeof Line>>(null);
  const markerRef = useRef<Group>(null);
  const pulseRef = useRef<Mesh>(null);
  // Ponovno uporabljeni objekti za oznako (brez novih objektov v vsaki slicici).
  const eye = useRef<Vec3>([0, 0, 0]);
  const marker = useRef<Vec3>([0, 0, 0]);
  const projected = useRef(new Vector3());

  // Ko sledi ni vec (izbira zaprta), oznako skrijemo; element sam ostane v GlobeCanvas.
  useEffect(() => {
    const label = labelRef.current;
    return () => {
      if (label !== null) {
        label.style.opacity = "0";
      }
    };
  }, [labelRef]);

  const glowTexture = useMemo(() => createGlowTexture(), []);
  useEffect(() => () => glowTexture.dispose(), [glowTexture]);

  // Navpicnica od satelita do tal: dve tocki, ki ju premikamo vsako slicico.
  const dropLine = useMemo(() => {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(new Float32Array(6), 3));
    const material = new LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55 });
    const line = new ThreeLine(geometry, material);
    // Tocke se premikajo, zato vnaprej izracunana meja vidnosti ne bi veljala.
    line.frustumCulled = false;
    return line;
  }, []);
  useEffect(
    () => () => {
      dropLine.geometry.dispose();
      dropLine.material.dispose();
    },
    [dropLine],
  );

  useFrame((state) => {
    const { camera, size } = state;
    const sample = sampleTrack(track, elapsedSince(receivedAt));
    const [dx, dy, dz] = sample.direction;

    const markerGroup = markerRef.current;
    if (markerGroup !== null) {
      markerGroup.position.set(dx * orbitRadius, dy * orbitRadius, dz * orbitRadius);
    }

    const positions = dropLine.geometry.getAttribute("position") as BufferAttribute;
    positions.setXYZ(0, dx * orbitRadius, dy * orbitRadius, dz * orbitRadius);
    positions.setXYZ(1, dx * GROUND_RADIUS, dy * GROUND_RADIUS, dz * GROUND_RADIUS);
    positions.needsUpdate = true;

    // Crta je sestavljena iz segmentov (instanc); instanceCount pove, koliko prvih jih narise.
    const travelled = travelledSegments(sample.progress, segmentCount);
    const travelledLine = travelledRef.current;
    if (travelledLine !== null) {
      travelledLine.geometry.instanceCount = travelled;
      travelledLine.visible = travelled > 0;
    }
    const aheadLine = aheadRef.current;
    if (aheadLine !== null) {
      aheadLine.geometry.instanceCount = segmentCount - travelled;
      aheadLine.visible = segmentCount - travelled > 0;
    }

    // Utripajoc obroc: iz majhnega se razsiri in zbledi, nato znova (perioda 1,8 s).
    const pulse = pulseRef.current;
    if (pulse !== null) {
      const phase = (state.clock.elapsedTime % 1.8) / 1.8;
      pulse.scale.setScalar(1 + phase * 2.2);
      (pulse.material as MeshBasicMaterial).opacity = 0.75 * (1 - phase);
    }

    // Oznaka z imenom: polozaj satelita preslikamo na zaslon (project da koordinate -1..1,
    // ki jih pretvorimo v piksle). Projekcija vkljucuje tudi zamik slike ob stranski plosci.
    const label = labelRef.current;
    if (label !== null) {
      const point = projected.current.set(dx * orbitRadius, dy * orbitRadius, dz * orbitRadius).project(camera);
      const x = ((point.x + 1) / 2) * size.width;
      const y = ((1 - point.y) / 2) * size.height;
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      // HTML nad platnom Zemlja ne zakrije sama, zato preverimo, ali je satelit za njo.
      eye.current[0] = camera.position.x;
      eye.current[1] = camera.position.y;
      eye.current[2] = camera.position.z;
      marker.current[0] = dx * orbitRadius;
      marker.current[1] = dy * orbitRadius;
      marker.current[2] = dz * orbitRadius;
      // z izven [-1, 1] pomeni, da je satelit za kamero ali izven globinskega obmocja (npr. GEO
      // pri mocnem priblizanju); project() takrat vseeno vrne tocko na zaslonu, ki bi bila napacna.
      const behindCamera = point.z < -1 || point.z > 1;
      label.style.opacity = behindCamera || isHiddenByEarth(eye.current, marker.current) ? "0" : "1";
    }
  });

  return (
    <group>
      {segmentCount > 0 && (
        <>
          {/* Ze prevozeni del: polna, zatemnjena crta. */}
          <Line
            ref={travelledRef}
            points={travelledPoints}
            color={ACCENT}
            lineWidth={1.5}
            transparent
            opacity={0.35}
          />
          {/* Del pred satelitom: svetla crtkana crta. Dolzine crtic so v enotah prizora. */}
          <Line
            ref={aheadRef}
            points={aheadPoints}
            color={ACCENT}
            lineWidth={2.2}
            dashed
            dashSize={0.02}
            gapSize={0.012}
          />
          {/* Sled po tleh: tocke tik pod satelitom. */}
          <Line points={groundPoints} color={ACCENT} lineWidth={1} transparent opacity={0.4} />
        </>
      )}
      <primitive object={dropLine} />

      <group ref={markerRef}>
        <mesh>
          <sphereGeometry args={[0.011, 16, 12]} />
          <meshBasicMaterial color="#ffffff" toneMapped={false} />
        </mesh>
        <sprite scale={0.07}>
          <spriteMaterial
            map={glowTexture}
            blending={AdditiveBlending}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </sprite>
        {stationary && (
          // Geostacionarni satelit se ne premika, zato ga brez utripa na zaslonu tezko najdemo.
          <Billboard>
            <mesh ref={pulseRef}>
              <ringGeometry args={[0.035, 0.042, 48]} />
              <meshBasicMaterial color={ACCENT} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          </Billboard>
        )}
      </group>
    </group>
  );
}
