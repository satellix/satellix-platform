/*
 * Kamera in upravljanje z misko: vrtenje, priblizevanje, samodejno vrtenje v mirovanju,
 * let kamere do izbranega satelita in zamik slike, ko je odprta stranska plosca.
 *
 * Kamera vedno gleda v sredisce Zemlje (0, 0, 0); premikanja (pan) ni, da uporabnik globusa
 * ne more "izgubiti" iz slike.
 */
import { type ComponentRef, useCallback, useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { type PerspectiveCamera, Quaternion, Vector3 } from "three";
import { elapsedSince, latLonToVec3, sampleTrack, visualRadius, type Track, type Vec3 } from "@/lib/geo";
import { useUi } from "@/state/ui";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";
import { CAMERA_MAX_DISTANCE, CAMERA_MIN_DISTANCE, easeInOutCubic, framingDistance } from "./sceneMath";

/** Sirina stranske plosce v pikslih (enaka kot v SidePanel). */
const SIDE_PANEL_WIDTH = 420;
/** Pod to sirino plosca prekrije vecino zaslona, zato slike ne zamikamo. */
const SIDE_PANEL_BREAKPOINT = 1000;
/** Trajanje leta kamere v sekundah: dovolj dolgo, da uporabnik vidi, kam se premakne. */
const FLIGHT_SECONDS = 1.5;
/** Po toliko milisekundah brez dotika se samodejno vrtenje znova vklopi. */
const IDLE_RESUME_MS = 6000;
/** Hitrost samodejnega vrtenja (OrbitControls: 2 = obhod v 30 s); 0,35 -> ~3 minute. */
const AUTO_ROTATE_SPEED = 0.35;
/** Razdalja pri letu na poljubno tocko (npr. lokacijo opazovalca): Evropa cez cel zaslon. */
const POINT_FLIGHT_DISTANCE: [number, number] = [2.2, 3.6];

/** Zacetni pogled: nad Sredozemljem, da je Evropa na sredini. */
export const INITIAL_CAMERA_POSITION = latLonToVec3(38, 15, 3.4);

interface Flight {
  /** Smer kamere na zacetku in na koncu (enotska vektorja). */
  from: Vector3;
  /** Zasuk, ki zacetno smer prevede v koncno; vmesne smeri dobimo s sfericno interpolacijo. */
  rotation: Quaternion;
  fromDistance: number;
  toDistance: number;
  /** Dodatna oddaljenost na sredini leta: pri dolgih letih se kamera rahlo odmakne. */
  arcLift: number;
  startedAt: number;
  durationSeconds: number;
}

interface CameraRigProps {
  track: Track | null;
  receivedAt: number | null;
  /** Ali je izbran satelit (plosca je odprta)? */
  selected: boolean;
}

// Ponovno uporabljena objekta za racun med letom (brez novih objektov v vsaki slicici).
const IDENTITY = new Quaternion();
const stepRotation = new Quaternion();

export function CameraRig({ track, receivedAt, selected }: CameraRigProps) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const pickMode = useUi((state) => state.pickMode);
  const flyRequest = useUi((state) => state.flyRequest);
  const reducedMotion = usePrefersReducedMotion();

  const flight = useRef<Flight | null>(null);
  const dragging = useRef(false);
  const lastInteractionAt = useRef(0);
  // Trenutni zamik slike v pikslih in zadnja velikost, za katero smo ga nastavili.
  const viewOffset = useRef({ current: 0, appliedX: 0, appliedWidth: 0, appliedHeight: 0 });

  const startFlight = useCallback(
    (direction: Vec3, distance: number) => {
      const controls = controlsRef.current;
      if (controls !== null) {
        // Preostanek vztrajnosti (damping) od zadnjega vlecenja bi se po letu "izstrelil".
        // Z enkratnim update() brez dusenja ga porabimo in ponastavimo, sele nato letimo.
        controls.autoRotate = false;
        controls.enableDamping = false;
        controls.update();
        controls.enableDamping = true;
        controls.enabled = false;
      }
      const from = camera.position.clone().normalize();
      const to = new Vector3(...direction).normalize();
      const angle = from.angleTo(to);
      flight.current = {
        from,
        rotation: new Quaternion().setFromUnitVectors(from, to),
        fromDistance: camera.position.length(),
        toDistance: Math.min(CAMERA_MAX_DISTANCE, Math.max(CAMERA_MIN_DISTANCE, distance)),
        // Cez pol sveta (kot pi) se kamera odmakne za 0,8; pri kratkih premikih skoraj nic.
        arcLift: 0.8 * (angle / Math.PI),
        startedAt: performance.now() / 1000,
        durationSeconds: reducedMotion ? 0 : FLIGHT_SECONDS,
      };
    },
    [camera, reducedMotion],
  );

  // Let do izbranega satelita, ko pride nova sled (nov satelit ali Refresh). Sled je
  // memoizirana na odgovor, zato se ta ucinek sprozi samo ob novem odgovoru ali ponovni izbiri.
  useEffect(() => {
    if (track === null || receivedAt === null) {
      return;
    }
    // Ciljamo tja, kjer bo satelit ob koncu leta, ne na prvo tocko sledi: odgovor je lahko
    // iz predpomnilnika in je satelit ze dalec naprej.
    const arrival = sampleTrack(track, elapsedSince(receivedAt) + FLIGHT_SECONDS);
    startFlight(arrival.direction, framingDistance(visualRadius(track.altitudeKm), track.extentDeg));
  }, [track, receivedAt, startFlight]);

  // Let na poljubno tocko na zahtevo (npr. "Show on globe" pri lokaciji opazovalca).
  // Zahteve, ki so obstajale ze pred prikazom globusa, ignoriramo.
  const handledNonce = useRef(flyRequest?.nonce ?? 0);
  useEffect(() => {
    if (flyRequest === null || flyRequest.nonce === handledNonce.current) {
      return;
    }
    handledNonce.current = flyRequest.nonce;
    const [min, max] = POINT_FLIGHT_DISTANCE;
    const distance = Math.min(max, Math.max(min, camera.position.length()));
    startFlight(latLonToVec3(flyRequest.latitude, flyRequest.longitude, 1), distance);
  }, [flyRequest, camera, startFlight]);

  // Ko se izbira zapre, samodejno vrtenje ne zacne takoj, ampak sele po premoru.
  useEffect(() => {
    lastInteractionAt.current = performance.now();
  }, [selected]);

  useFrame((_state, delta) => {
    const controls = controlsRef.current;
    const now = performance.now();

    // 1) Let kamere.
    const active = flight.current;
    if (active !== null) {
      const progress =
        active.durationSeconds === 0 ? 1 : (now / 1000 - active.startedAt) / active.durationSeconds;
      const eased = easeInOutCubic(progress);
      // Sfericna interpolacija zasuka: kamera potuje po glavnem krogu, ne skozi Zemljo.
      stepRotation.slerpQuaternions(IDENTITY, active.rotation, eased);
      const distance =
        active.fromDistance + (active.toDistance - active.fromDistance) * eased + active.arcLift * Math.sin(Math.PI * eased);
      camera.position.copy(active.from).applyQuaternion(stepRotation).multiplyScalar(distance);
      camera.lookAt(0, 0, 0);
      if (progress >= 1) {
        flight.current = null;
        if (controls !== null) {
          // OrbitControls prebere nov polozaj kamere, sicer bi ob prvem premiku skocila nazaj.
          controls.update();
          controls.enabled = true;
        }
        lastInteractionAt.current = now;
      }
    }

    // 2) Samodejno vrtenje: le v mirovanju, brez izbire, brez leta in ce ga uporabnik ne izklopi.
    if (controls !== null) {
      controls.autoRotate =
        !reducedMotion &&
        !selected &&
        !pickMode &&
        flight.current === null &&
        !dragging.current &&
        now - lastInteractionAt.current > IDLE_RESUME_MS;
      // OrbitControls zavrti za enak kot ob vsaki slicici. Hitrost zato delimo s stevilom slicic:
      // pri 60 Hz je faktor 1, pri 120 Hz 0,5 - vrtenje je na vseh zaslonih enako hitro.
      controls.autoRotateSpeed = AUTO_ROTATE_SPEED * Math.min(delta * 60, 3);

      // Blizu povrsja bi enak premik miske zavrtel pol sveta; hitrost vrtenja zato sledi razdalji.
      const distance = camera.position.length();
      controls.rotateSpeed = Math.min(1, Math.max(0.12, (distance - 1) / 2.4));
    }

    // 3) Zamik slike, da je globus na sredini prostora levo od stranske plosce.
    const offset = viewOffset.current;
    const target = selected && size.width >= SIDE_PANEL_BREAKPOINT ? SIDE_PANEL_WIDTH / 2 : 0;
    // Eksponentno priblizevanje cilju: neodvisno od hitrosti osvezevanja zaslona.
    offset.current += (target - offset.current) * (1 - Math.exp(-delta * 7));
    if (Math.abs(target - offset.current) < 0.5) {
      offset.current = target;
    }
    const changed =
      offset.current !== offset.appliedX ||
      size.width !== offset.appliedWidth ||
      size.height !== offset.appliedHeight;
    if (changed) {
      if (offset.current === 0) {
        camera.clearViewOffset();
      } else {
        // Pozitiven x premakne izrezano okno v desno, zato se vsebina premakne v levo.
        camera.setViewOffset(size.width, size.height, offset.current, 0, size.width, size.height);
      }
      offset.appliedX = offset.current;
      offset.appliedWidth = size.width;
      offset.appliedHeight = size.height;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableDamping
      dampingFactor={0.08}
      minDistance={CAMERA_MIN_DISTANCE}
      maxDistance={CAMERA_MAX_DISTANCE}
      zoomSpeed={0.7}
      // Polov ne dovolimo cisto doseci, ker tam smer "gor" kamere ni vec dolocena.
      minPolarAngle={0.05}
      maxPolarAngle={Math.PI - 0.05}
      autoRotateSpeed={AUTO_ROTATE_SPEED}
      onStart={() => {
        dragging.current = true;
        lastInteractionAt.current = performance.now();
      }}
      onEnd={() => {
        dragging.current = false;
        lastInteractionAt.current = performance.now();
      }}
    />
  );
}
