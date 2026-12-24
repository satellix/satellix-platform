/*
 * Zemlja: povrsina (dan/noc, relief, odsev na vodi), oblaki, atmosfera in zvezdno nebo.
 *
 * Zemlja se nikoli ne vrti, premika se kamera. Tako se zemljepisne koordinate vedno preslikajo
 * v iste 3D tocke (latLonToVec3), kar poenostavi risanje sledi in izbiro tocke s klikom.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useLoader, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  AdditiveBlending,
  BackSide,
  EquirectangularReflectionMapping,
  type Mesh,
  RepeatWrapping,
  ShaderMaterial,
  SRGBColorSpace,
  TextureLoader,
  Vector2,
  Vector3,
  type Texture,
} from "three";
import { GLOBE_RADIUS, sunDirection } from "@/lib/geo";
import {
  atmosphereFragmentShader,
  atmosphereVertexShader,
  cloudsFragmentShader,
  earthFragmentShader,
  sphereVertexShader,
} from "./shaders";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

const TEXTURE_BASE = `${import.meta.env.BASE_URL}textures/`;
const TEXTURE_URLS = [
  `${TEXTURE_BASE}earth-blue-marble.jpg`,
  `${TEXTURE_BASE}earth-night.jpg`,
  `${TEXTURE_BASE}earth-water.png`,
  `${TEXTURE_BASE}earth-topology.png`,
  `${TEXTURE_BASE}earth-clouds.png`,
];

/** Oblaki so malo nad povrsjem, da se ne prekrivajo z Zemljo (z-fighting). */
const CLOUD_RADIUS = GLOBE_RADIUS * 1.008;
/** Atmosfera sega ~12 % polmera nad povrsje; tanjsa je komaj vidna, debelejsa izgleda megleno. */
const ATMOSPHERE_RADIUS = GLOBE_RADIUS * 1.12;
/** Zasuk oblakov v rad/s; en obhod traja ~26 minut, kar je komaj opazno, a daje obcutek zivosti. */
const CLOUD_SPEED = 0.004;
/** Sonce se v minuti premakne za 0,25 deg; pogostejse osvezevanje ne bi bilo vidno. */
const SUN_REFRESH_MS = 60_000;

/**
 * Smer Sonca kot "uniform" objekt, ki si ga delijo vsi sencilniki. Ker je objekt vedno isti,
 * spremembo vrednosti vidijo vsi materiali brez ponovnega ustvarjanja.
 */
function useSunUniform(): { value: Vector3 } {
  const [uniform] = useState(() => ({ value: new Vector3(...sunDirection(new Date())) }));
  useEffect(() => {
    const timer = window.setInterval(() => {
      uniform.value.set(...sunDirection(new Date()));
    }, SUN_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [uniform]);
  return uniform;
}

/** Nalozi teksture Zemlje in jim nastavi barvni prostor ter nacin ponavljanja. */
function useEarthTextures() {
  const [day, night, water, height, clouds] = useLoader(TextureLoader, TEXTURE_URLS) as Texture[];
  const maxAnisotropy = useThree((state) => state.gl.capabilities.getMaxAnisotropy());

  return useMemo(() => {
    if (!day || !night || !water || !height || !clouds) {
      throw new Error("Earth textures failed to load.");
    }
    // Barvni sliki sta v sRGB; podatkovni karti (voda, visine) nista barvi, zato ostaneta linearni.
    day.colorSpace = SRGBColorSpace;
    night.colorSpace = SRGBColorSpace;
    clouds.colorSpace = SRGBColorSpace;
    // Anizotropno filtriranje ohrani ostrino teksture, ko Zemljo gledamo posevno (ob robu diska).
    day.anisotropy = Math.min(8, maxAnisotropy);
    night.anisotropy = Math.min(8, maxAnisotropy);
    // Sosednje vzorcenje ob sivu 180 deg mora preskociti na drugo stran slike, ne obstati na robu.
    for (const texture of [height, clouds]) {
      texture.wrapS = RepeatWrapping;
    }
    for (const texture of [day, night, water, height, clouds]) {
      texture.needsUpdate = true;
    }
    return { day, night, water, height, clouds };
  }, [day, night, water, height, clouds, maxAnisotropy]);
}

/** Zvezdno nebo kot ozadje prizora (ekvirektangularna slika, ki obdaja kamero). */
export function Starfield() {
  const texture = useLoader(TextureLoader, `${TEXTURE_BASE}night-sky.png`);
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.mapping = EquirectangularReflectionMapping;
    texture.needsUpdate = true;
    scene.background = texture;
    // Zvezde zatemnimo, da ne tekmujejo s sateliti; ozadje mora ostati v ozadju.
    scene.backgroundIntensity = 0.55;
    return () => {
      scene.background = null;
    };
  }, [scene, texture]);

  return null;
}

export interface EarthPointerHandlers {
  onPointerMove?: (event: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (event: ThreeEvent<PointerEvent>) => void;
  onClick?: (event: ThreeEvent<MouseEvent>) => void;
}

/**
 * Zemlja z oblaki in atmosfero. Pointer dogodki so prisotni samo, ko jih podamo (nacin izbire
 * lokacije); sicer three.js ob premiku miske ne preverja zadetkov v kroglo po nepotrebnem.
 */
export function Earth({ pointerHandlers }: { pointerHandlers?: EarthPointerHandlers }) {
  const textures = useEarthTextures();
  const sun = useSunUniform();
  const cloudsRef = useRef<Mesh>(null);
  const reducedMotion = usePrefersReducedMotion();

  const earthMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: sphereVertexShader,
        fragmentShader: earthFragmentShader,
        uniforms: {
          uDayMap: { value: textures.day },
          uNightMap: { value: textures.night },
          uWaterMap: { value: textures.water },
          uHeightMap: { value: textures.height },
          uCloudMap: { value: textures.clouds },
          uSunDirection: sun,
          uCloudOffset: { value: 0 },
          uHeightTexel: {
            value: new Vector2(1 / imageWidth(textures.height, 2048), 1 / imageHeight(textures.height, 1024)),
          },
          // Moc reliefa: dovolj, da se gorovja pod posevno svetlobo poznajo, a ne izgledajo umetno.
          uBumpStrength: { value: 6 },
        },
      }),
    [textures, sun],
  );

  const cloudsMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: sphereVertexShader,
        fragmentShader: cloudsFragmentShader,
        uniforms: { uCloudMap: { value: textures.clouds }, uSunDirection: sun },
        transparent: true,
        // Oblaki ne pisejo globine, sicer bi zakrili crte in satelite, ki so tik nad njimi.
        depthWrite: false,
      }),
    [textures, sun],
  );

  const atmosphereMaterial = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: atmosphereVertexShader,
        fragmentShader: atmosphereFragmentShader,
        uniforms: {
          uSunDirection: sun,
          // Modra kot Rayleighovo sipanje; linearne vrednosti, zato tako nasicena.
          uColor: { value: new Vector3(0.3, 0.6, 1.0) },
          uLimbCos: { value: Math.sqrt(1 - (GLOBE_RADIUS / ATMOSPHERE_RADIUS) ** 2) },
        },
        side: BackSide,
        // Sij se pristeje svetlobi za njim (vesolje, zvezde), zato aditivno mesanje.
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    [sun],
  );

  // Materiale smo ustvarili sami (ne prek JSX), zato jih moramo tudi sami sprostiti.
  useEffect(() => () => earthMaterial.dispose(), [earthMaterial]);
  useEffect(() => () => cloudsMaterial.dispose(), [cloudsMaterial]);
  useEffect(() => () => atmosphereMaterial.dispose(), [atmosphereMaterial]);
  useEffect(
    () => () => {
      for (const texture of Object.values(textures)) {
        texture.dispose();
      }
    },
    [textures],
  );

  useFrame((_state, delta) => {
    const clouds = cloudsRef.current;
    if (clouds === null || reducedMotion) {
      return;
    }
    // delta omejimo, da oblaki po vrnitvi v zavihek (dolga pavza) ne poskocijo.
    clouds.rotation.y = (clouds.rotation.y + Math.min(delta, 0.1) * CLOUD_SPEED) % (2 * Math.PI);
    // Zasuk okoli +Y premakne oblake proti vzhodu; senci na tleh povemo isti zamik v delezu obsega.
    const uniform = earthMaterial.uniforms.uCloudOffset;
    if (uniform !== undefined) {
      uniform.value = clouds.rotation.y / (2 * Math.PI);
    }
  });

  return (
    <group>
      <mesh material={earthMaterial} {...pointerHandlers}>
        {/* 128 x 64 segmentov: rob diska je gladek tudi pri najvecjem priblizanju. */}
        <sphereGeometry args={[GLOBE_RADIUS, 128, 64]} />
      </mesh>
      <mesh ref={cloudsRef} material={cloudsMaterial}>
        <sphereGeometry args={[CLOUD_RADIUS, 96, 48]} />
      </mesh>
      <mesh material={atmosphereMaterial}>
        <sphereGeometry args={[ATMOSPHERE_RADIUS, 64, 32]} />
      </mesh>
    </group>
  );
}

function imageWidth(texture: Texture, fallback: number): number {
  const image = texture.image as { width?: number } | null;
  return image?.width ?? fallback;
}

function imageHeight(texture: Texture, fallback: number): number {
  const image = texture.image as { height?: number } | null;
  return image?.height ?? fallback;
}
