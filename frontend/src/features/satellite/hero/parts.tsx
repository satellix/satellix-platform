/*
 * Gradniki za ilustrativne modele satelitov: skatle, valji, soncne celice, antene.
 *
 * Modeli so sestavljeni iz preprostih teles three.js namesto iz prenesenih 3D datotek: ni
 * dodatnih prenosov ali licenc, vse je v kodi in jih je mogoce razloziti. Natancnost ni cilj;
 * oblika mora biti le prepoznavna. Datoteko uvaza samo leno nalozeni SatelliteHero3D.
 */
import { useEffect, useMemo, type ReactNode } from "react";
import * as THREE from "three";

export type V3 = [number, number, number];

/** Povrsine: bela (moduli), folija (zlata/srebrna izolacija MLI), temna, kovinska ogrodja. */
export type Finish = "white" | "silver" | "foil" | "gold" | "dark" | "truss" | "radiator" | "black";

const FINISHES: Record<Finish, { color: string; metalness: number; roughness: number }> = {
  white: { color: "#e4e8ee", metalness: 0.15, roughness: 0.55 },
  silver: { color: "#c9ced6", metalness: 0.85, roughness: 0.28 },
  foil: { color: "#b9bfc8", metalness: 0.95, roughness: 0.18 },
  // Zlata folija z manj kovinskega odseva, sicer modri odsevi okolja dajo zelenkast odtenek.
  gold: { color: "#dca546", metalness: 0.55, roughness: 0.38 },
  dark: { color: "#2a2f38", metalness: 0.5, roughness: 0.45 },
  truss: { color: "#9aa3ae", metalness: 0.7, roughness: 0.4 },
  radiator: { color: "#f2f4f7", metalness: 0.05, roughness: 0.7 },
  black: { color: "#05070b", metalness: 0.1, roughness: 0.9 },
};

function Surface({ finish }: { finish: Finish }) {
  const material = FINISHES[finish];
  return <meshStandardMaterial color={material.color} metalness={material.metalness} roughness={material.roughness} />;
}

interface Placement {
  position?: V3;
  rotation?: V3;
}

export function Box({ size, finish, position, rotation }: Placement & { size: V3; finish: Finish }) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={size} />
      <Surface finish={finish} />
    </mesh>
  );
}

/** Rotacije, ki postavijo valj (privzeto vzdolz osi Y) vzdolz izbrane osi. */
const AXIS_ROTATION: Record<"x" | "y" | "z", V3> = {
  x: [0, 0, Math.PI / 2],
  y: [0, 0, 0],
  z: [Math.PI / 2, 0, 0],
};

interface CylinderProps extends Placement {
  radius: number;
  length: number;
  axis?: "x" | "y" | "z";
  finish: Finish;
  /** Polmer na drugem koncu, za stozce in prisekane stozce. */
  radiusEnd?: number;
  segments?: number;
}

export function Cylinder({ radius, length, axis = "y", finish, radiusEnd, segments = 28, position, rotation }: CylinderProps) {
  return (
    <group position={position} rotation={rotation}>
      <mesh rotation={AXIS_ROTATION[axis]}>
        <cylinderGeometry args={[radiusEnd ?? radius, radius, length, segments]} />
        <Surface finish={finish} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------
// Soncne celice
// ---------------------------------------------------------------------------------------

let cellCanvas: HTMLCanvasElement | null = null;

/**
 * Slika ene soncne celice (temno modra z mrezo), narisana enkrat na platno. Ponovimo jo po
 * plosci, zato je plosca videti kot mreza celic in ne kot enobarvna ploskev.
 */
function solarCellCanvas(): HTMLCanvasElement {
  if (cellCanvas !== null) {
    return cellCanvas;
  }
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  if (context !== null) {
    const gradient = context.createLinearGradient(0, 0, 64, 64);
    gradient.addColorStop(0, "#1b3a78");
    gradient.addColorStop(0.55, "#0e2252");
    gradient.addColorStop(1, "#16306a");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    // Tanke srebrne crte (kontakti) in rob celice.
    context.strokeStyle = "rgba(170, 195, 235, 0.35)";
    context.lineWidth = 1;
    for (let x = 16; x < 64; x += 16) {
      context.beginPath();
      context.moveTo(x + 0.5, 0);
      context.lineTo(x + 0.5, 64);
      context.stroke();
    }
    context.strokeStyle = "rgba(200, 215, 240, 0.75)";
    context.lineWidth = 3;
    context.strokeRect(0, 0, 64, 64);
  }
  cellCanvas = canvas;
  return canvas;
}

/** Velikost ene celice v enotah prizora. */
const CELL_SIZE = 0.11;

function useSolarTexture(repeatU: number, repeatV: number): THREE.Texture {
  const texture = useMemo(() => {
    const created = new THREE.CanvasTexture(solarCellCanvas());
    created.colorSpace = THREE.SRGBColorSpace;
    created.wrapS = THREE.RepeatWrapping;
    created.wrapT = THREE.RepeatWrapping;
    created.anisotropy = 4;
    created.repeat.set(Math.max(1, Math.round(repeatU)), Math.max(1, Math.round(repeatV)));
    return created;
  }, [repeatU, repeatV]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function SolarMaterial({ repeatU, repeatV }: { repeatU: number; repeatV: number }) {
  const texture = useSolarTexture(repeatU, repeatV);
  return <meshStandardMaterial map={texture} metalness={0.55} roughness={0.32} side={THREE.DoubleSide} />;
}

/**
 * Ravna soncna plosca v ravnini XZ (celice gledajo navzgor, +Y).
 * width je vzdolz X, length vzdolz Z.
 */
export function SolarPanel({ width, length, position, rotation }: Placement & { width: number; length: number }) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={[width, 0.014, length]} />
      <SolarMaterial repeatU={width / CELL_SIZE} repeatV={length / CELL_SIZE} />
    </mesh>
  );
}

/** Valj, oblozen s celicami (npr. stari satelit, stabiliziran z vrtenjem). */
export function SolarDrum({ radius, length, sides, position }: { radius: number; length: number; sides: number; position?: V3 }) {
  return (
    <mesh position={position}>
      <cylinderGeometry args={[radius, radius, length, sides, 1, true]} />
      <SolarMaterial repeatU={(2 * Math.PI * radius) / CELL_SIZE} repeatV={length / CELL_SIZE} />
    </mesh>
  );
}

/**
 * Krilo soncnih plosc: drog vzdolz +Z in na njem `panels` plosc z razmikom.
 * Usmerimo ga z rotacijo skupine (npr. krilo vzdolz +X).
 */
export function SolarWing({
  panels,
  panelWidth,
  panelLength,
  gap = 0.04,
  start = 0.12,
  position,
  rotation,
}: Placement & { panels: number; panelWidth: number; panelLength: number; gap?: number; start?: number }) {
  const total = start + panels * (panelLength + gap);
  return (
    <group position={position} rotation={rotation}>
      <Cylinder radius={0.018} length={total} axis="z" finish="truss" position={[0, 0, total / 2]} />
      {Array.from({ length: panels }, (_, index) => (
        <SolarPanel
          key={index}
          width={panelWidth}
          length={panelLength}
          position={[0, 0, start + index * (panelLength + gap) + panelLength / 2]}
        />
      ))}
    </group>
  );
}

/**
 * Krilo s srednjim jarbolom in dvema "odejama" celic levo in desno (kot na ISS).
 * Iztegne se vzdolz +Z.
 */
export function BlanketWing({ length, blanketWidth, position, rotation }: Placement & { length: number; blanketWidth: number }) {
  const offset = blanketWidth / 2 + 0.03;
  return (
    <group position={position} rotation={rotation}>
      <Cylinder radius={0.014} length={length} axis="z" finish="truss" position={[0, 0, length / 2]} />
      <SolarPanel width={blanketWidth} length={length * 0.94} position={[-offset, 0, length / 2]} />
      <SolarPanel width={blanketWidth} length={length * 0.94} position={[offset, 0, length / 2]} />
    </group>
  );
}

/** Parabolicna antena: plitva skleda, ki gleda v smer -Y lokalne skupine. */
export function Dish({ radius, finish = "white", position, rotation }: Placement & { radius: number; finish?: Finish }) {
  const material = FINISHES[finish];
  return (
    <group position={position} rotation={rotation}>
      {/* Sredisce krogle je pod robom sklede, da rob lezi pri y = 0, skleda pa gleda navzdol. */}
      <mesh position={[0, -radius * 1.08, 0]}>
        <sphereGeometry args={[radius * 1.4, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.22]} />
        <meshStandardMaterial
          color={material.color}
          metalness={material.metalness}
          roughness={material.roughness}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Napajalni rog (feed) v goriscu antene. */}
      <Cylinder radius={0.012} length={radius * 0.6} finish="truss" position={[0, -radius * 0.3, 0]} />
    </group>
  );
}

export function Group({ children, position, rotation, scale }: Placement & { children: ReactNode; scale?: number }) {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      {children}
    </group>
  );
}
