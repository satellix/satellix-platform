/*
 * Lokacija opazovalca na globusu: zebljicek na izbrani tocki in nacin izbire s klikom.
 *
 * Lokacija je v stanju shranjena kot besedila (uporabnik jih ureja v obrazcu), zato jih tukaj
 * vedno znova preverimo; pri neveljavnih vrednostih zebljicka preprosto ni.
 */
import { useEffect, useMemo, type RefObject } from "react";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { DoubleSide, type Group, Quaternion, Vector3 } from "three";
import { GLOBE_RADIUS, latLonToVec3, vec3ToLatLon } from "@/lib/geo";
import { formatCoordinate } from "@/lib/format";
import { useUi } from "@/state/ui";
import { toastInfo } from "@/features/status/toasts";
import type { EarthPointerHandlers } from "./Earth";
import { parseObserverLocation } from "./sceneMath";

/** Barva opozorila (--color-warn): zebljicek se loci od modre sledi satelita. */
const PIN_COLOR = "#fbbf24";
const PREVIEW_COLOR = "#6cc7ff";
/**
 * Koliko pikslov se sme miska premakniti med pritiskom in spustom, da se se steje kot klik.
 * Vec pomeni, da je uporabnik vlekel (vrtel globus) in lokacije ne smemo spremeniti.
 */
const CLICK_TOLERANCE_PX = 4;

// Os, ki jo pri zebljicku obrnemo v smer normale povrsja. Ustvarjena enkrat, ker se ne spreminja.
const UP = new Vector3(0, 1, 0);

/** Oblika zebljicka: steblo, glavica in obroc na tleh. Vse v lokalnih koordinatah (Y = navzgor). */
function PinShape({ color, opacity }: { color: string; opacity: number }) {
  return (
    <>
      <mesh position={[0, 0.025, 0]}>
        <cylinderGeometry args={[0.0018, 0.0018, 0.05, 8]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.052, 0]}>
        <sphereGeometry args={[0.009, 16, 12]} />
        <meshBasicMaterial color={color} transparent opacity={opacity} toneMapped={false} />
      </mesh>
      {/* Obroc lezi v ravnini tal: ringGeometry je v ravnini XY, zato ga zasukamo za -90 deg okoli X. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[0.012, 0.017, 40]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={opacity * 0.8}
          side={DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </>
  );
}

/** Zebljicek na trenutni lokaciji opazovalca (ce je veljavna). */
export function ObserverPin() {
  const latitude = useUi((state) => state.observer.latitude);
  const longitude = useUi((state) => state.observer.longitude);

  const placement = useMemo(() => {
    const location = parseObserverLocation(latitude, longitude);
    if (location === null) {
      return null;
    }
    const position = new Vector3(...latLonToVec3(location.latitude, location.longitude, GLOBE_RADIUS));
    // Zasuk, ki lokalno os Y obrne v smer navpicnice na tem mestu (na krogli = smer od sredisca).
    const quaternion = new Quaternion().setFromUnitVectors(UP, position.clone().normalize());
    return { position, quaternion };
  }, [latitude, longitude]);

  if (placement === null) {
    return null;
  }
  return (
    <group position={placement.position} quaternion={placement.quaternion}>
      <PinShape color={PIN_COLOR} opacity={1} />
    </group>
  );
}

/** Predogled zebljicka, ki med izbiro lokacije sledi miski. Viden je le nad Zemljo. */
export function PickPreview({ groupRef }: { groupRef: RefObject<Group | null> }) {
  const pickMode = useUi((state) => state.pickMode);

  // Ob izklopu nacina izbire predogled skrijemo, sicer bi ostal na zadnji tocki.
  useEffect(() => {
    if (!pickMode && groupRef.current !== null) {
      groupRef.current.visible = false;
    }
  }, [pickMode, groupRef]);

  // Rahlo utripanje, da je jasno, da gre za predogled in ne za ze izbrano tocko.
  useFrame((state) => {
    const group = groupRef.current;
    if (group !== null && group.visible) {
      group.scale.setScalar(1 + 0.12 * Math.sin(state.clock.elapsedTime * 6));
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <PinShape color={PREVIEW_COLOR} opacity={0.85} />
    </group>
  );
}

/**
 * Pointer dogodki za Zemljo med izbiro lokacije. Ko nacin ni vklopljen, vrne undefined in
 * Zemlja dogodkov sploh ne poslusa.
 */
export function useLocationPicking(previewRef: RefObject<Group | null>): EarthPointerHandlers | undefined {
  const pickMode = useUi((state) => state.pickMode);
  const setObserver = useUi((state) => state.setObserver);
  const setPickMode = useUi((state) => state.setPickMode);
  const canvas = useThree((state) => state.gl.domElement);

  // Kazalec v obliki kriza pove, da klik nekaj izbere. Ob izhodu ga vrnemo v privzetega.
  useEffect(() => {
    if (!pickMode) {
      return;
    }
    canvas.style.cursor = "crosshair";
    return () => {
      canvas.style.cursor = "";
    };
  }, [pickMode, canvas]);

  return useMemo(() => {
    if (!pickMode) {
      return undefined;
    }
    return {
      onPointerMove: (event: ThreeEvent<PointerEvent>) => {
        const preview = previewRef.current;
        if (preview === null) {
          return;
        }
        // event.point je tocka zadetka na povrsju; normalizirana je hkrati smer navpicnice.
        preview.position.copy(event.point).normalize();
        preview.quaternion.setFromUnitVectors(UP, preview.position);
        preview.position.multiplyScalar(GLOBE_RADIUS);
        preview.visible = true;
      },
      onPointerOut: () => {
        if (previewRef.current !== null) {
          previewRef.current.visible = false;
        }
      },
      onClick: (event: ThreeEvent<MouseEvent>) => {
        // delta = razdalja v pikslih med pritiskom in spustom; vlecenje ni klik.
        if (event.delta > CLICK_TOLERANCE_PX) {
          return;
        }
        event.stopPropagation();
        const { latitude, longitude } = vec3ToLatLon([event.point.x, event.point.y, event.point.z]);
        // 4 decimalke ~ 11 m, dovolj natancno za napoved preletov in enako kot v primeru pogodbe.
        setObserver({
          latitude: latitude.toFixed(4),
          longitude: longitude.toFixed(4),
          altitudeMeters: "0",
          source: "globe",
        });
        setPickMode(false);
        toastInfo(
          "Observing location set",
          `${formatCoordinate(latitude, "latitude")}, ${formatCoordinate(longitude, "longitude")} · altitude 0 m`,
        );
      },
    };
  }, [pickMode, previewRef, setObserver, setPickMode]);
}
